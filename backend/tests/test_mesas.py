import pytest


@pytest.fixture
def mesa(client, headers):
    r = client.post("/api/mesas", headers=headers["admin"], json={"nombre": "5", "capacidad": 4, "zona": "Terraza"})
    assert r.status_code == 201
    return r.json()


def pedir_en_mesa(client, headers, productos, mesa_id, producto="Hamburguesa", cantidad=1, quien="recepcion"):
    r = client.post("/api/pedidos", headers=headers[quien],
                    json={"items": [{"producto_id": productos[producto], "cantidad": cantidad}], "mesa_id": mesa_id})
    assert r.status_code == 201, r.text
    return r.json()


def llevar_a_entregado(client, headers, pid):
    for estado, quien in (("EN_PREPARACION", "cocina"), ("LISTO", "cocina"), ("ENTREGADO", "recepcion")):
        r = client.post(f"/api/pedidos/{pid}/estado", headers=headers[quien], json={"estado": estado})
        assert r.status_code == 200, r.text


def estado_mesa(client, headers, mesa_id):
    return next(m for m in client.get("/api/mesas", headers=headers["recepcion"]).json() if m["id"] == mesa_id)


def test_abm_de_mesas(client, headers, mesa):
    assert mesa["estado"] == "LIBRE"
    assert client.post("/api/mesas", headers=headers["admin"], json={"nombre": "5"}).status_code == 409
    assert client.post("/api/mesas", headers=headers["recepcion"], json={"nombre": "6"}).status_code == 403
    r = client.patch(f"/api/mesas/{mesa['id']}", headers=headers["admin"], json={"activa": False})
    assert r.json()["estado"] == "FUERA_DE_SERVICIO"
    assert client.post(f"/api/mesas/{mesa['id']}/abrir", headers=headers["recepcion"], json={}).status_code == 409
    assert client.get("/api/mesas", headers=headers["cocina"]).status_code == 403


def test_mesa_con_varios_pedidos_division_y_cierre(client, headers, productos, mesa):
    h = headers["recepcion"]
    r = client.post(f"/api/mesas/{mesa['id']}/abrir", headers=h, json={"comensales": 3})
    assert r.status_code == 201
    cuenta_id = r.json()["id"]
    assert client.post(f"/api/mesas/{mesa['id']}/abrir", headers=h, json={}).status_code == 409

    primero = pedir_en_mesa(client, headers, productos, mesa["id"], cantidad=2)   # 17000
    segundo = pedir_en_mesa(client, headers, productos, mesa["id"], producto="Papas")  # 4500
    assert primero["tipo"] == "MESA" and primero["mesa"] == "5"
    assert primero["cuenta_id"] == cuenta_id

    m = estado_mesa(client, headers, mesa["id"])
    assert m["estado"] == "OCUPADA" and m["cuenta_id"] == cuenta_id and m["comensales"] == 3
    assert m["total"] == "21500.00" and m["pedidos_en_curso"] == 2

    # En la mesa se come primero y se paga al final
    llevar_a_entregado(client, headers, primero["id"])
    llevar_a_entregado(client, headers, segundo["id"])

    # No se cierra con saldo
    assert client.post(f"/api/cuentas/{cuenta_id}/cerrar", headers=h).status_code == 409

    assert client.post(f"/api/cuentas/{cuenta_id}/pedir", headers=h).json()["estado"] == "POR_COBRAR"
    assert estado_mesa(client, headers, mesa["id"])["estado"] == "POR_COBRAR"

    # Dividir en 3: 21500 / 3 = 7166,66 y un centavo más para la primera parte
    r = client.post(f"/api/cuentas/{cuenta_id}/division", headers=h, json={"partes": 3}).json()
    assert r["montos"] == ["7166.67", "7166.67", "7166.66"]
    # Por items: uno paga las papas
    papas = segundo["items"][0]["id"]
    assert client.post(f"/api/cuentas/{cuenta_id}/division", headers=h,
                       json={"item_ids": [papas]}).json()["montos"] == ["4500.00"]
    assert client.post(f"/api/cuentas/{cuenta_id}/division", headers=h, json={}).status_code == 422
    assert client.post(f"/api/cuentas/{cuenta_id}/division", headers=h,
                       json={"item_ids": [99999]}).status_code == 422

    # Primera parte con débito, el resto en efectivo con vuelto
    r = client.post(f"/api/cuentas/{cuenta_id}/pagos", headers=h, json={"metodo": "DEBITO", "monto": "7166.67"})
    assert r.json()["cuenta"]["saldo"] == "14333.33"
    assert client.post(f"/api/cuentas/{cuenta_id}/pagos", headers=h,
                       json={"metodo": "CREDITO", "monto": "20000"}).status_code == 422
    r = client.post(f"/api/cuentas/{cuenta_id}/pagos", headers=h, json={"metodo": "EFECTIVO", "monto": "15000"})
    assert r.json()["vuelto"] == "666.67"
    cuenta = r.json()["cuenta"]
    assert cuenta["saldo"] == "0.00"
    assert [p["estado_pago"] for p in cuenta["pedidos"]] == ["PAGADO", "PAGADO"]
    assert client.post(f"/api/cuentas/{cuenta_id}/pagos", headers=h,
                       json={"metodo": "EFECTIVO", "monto": "1"}).status_code == 409

    r = client.post(f"/api/cuentas/{cuenta_id}/cerrar", headers=h)
    assert r.json()["estado"] == "CERRADA"
    assert estado_mesa(client, headers, mesa["id"])["estado"] == "LIBRE"


def test_pedido_a_mesa_libre_abre_cuenta_y_cancelados_no_suman(client, headers, productos, mesa):
    # El cliente pide desde la mesa (por ejemplo, con un QR): se abre la cuenta sola
    pedido = pedir_en_mesa(client, headers, productos, mesa["id"], quien="cliente")
    m = estado_mesa(client, headers, mesa["id"])
    assert m["estado"] == "OCUPADA"
    cuenta_id = m["cuenta_id"]

    client.post(f"/api/pedidos/{pedido['id']}/estado", headers=headers["recepcion"],
                json={"estado": "CANCELADO", "motivo": "Se equivocó"})
    cuenta = client.get(f"/api/cuentas/{cuenta_id}", headers=headers["recepcion"]).json()
    assert cuenta["total"] == "0.00" and len(cuenta["pedidos"]) == 1
    assert client.post(f"/api/cuentas/{cuenta_id}/pagos", headers=headers["recepcion"],
                       json={"metodo": "EFECTIVO", "monto": "10"}).status_code == 409

    # Con un pedido en cocina no se puede cerrar
    otro = pedir_en_mesa(client, headers, productos, mesa["id"], producto="Papas")
    assert client.post(f"/api/cuentas/{cuenta_id}/cerrar", headers=headers["recepcion"]).status_code == 409
    client.post(f"/api/pedidos/{otro['id']}/estado", headers=headers["recepcion"], json={"estado": "CANCELADO"})
    assert client.post(f"/api/cuentas/{cuenta_id}/cerrar", headers=headers["recepcion"]).json()["estado"] == "CERRADA"


def test_pedir_algo_mas_reabre_la_cuenta(client, headers, productos, mesa):
    pedir_en_mesa(client, headers, productos, mesa["id"])
    cuenta_id = estado_mesa(client, headers, mesa["id"])["cuenta_id"]
    client.post(f"/api/cuentas/{cuenta_id}/pedir", headers=headers["recepcion"])
    pedir_en_mesa(client, headers, productos, mesa["id"], producto="Papas")
    cuenta = client.get(f"/api/cuentas/{cuenta_id}", headers=headers["recepcion"]).json()
    assert cuenta["estado"] == "ABIERTA" and len(cuenta["pedidos"]) == 2


def test_mesa_inexistente_y_pedidos_sin_cuenta_se_cobran_antes(client, headers, productos):
    r = client.post("/api/pedidos", headers=headers["recepcion"],
                    json={"items": [{"producto_id": productos["Papas"], "cantidad": 1}], "mesa_id": 999})
    assert r.status_code == 422
    # Un pedido con la mesa escrita a mano (sin cuenta) se sigue cobrando antes de entregar
    r = client.post("/api/pedidos", headers=headers["recepcion"],
                    json={"items": [{"producto_id": productos["Papas"], "cantidad": 1}], "tipo": "MESA", "mesa": "9"})
    pid = r.json()["id"]
    assert r.json()["cuenta_id"] is None
    for estado in ("EN_PREPARACION", "LISTO"):
        client.post(f"/api/pedidos/{pid}/estado", headers=headers["cocina"], json={"estado": estado})
    assert client.post(f"/api/pedidos/{pid}/estado", headers=headers["recepcion"],
                       json={"estado": "ENTREGADO"}).status_code == 409


def test_recepcion_recibe_avisos_de_mesas_y_caja(client, headers, tokens, mesa):
    with client.websocket_connect(f"/api/ws?token={tokens['recepcion']}") as recepcion, \
         client.websocket_connect(f"/api/ws?token={tokens['cocina']}") as cocina:
        assert recepcion.receive_json()["evento"] == "conectado"
        assert cocina.receive_json()["evento"] == "conectado"
        client.post(f"/api/mesas/{mesa['id']}/abrir", headers=headers["recepcion"], json={})
        assert recepcion.receive_json()["evento"] == "mesas_actualizadas"
        client.post("/api/caja/abrir", headers=headers["recepcion"], json={"fondo_inicial": "0"})
        assert recepcion.receive_json()["evento"] == "caja_actualizada"
        # Cocina no recibe nada de esto
        cocina.send_text("ping")
        assert cocina.receive_json()["evento"] == "pong"
