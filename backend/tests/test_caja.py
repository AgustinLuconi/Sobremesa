def pedido_cobrado(client, headers, productos, monto, metodo="EFECTIVO"):
    r = client.post("/api/pedidos", headers=headers["recepcion"],
                    json={"items": [{"producto_id": productos["Papas"], "cantidad": 1}], "tipo": "MOSTRADOR"})
    pid = r.json()["id"]
    r = client.post(f"/api/pedidos/{pid}/pagos", headers=headers["recepcion"], json={"metodo": metodo, "monto": monto})
    assert r.status_code == 200
    return pid


def test_turno_completo_con_arqueo(client, headers, productos):
    h = headers["recepcion"]
    assert client.get("/api/caja/actual", headers=h).json() is None
    assert client.post("/api/caja/movimientos", headers=h,
                       json={"tipo": "RETIRO", "monto": "100", "motivo": "Prueba"}).status_code == 409

    r = client.post("/api/caja/abrir", headers=h, json={"fondo_inicial": "10000"})
    assert r.status_code == 201
    assert r.json()["abierta"] is True
    assert r.json()["abierta_por"] == "Recepcion"
    # No hay dos cajas abiertas a la vez
    assert client.post("/api/caja/abrir", headers=h, json={"fondo_inicial": "0"}).status_code == 409

    pedido_cobrado(client, headers, productos, "5000")             # efectivo: 4500 y 500 de vuelto
    pedido_cobrado(client, headers, productos, "4500", "DEBITO")
    cancelado = pedido_cobrado(client, headers, productos, "4500")  # efectivo que después se devuelve
    client.post(f"/api/pedidos/{cancelado}/estado", headers=h, json={"estado": "CANCELADO", "motivo": "Se fue"})

    client.post("/api/caja/movimientos", headers=h, json={"tipo": "INGRESO", "monto": "2000", "motivo": "Cambio del banco"})
    r = client.post("/api/caja/movimientos", headers=h, json={"tipo": "RETIRO", "monto": "3000", "motivo": "Pago al verdulero"})
    actual = r.json()
    assert actual["efectivo_cobrado"] == "4500.00"
    assert actual["total_cobrado"] == "9000.00"
    assert actual["cantidad_cobros"] == 3
    assert actual["efectivo_esperado"] == "13500.00"  # 10000 + 4500 + 2000 - 3000
    assert {m["nombre"]: m["monto"] for m in actual["cobros_por_metodo"]} == {"DEBITO": "4500.00", "EFECTIVO": "4500.00"}
    assert [m["tipo"] for m in actual["movimientos"]] == ["INGRESO", "RETIRO"]

    # No se puede retirar más de lo que debería haber
    assert client.post("/api/caja/movimientos", headers=h,
                       json={"tipo": "RETIRO", "monto": "20000", "motivo": "Demasiado"}).status_code == 409

    r = client.post("/api/caja/cerrar", headers=h, json={"efectivo_contado": "13200", "notas": "Faltan 300"})
    cierre = r.json()
    assert cierre["abierta"] is False
    assert cierre["efectivo_esperado"] == "13500.00"
    assert cierre["diferencia"] == "-300.00"
    assert cierre["cerrada_por"] == "Recepcion"
    assert client.get("/api/caja/actual", headers=h).json() is None

    # Un cobro después del cierre no cambia el turno cerrado
    pedido_cobrado(client, headers, productos, "4500")
    turnos = client.get("/api/caja/turnos", headers=headers["admin"]).json()
    assert len(turnos) == 1 and turnos[0]["diferencia"] == "-300.00" and turnos[0]["total_cobrado"] == "9000.00"
    detalle = client.get(f"/api/caja/turnos/{turnos[0]['id']}", headers=headers["admin"]).json()
    assert detalle["efectivo_cobrado"] == "4500.00" and detalle["notas"] == "Faltan 300"
    assert client.get("/api/caja/turnos/999", headers=headers["admin"]).status_code == 404


def test_permisos_de_caja(client, headers):
    for rol in ("cliente", "cocina"):
        assert client.get("/api/caja/actual", headers=headers[rol]).status_code == 403
        assert client.post("/api/caja/abrir", headers=headers[rol], json={"fondo_inicial": "0"}).status_code == 403
    assert client.post("/api/caja/abrir", headers=headers["admin"], json={"fondo_inicial": "-1"}).status_code == 422
    assert client.post("/api/caja/cerrar", headers=headers["admin"], json={"efectivo_contado": "0"}).status_code == 409
