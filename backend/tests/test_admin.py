from decimal import Decimal

import pytest


@pytest.fixture
def proveedor(client, headers):
    r = client.post("/api/admin/proveedores", headers=headers["admin"],
                    json={"nombre": "Carnes del Valle", "cuit": "20-12345678-9", "rubro": "Carnicería"})
    assert r.status_code == 201
    return r.json()


@pytest.fixture
def insumo(client, headers, proveedor):
    r = client.post("/api/admin/insumos", headers=headers["admin"],
                    json={"nombre": "Medallón", "stock_actual": "10", "stock_minimo": "5",
                          "costo_unitario": "1000", "proveedor_id": proveedor["id"]})
    assert r.status_code == 201
    return r.json()


def test_solo_el_admin_entra(client, headers):
    for rol in ("cliente", "recepcion", "cocina"):
        assert client.get("/api/admin/proveedores", headers=headers[rol]).status_code == 403
    assert client.get("/api/admin/proveedores").status_code == 401
    assert client.get("/api/admin/proveedores", headers=headers["admin"]).status_code == 200


def test_proveedores(client, headers, proveedor):
    assert proveedor["deuda"] == "0.00"
    repetido = client.post("/api/admin/proveedores", headers=headers["admin"], json={"nombre": "Carnes del Valle"})
    assert repetido.status_code == 409
    cuit_malo = client.post("/api/admin/proveedores", headers=headers["admin"], json={"nombre": "X", "cuit": "123"})
    assert cuit_malo.status_code == 422

    r = client.patch(f"/api/admin/proveedores/{proveedor['id']}", headers=headers["admin"], json={"activo": False})
    assert r.json()["activo"] is False
    activos = client.get("/api/admin/proveedores", headers=headers["admin"], params={"solo_activos": True}).json()
    assert activos == []


def test_ajustes_de_stock(client, headers, insumo):
    url = f"/api/admin/insumos/{insumo['id']}/ajuste"
    r = client.post(url, headers=headers["admin"], json={"cantidad": "-6", "motivo": "Merma"})
    assert r.json()["stock_actual"] == "4.000"
    assert r.json()["bajo_stock"] is True
    # No se puede dejar el stock en negativo a mano
    assert client.post(url, headers=headers["admin"], json={"cantidad": "-5", "motivo": "Error"}).status_code == 409

    bajos = client.get("/api/admin/insumos", headers=headers["admin"], params={"solo_bajo_stock": True}).json()
    assert [i["id"] for i in bajos] == [insumo["id"]]
    movimientos = client.get(f"/api/admin/insumos/{insumo['id']}/movimientos", headers=headers["admin"]).json()
    assert [m["motivo"] for m in movimientos] == ["Merma"]


def test_compra_suma_stock_y_genera_deuda(client, headers, proveedor, insumo):
    r = client.post("/api/admin/compras", headers=headers["admin"], json={
        "proveedor_id": proveedor["id"], "numero_factura": "A-0001",
        "items": [{"insumo_id": insumo["id"], "cantidad": "20", "costo_unitario": "1100.50"}],
    })
    assert r.status_code == 201
    compra = r.json()
    assert compra["estado"] == "PEDIDA"
    assert compra["total"] == "22010.00"

    # Mientras no llega, no cambia el stock ni hay deuda
    assert client.get("/api/admin/insumos", headers=headers["admin"]).json()[0]["stock_actual"] == "10.000"

    r = client.post(f"/api/admin/compras/{compra['id']}/recibir", headers=headers["admin"])
    assert r.json()["estado"] == "RECIBIDA"
    insumo_actual = client.get("/api/admin/insumos", headers=headers["admin"]).json()[0]
    assert insumo_actual["stock_actual"] == "30.000"
    assert insumo_actual["costo_unitario"] == "1100.50"
    assert client.get("/api/admin/proveedores", headers=headers["admin"]).json()[0]["deuda"] == "22010.00"

    # No se recibe dos veces ni se anula algo que ya llegó
    assert client.post(f"/api/admin/compras/{compra['id']}/recibir", headers=headers["admin"]).status_code == 409
    assert client.post(f"/api/admin/compras/{compra['id']}/anular", headers=headers["admin"]).status_code == 409

    r = client.post(f"/api/admin/compras/{compra['id']}/pagar", headers=headers["admin"])
    assert r.json()["pagada"] is True
    assert client.get("/api/admin/proveedores", headers=headers["admin"]).json()[0]["deuda"] == "0.00"
    assert client.post(f"/api/admin/compras/{compra['id']}/pagar", headers=headers["admin"]).status_code == 409


def test_compra_recibida_en_el_momento_y_anulada(client, headers, proveedor, insumo):
    recibida = client.post("/api/admin/compras", headers=headers["admin"], json={
        "proveedor_id": proveedor["id"], "recibida": True,
        "items": [{"insumo_id": insumo["id"], "cantidad": "5", "costo_unitario": "1000"}],
    }).json()
    assert recibida["estado"] == "RECIBIDA"

    pedida = client.post("/api/admin/compras", headers=headers["admin"], json={
        "proveedor_id": proveedor["id"], "items": [{"insumo_id": insumo["id"], "cantidad": "5", "costo_unitario": "1000"}],
    }).json()
    r = client.post(f"/api/admin/compras/{pedida['id']}/anular", headers=headers["admin"])
    assert r.json()["estado"] == "ANULADA"
    assert client.post(f"/api/admin/compras/{pedida['id']}/recibir", headers=headers["admin"]).status_code == 409

    pendientes = client.get("/api/admin/compras", headers=headers["admin"], params={"estado": "PEDIDA"}).json()
    assert pendientes == []


def test_receta_descuenta_stock_cuando_cocina_empieza(client, headers, productos, insumo):
    r = client.put(f"/api/admin/productos/{productos['Hamburguesa']}/receta", headers=headers["admin"],
                   json=[{"insumo_id": insumo["id"], "cantidad": "2"}])
    assert r.status_code == 200
    assert r.json()[0]["nombre_insumo"] == "Medallón"

    pedido = client.post("/api/pedidos", headers=headers["recepcion"],
                         json={"items": [{"producto_id": productos["Hamburguesa"], "cantidad": 3}]}).json()
    # Confirmado todavía no descuenta
    assert client.get("/api/admin/insumos", headers=headers["admin"]).json()[0]["stock_actual"] == "10.000"

    client.post(f"/api/pedidos/{pedido['id']}/estado", headers=headers["cocina"], json={"estado": "EN_PREPARACION"})
    insumo_actual = client.get("/api/admin/insumos", headers=headers["admin"]).json()[0]
    assert insumo_actual["stock_actual"] == "4.000"  # 10 - 3 hamburguesas x 2 medallones
    assert insumo_actual["bajo_stock"] is True

    # Si no alcanza, igual se descuenta y queda en negativo para que el admin lo vea
    otro = client.post("/api/pedidos", headers=headers["recepcion"],
                       json={"items": [{"producto_id": productos["Hamburguesa"], "cantidad": 3}]}).json()
    client.post(f"/api/pedidos/{otro['id']}/estado", headers=headers["cocina"], json={"estado": "EN_PREPARACION"})
    assert client.get("/api/admin/insumos", headers=headers["admin"]).json()[0]["stock_actual"] == "-2.000"


def test_receta_invalida(client, headers, productos, insumo):
    url = f"/api/admin/productos/{productos['Papas']}/receta"
    repetida = [{"insumo_id": insumo["id"], "cantidad": "1"}, {"insumo_id": insumo["id"], "cantidad": "2"}]
    assert client.put(url, headers=headers["admin"], json=repetida).status_code == 422
    assert client.put(url, headers=headers["admin"], json=[{"insumo_id": 999, "cantidad": "1"}]).status_code == 422
    assert client.put(url, headers=headers["admin"], json=[]).json() == []


def test_gastos(client, headers):
    r = client.post("/api/admin/gastos", headers=headers["admin"],
                    json={"categoria": "ALQUILER", "descripcion": "Alquiler diciembre", "monto": "350000", "fecha": "2026-12-01"})
    assert r.status_code == 201
    gasto = r.json()
    del_rango = client.get("/api/admin/gastos", headers=headers["admin"],
                           params={"desde": "2026-12-01", "hasta": "2026-12-01"}).json()
    assert [g["id"] for g in del_rango] == [gasto["id"]]
    fuera = client.get("/api/admin/gastos", headers=headers["admin"],
                       params={"desde": "2026-11-01", "hasta": "2026-11-30"}).json()
    assert fuera == []
    assert client.delete(f"/api/admin/gastos/{gasto['id']}", headers=headers["admin"]).status_code == 204
    assert client.post("/api/admin/gastos", headers=headers["admin"],
                       json={"categoria": "OTROS", "descripcion": "x", "monto": "-1"}).status_code == 422


def test_resumen_del_dia(client, headers, productos, proveedor, insumo):
    # Una venta entregada y cobrada, una cancelada con devolución y una en curso
    def pedir():
        return client.post("/api/pedidos", headers=headers["recepcion"],
                           json={"items": [{"producto_id": productos["Hamburguesa"], "cantidad": 2}]}).json()["id"]

    def mover(pid, estado, rol):
        client.post(f"/api/pedidos/{pid}/estado", headers=headers[rol], json={"estado": estado})

    vendido = pedir()
    client.post(f"/api/pedidos/{vendido}/pagos", headers=headers["recepcion"], json={"metodo": "DEBITO", "monto": "17000"})
    mover(vendido, "EN_PREPARACION", "cocina")
    mover(vendido, "LISTO", "cocina")
    mover(vendido, "ENTREGADO", "recepcion")

    cancelado = pedir()
    client.post(f"/api/pedidos/{cancelado}/pagos", headers=headers["recepcion"], json={"metodo": "EFECTIVO", "monto": "17000"})
    mover(cancelado, "CANCELADO", "recepcion")
    pedir()

    client.post("/api/admin/gastos", headers=headers["admin"],
                json={"categoria": "SERVICIOS", "descripcion": "Luz", "monto": "5000"})
    client.post("/api/admin/compras", headers=headers["admin"], json={
        "proveedor_id": proveedor["id"], "recibida": True,
        "items": [{"insumo_id": insumo["id"], "cantidad": "2", "costo_unitario": "1000"}]})

    r = client.get("/api/admin/resumen", headers=headers["admin"])
    assert r.status_code == 200
    resumen = r.json()
    assert resumen["ingresos"] == "17000.00"  # el efectivo se devolvió
    assert {m["nombre"]: m["monto"] for m in resumen["ingresos_por_metodo"]} == {"DEBITO": "17000.00", "EFECTIVO": "0.00"}
    assert resumen["pedidos_entregados"] == 1
    assert resumen["pedidos_cancelados"] == 1
    assert resumen["pedidos_en_curso"] == 1
    assert resumen["ticket_promedio"] == "17000.00"
    assert resumen["mas_vendidos"] == [{"nombre": "Hamburguesa", "cantidad": 2, "total": "17000.00"}]
    assert resumen["gastos"] == "5000.00"
    assert resumen["compras"] == "2000.00"
    assert resumen["resultado"] == "10000.00"
    assert resumen["deuda_proveedores"] == "2000.00"

    assert client.get("/api/admin/resumen", headers=headers["admin"],
                      params={"desde": "2026-12-10", "hasta": "2026-12-01"}).status_code == 422


def test_usuarios(client, headers, usuarios):
    r = client.post("/api/admin/usuarios", headers=headers["admin"],
                    json={"nombre": "Laura", "email": "laura@resto.com", "password": "segura123", "rol": "COCINA"})
    assert r.status_code == 201
    laura = r.json()
    assert client.post("/api/auth/login", json={"email": "laura@resto.com", "password": "segura123"}).status_code == 200

    client.patch(f"/api/admin/usuarios/{laura['id']}", headers=headers["admin"], json={"activo": False})
    assert client.post("/api/auth/login", json={"email": "laura@resto.com", "password": "segura123"}).status_code == 401

    # El admin no puede sacarse el rol ni desactivarse
    yo = usuarios["admin"].id
    assert client.patch(f"/api/admin/usuarios/{yo}", headers=headers["admin"], json={"activo": False}).status_code == 409
    assert client.patch(f"/api/admin/usuarios/{yo}", headers=headers["admin"], json={"rol": "COCINA"}).status_code == 409

    cocineros = client.get("/api/admin/usuarios", headers=headers["admin"], params={"rol": "COCINA"}).json()
    assert {u["email"] for u in cocineros} == {"cocina@test.com", "laura@resto.com"}


def test_admin_maneja_pedidos_y_menu(client, headers, productos):
    pid = client.post("/api/pedidos", headers=headers["cliente"],
                      json={"items": [{"producto_id": productos["Papas"], "cantidad": 1}]}).json()["id"]
    assert client.get("/api/pedidos", headers=headers["admin"]).json()[0]["id"] == pid
    r = client.post(f"/api/pedidos/{pid}/estado", headers=headers["admin"], json={"estado": "CANCELADO", "motivo": "Prueba"})
    assert r.status_code == 200
    r = client.patch(f"/api/productos/{productos['Papas']}", headers=headers["admin"], json={"precio": "5000"})
    assert Decimal(r.json()["precio"]) == Decimal("5000")


def test_admin_recibe_avisos_en_vivo(client, headers, tokens, proveedor, insumo, productos):
    with client.websocket_connect(f"/api/ws?token={tokens['admin']}") as admin, \
         client.websocket_connect(f"/api/ws?token={tokens['recepcion']}") as recepcion:
        admin.receive_json()
        recepcion.receive_json()

        client.post(f"/api/admin/insumos/{insumo['id']}/ajuste", headers=headers["admin"],
                    json={"cantidad": "1", "motivo": "Conteo"})
        assert admin.receive_json()["evento"] == "stock_actualizado"

        # Los pedidos también le llegan al admin
        client.post("/api/pedidos", headers=headers["cliente"],
                    json={"items": [{"producto_id": productos["Papas"], "cantidad": 1}]})
        assert admin.receive_json()["evento"] == "pedido_creado"
        # Recepción no recibe los avisos administrativos, solo el pedido
        assert recepcion.receive_json()["evento"] == "pedido_creado"


def test_desactivar_usuario_corta_su_conexion_en_vivo(client, headers, tokens, usuarios):
    from starlette.websockets import WebSocketDisconnect

    with client.websocket_connect(f"/api/ws?token={tokens['cocina']}") as cocina:
        cocina.receive_json()
        client.patch(f"/api/admin/usuarios/{usuarios['cocina'].id}", headers=headers["admin"], json={"activo": False})
        with pytest.raises(WebSocketDisconnect):
            cocina.receive_json()
