def test_listar_productos(client, productos):
    todos = client.get("/api/productos").json()
    assert len(todos) == 3
    disponibles = client.get("/api/productos", params={"solo_disponibles": True}).json()
    assert {p["nombre"] for p in disponibles} == {"Hamburguesa", "Papas"}


def test_recepcion_maneja_el_menu(client, headers, productos):
    r = client.post("/api/productos", headers=headers["recepcion"],
                    json={"nombre": "Ensalada", "precio": "5200.50"})
    assert r.status_code == 201
    assert r.json()["precio"] == "5200.50"

    r = client.patch(f"/api/productos/{productos['Flan']}", headers=headers["recepcion"],
                     json={"disponible": True})
    assert r.json()["disponible"] is True


def test_cliente_y_cocina_no_editan_menu(client, headers, productos):
    for rol in ("cliente", "cocina"):
        r = client.patch(f"/api/productos/{productos['Papas']}", headers=headers[rol], json={"precio": "1"})
        assert r.status_code == 403
