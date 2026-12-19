import pytest

from app.config import Settings


def test_limite_de_intentos_de_login(client, usuarios):
    for _ in range(5):
        r = client.post("/api/auth/login", json={"email": "cliente@test.com", "password": "mal"})
        assert r.status_code == 401
    r = client.post("/api/auth/login", json={"email": "cliente@test.com", "password": "password123"})
    assert r.status_code == 429
    assert "Retry-After" in r.headers
    # Otra cuenta desde la misma IP todavía puede entrar
    assert client.post("/api/auth/login", json={"email": "cocina@test.com", "password": "password123"}).status_code == 200


def test_produccion_exige_configuracion_segura():
    Settings(entorno="desarrollo").validar()  # en desarrollo no exige nada
    with pytest.raises(RuntimeError, match="JWT_SECRET"):
        Settings(entorno="produccion", seed_demo=False).validar()
    with pytest.raises(RuntimeError, match="SEED_DEMO"):
        Settings(entorno="produccion", jwt_secret="x" * 40, seed_demo=True).validar()
    Settings(entorno="produccion", jwt_secret="x" * 40, seed_demo=False).validar()


def test_usuario_desactivado_pierde_acceso(client, headers, usuarios, session):
    usuario = usuarios["cliente"]
    usuario.activo = False
    session.add(usuario)
    session.commit()
    assert client.get("/api/auth/yo", headers=headers["cliente"]).status_code == 401
