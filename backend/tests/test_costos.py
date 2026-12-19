import pytest


@pytest.fixture
def con_recetas(client, headers, productos):
    a = headers["admin"]
    medallon = client.post("/api/admin/insumos", headers=a, json={
        "nombre": "Medallón", "stock_actual": "10", "costo_unitario": "1000"}).json()
    papa = client.post("/api/admin/insumos", headers=a, json={
        "nombre": "Papa", "unidad": "KG", "stock_actual": "10", "costo_unitario": "700"}).json()
    client.put(f"/api/admin/productos/{productos['Hamburguesa']}/receta", headers=a,
               json=[{"insumo_id": medallon["id"], "cantidad": "1"}])
    client.put(f"/api/admin/productos/{productos['Papas']}/receta", headers=a,
               json=[{"insumo_id": papa["id"], "cantidad": "0.4"}])
    limonada = client.post("/api/productos", headers=a, json={"nombre": "Limonada", "precio": "3000"}).json()
    return {"medallon": medallon, "papa": papa, "limonada": limonada["id"]}


def vender(client, headers, items):
    h = headers["recepcion"]
    pedido = client.post("/api/pedidos", headers=h, json={"items": items, "tipo": "MOSTRADOR"}).json()
    client.post(f"/api/pedidos/{pedido['id']}/pagos", headers=h, json={"metodo": "DEBITO", "monto": pedido["total"]})
    for estado, quien in (("EN_PREPARACION", "cocina"), ("LISTO", "cocina"), ("ENTREGADO", "recepcion")):
        assert client.post(f"/api/pedidos/{pedido['id']}/estado", headers=headers[quien],
                           json={"estado": estado}).status_code == 200


def test_merma_baja_stock_y_queda_registrada(client, headers, con_recetas):
    medallon = con_recetas["medallon"]
    r = client.post("/api/mermas", headers=headers["cocina"],
                    json={"insumo_id": medallon["id"], "cantidad": "2", "motivo": "VENCIMIENTO", "detalle": "Pasados"})
    assert r.status_code == 201
    assert r.json()["costo"] == "2000.00"
    assert r.json()["nombre_insumo"] == "Medallón"
    insumos = {i["nombre"]: i for i in client.get("/api/mermas/insumos", headers=headers["cocina"]).json()}
    assert insumos["Medallón"]["stock_actual"] == "8.000"
    movimientos = client.get(f"/api/admin/insumos/{medallon['id']}/movimientos", headers=headers["admin"]).json()
    assert movimientos[0]["motivo"] == "Merma por vencimiento: Pasados"

    # No se puede tirar más de lo que hay, ni la puede cargar un cliente
    assert client.post("/api/mermas", headers=headers["cocina"],
                       json={"insumo_id": medallon["id"], "cantidad": "50", "motivo": "ROTURA"}).status_code == 409
    assert client.post("/api/mermas", headers=headers["cliente"],
                       json={"insumo_id": medallon["id"], "cantidad": "1", "motivo": "ROTURA"}).status_code == 403
    assert client.post("/api/mermas", headers=headers["cocina"],
                       json={"insumo_id": 999, "cantidad": "1", "motivo": "ROTURA"}).status_code == 404
    assert len(client.get("/api/mermas", headers=headers["admin"]).json()) == 1
    assert client.get("/api/mermas", headers=headers["cocina"]).status_code == 403


def test_food_cost_real_contra_teorico(client, headers, productos, con_recetas):
    vender(client, headers, [{"producto_id": productos["Hamburguesa"], "cantidad": 2},
                             {"producto_id": productos["Papas"], "cantidad": 1},
                             {"producto_id": con_recetas["limonada"], "cantidad": 1}])
    client.post("/api/mermas", headers=headers["cocina"],
                json={"insumo_id": con_recetas["medallon"]["id"], "cantidad": "1", "motivo": "PREPARACION"})
    # Al contar el inventario faltaban 100 g de papa
    client.post(f"/api/admin/insumos/{con_recetas['papa']['id']}/ajuste", headers=headers["admin"],
                json={"cantidad": "-0.1", "motivo": "Conteo"})
    # Una compra no cuenta como consumo
    proveedor = client.post("/api/admin/proveedores", headers=headers["admin"], json={"nombre": "Prov"}).json()
    client.post("/api/admin/compras", headers=headers["admin"], json={
        "proveedor_id": proveedor["id"], "recibida": True,
        "items": [{"insumo_id": con_recetas["papa"]["id"], "cantidad": "5", "costo_unitario": "700"}]})

    r = client.get("/api/admin/reportes/food-cost", headers=headers["admin"]).json()
    assert r["ventas"] == "24500.00"
    assert r["costo_teorico"] == "2280.00"   # 2 medallones + 0,4 kg de papa
    assert r["costo_real"] == "3350.00"      # 3 medallones + 0,5 kg de papa
    assert r["diferencia"] == "1070.00"
    assert r["food_cost_teorico"] == 9.3
    assert r["food_cost_real"] == 13.7
    assert r["mermas"] == "1000.00"
    assert r["mermas_por_motivo"] == [{"nombre": "PREPARACION", "monto": "1000.00"}]
    assert r["productos_sin_receta"] == ["Limonada"]
    filas = {f["nombre"]: f for f in r["insumos"]}
    assert filas["Medallón"]["teorico"] == "2.000" and filas["Medallón"]["real"] == "3.000"
    assert filas["Papa"]["diferencia"] == "0.100" and filas["Papa"]["diferencia_costo"] == "70.00"
    assert r["insumos"][0]["nombre"] == "Medallón"  # la diferencia más cara primero


def test_ingenieria_de_menu(client, headers, productos, con_recetas):
    sin_ventas = client.get("/api/admin/reportes/menu", headers=headers["admin"]).json()
    assert {p["clase"] for p in sin_ventas["platos"]} == {"SIN_VENTAS"}

    vender(client, headers, [{"producto_id": productos["Hamburguesa"], "cantidad": 2},
                             {"producto_id": productos["Papas"], "cantidad": 1},
                             {"producto_id": con_recetas["limonada"], "cantidad": 1}])
    r = client.get("/api/admin/reportes/menu", headers=headers["admin"]).json()
    assert r["total_vendidos"] == 4
    assert r["umbral_popularidad"] == 23.3      # 3 platos en carta (el flan no está disponible)
    assert r["margen_promedio"] == "6406.67"
    platos = {p["nombre"]: p for p in r["platos"]}
    assert set(platos) == {"Hamburguesa", "Papas", "Limonada"}
    assert platos["Hamburguesa"]["clase"] == "ESTRELLA"
    assert platos["Hamburguesa"]["margen_unitario"] == "7500.00"
    assert platos["Hamburguesa"]["margen_total"] == "15000.00"
    assert platos["Hamburguesa"]["mix"] == 50.0
    assert platos["Papas"]["clase"] == "CABALLO"  # se vende pero deja poco
    assert platos["Limonada"]["clase"] == "SIN_RECETA"
    assert platos["Limonada"]["costo"] is None
    assert client.get("/api/admin/reportes/menu", headers=headers["recepcion"]).status_code == 403
