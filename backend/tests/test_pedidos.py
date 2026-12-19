def pedir(client, headers, productos, **extra):
    cuerpo = {"items": [{"producto_id": productos["Hamburguesa"], "cantidad": 2},
                        {"producto_id": productos["Papas"], "cantidad": 1, "notas": "sin sal"}]}
    cuerpo.update(extra)
    return client.post("/api/pedidos", headers=headers, json=cuerpo)


def mover(client, headers, pedido_id, estado, **extra):
    return client.post(f"/api/pedidos/{pedido_id}/estado", headers=headers, json={"estado": estado, **extra})


def cobrar(client, headers, pedido_id, monto, metodo="EFECTIVO"):
    return client.post(f"/api/pedidos/{pedido_id}/pagos", headers=headers, json={"metodo": metodo, "monto": monto})


def test_flujo_completo(client, headers, productos):
    r = pedir(client, headers["cliente"], productos)
    assert r.status_code == 201
    pedido = r.json()
    assert pedido["estado"] == "PENDIENTE"
    assert pedido["total"] == "21500.00"
    assert pedido["saldo"] == "21500.00"
    pid = pedido["id"]

    # Cocina todavía no lo ve
    assert client.get("/api/pedidos", headers=headers["cocina"]).json() == []

    assert mover(client, headers["recepcion"], pid, "CONFIRMADO").status_code == 200
    assert [p["id"] for p in client.get("/api/pedidos", headers=headers["cocina"]).json()] == [pid]

    assert mover(client, headers["cocina"], pid, "EN_PREPARACION").status_code == 200
    assert mover(client, headers["cocina"], pid, "LISTO").status_code == 200

    # No se entrega sin cobrar
    r = mover(client, headers["recepcion"], pid, "ENTREGADO")
    assert r.status_code == 409

    r = cobrar(client, headers["recepcion"], pid, "25000")
    assert r.status_code == 200
    assert r.json()["vuelto"] == "3500.00"
    assert r.json()["pedido"]["estado_pago"] == "PAGADO"

    r = mover(client, headers["recepcion"], pid, "ENTREGADO")
    assert r.status_code == 200
    final = r.json()
    assert final["estado"] == "ENTREGADO"
    assert [c["hacia"] for c in final["historial"]] == [
        "PENDIENTE", "CONFIRMADO", "EN_PREPARACION", "LISTO", "ENTREGADO"]


def test_recepcion_toma_pedido_en_mostrador(client, headers, productos):
    r = pedir(client, headers["recepcion"], productos, tipo="MESA", mesa="4", nombre_cliente="Juan")
    assert r.status_code == 201
    pedido = r.json()
    assert pedido["estado"] == "CONFIRMADO"  # va directo a cocina
    assert pedido["nombre_cliente"] == "Juan"
    assert pedido["cliente_id"] is None


def test_mesa_obligatoria(client, headers, productos):
    r = pedir(client, headers["recepcion"], productos, tipo="MESA")
    assert r.status_code == 422


def test_cocina_no_puede_pedir(client, headers, productos):
    assert pedir(client, headers["cocina"], productos).status_code == 403


def test_producto_no_disponible(client, headers, productos):
    r = client.post("/api/pedidos", headers=headers["cliente"],
                    json={"items": [{"producto_id": productos["Flan"], "cantidad": 1}]})
    assert r.status_code == 409
    r = client.post("/api/pedidos", headers=headers["cliente"],
                    json={"items": [{"producto_id": 9999, "cantidad": 1}]})
    assert r.status_code == 422


def test_transiciones_invalidas_y_permisos(client, headers, productos):
    pid = pedir(client, headers["cliente"], productos).json()["id"]
    # Cocina no puede confirmar, y no se puede saltar estados
    assert mover(client, headers["cocina"], pid, "CONFIRMADO").status_code == 403
    assert mover(client, headers["recepcion"], pid, "LISTO").status_code == 409
    # El cliente no puede confirmar su propio pedido
    assert mover(client, headers["cliente"], pid, "CONFIRMADO").status_code == 403


def test_cliente_solo_ve_y_cancela_lo_suyo(client, headers, productos):
    pid = pedir(client, headers["cliente"], productos).json()["id"]
    assert client.get(f"/api/pedidos/{pid}", headers=headers["otro_cliente"]).status_code == 404
    assert client.get("/api/pedidos", headers=headers["otro_cliente"]).json() == []
    assert mover(client, headers["otro_cliente"], pid, "CANCELADO").status_code == 404

    r = mover(client, headers["cliente"], pid, "CANCELADO", motivo="Me arrepentí")
    assert r.status_code == 200
    assert r.json()["motivo_cancelacion"] == "Me arrepentí"


def test_cliente_no_cancela_si_ya_esta_confirmado(client, headers, productos):
    pid = pedir(client, headers["cliente"], productos).json()["id"]
    mover(client, headers["recepcion"], pid, "CONFIRMADO")
    assert mover(client, headers["cliente"], pid, "CANCELADO").status_code == 403


def test_cancelar_pedido_pagado_registra_devolucion(client, headers, productos):
    pid = pedir(client, headers["recepcion"], productos).json()["id"]
    cobrar(client, headers["recepcion"], pid, "21500", metodo="DEBITO")
    r = mover(client, headers["recepcion"], pid, "CANCELADO", motivo="Se cortó la luz")
    assert r.status_code == 200
    pedido = r.json()
    assert pedido["estado_pago"] == "REEMBOLSADO"
    assert pedido["pagado"] == "0.00"
    assert pedido["pagos"][-1]["es_reembolso"] is True
    assert cobrar(client, headers["recepcion"], pid, "100").status_code == 409


def test_pagos_parciales_y_limites(client, headers, productos):
    pid = pedir(client, headers["recepcion"], productos).json()["id"]
    r = cobrar(client, headers["recepcion"], pid, "10000", metodo="CREDITO")
    assert r.json()["pedido"]["estado_pago"] == "PENDIENTE"
    assert r.json()["pedido"]["saldo"] == "11500.00"
    # Con tarjeta no se puede cobrar de más
    assert cobrar(client, headers["recepcion"], pid, "20000", metodo="DEBITO").status_code == 422
    r = cobrar(client, headers["recepcion"], pid, "11500", metodo="TRANSFERENCIA")
    assert r.json()["pedido"]["estado_pago"] == "PAGADO"
    assert cobrar(client, headers["recepcion"], pid, "1").status_code == 409
    # Solo recepción cobra
    assert cobrar(client, headers["cliente"], pid, "1").status_code == 403


def test_filtros_de_listado(client, headers, productos):
    a = pedir(client, headers["cliente"], productos).json()["id"]
    b = pedir(client, headers["cliente"], productos).json()["id"]
    mover(client, headers["recepcion"], b, "CANCELADO")
    activos = client.get("/api/pedidos", headers=headers["recepcion"], params={"activos": True}).json()
    assert [p["id"] for p in activos] == [a]
    cancelados = client.get("/api/pedidos", headers=headers["recepcion"], params={"estado": "CANCELADO"}).json()
    assert [p["id"] for p in cancelados] == [b]
