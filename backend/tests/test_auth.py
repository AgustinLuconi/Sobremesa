def test_registro_y_login(client):
    r = client.post("/api/auth/registro", json={"nombre": "Ana", "email": "Ana@Mail.com", "password": "secreta123"})
    assert r.status_code == 201
    assert r.json()["usuario"]["rol"] == "CLIENTE"
    assert r.json()["usuario"]["email"] == "ana@mail.com"

    r = client.post("/api/auth/login", json={"email": "ana@mail.com", "password": "secreta123"})
    assert r.status_code == 200
    token = r.json()["access_token"]

    r = client.get("/api/auth/yo", headers={"Authorization": f"Bearer {token}"})
    assert r.json()["nombre"] == "Ana"


def test_email_repetido(client):
    datos = {"nombre": "Ana", "email": "ana@mail.com", "password": "secreta123"}
    assert client.post("/api/auth/registro", json=datos).status_code == 201
    assert client.post("/api/auth/registro", json=datos).status_code == 409


def test_login_incorrecto(client, usuarios):
    r = client.post("/api/auth/login", json={"email": "cliente@test.com", "password": "mal"})
    assert r.status_code == 401


def test_sin_token(client):
    assert client.get("/api/auth/yo").status_code == 401
    assert client.get("/api/auth/yo", headers={"Authorization": "Bearer basura"}).status_code == 401
