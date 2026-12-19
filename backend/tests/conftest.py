import os

# Por defecto los tests usan SQLite en memoria para correr rápido.
# Para correrlos contra PostgreSQL: TEST_DATABASE_URL=postgresql+psycopg://... pytest
os.environ["DATABASE_URL"] = os.environ.get("TEST_DATABASE_URL", "sqlite://")
os.environ["SEED_DEMO"] = "false"
os.environ["BCRYPT_ROUNDS"] = "4"

from decimal import Decimal  # noqa: E402

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlmodel import Session, SQLModel  # noqa: E402

from app import models  # noqa: E402,F401
from app.database import engine  # noqa: E402
from app.main import app  # noqa: E402
from app.models import Categoria, Producto, Rol, Usuario  # noqa: E402
from app.security import crear_token, hashear_password  # noqa: E402
from app.services.intentos import limite_por_email, limite_por_ip  # noqa: E402


@pytest.fixture(autouse=True)
def base_limpia():
    limite_por_email.reiniciar()
    limite_por_ip.reiniciar()
    SQLModel.metadata.drop_all(engine)
    SQLModel.metadata.create_all(engine)
    yield
    SQLModel.metadata.drop_all(engine)


@pytest.fixture
def session():
    with Session(engine) as s:
        yield s


@pytest.fixture
def client():
    with TestClient(app) as c:
        yield c


def _crear_usuario(session: Session, email: str, rol: Rol) -> Usuario:
    usuario = Usuario(nombre=email.split("@")[0].title(), email=email, rol=rol,
                      password_hash=hashear_password("password123"))
    session.add(usuario)
    session.commit()
    session.refresh(usuario)
    return usuario


@pytest.fixture
def usuarios(session):
    return {
        "cliente": _crear_usuario(session, "cliente@test.com", Rol.CLIENTE),
        "otro_cliente": _crear_usuario(session, "otro@test.com", Rol.CLIENTE),
        "recepcion": _crear_usuario(session, "recepcion@test.com", Rol.RECEPCION),
        "cocina": _crear_usuario(session, "cocina@test.com", Rol.COCINA),
        "admin": _crear_usuario(session, "admin@test.com", Rol.ADMIN),
    }


@pytest.fixture
def headers(usuarios):
    return {nombre: {"Authorization": f"Bearer {crear_token(u)}"} for nombre, u in usuarios.items()}


@pytest.fixture
def tokens(usuarios):
    return {nombre: crear_token(u) for nombre, u in usuarios.items()}


@pytest.fixture
def productos(session):
    categoria = Categoria(nombre="Comidas")
    session.add(categoria)
    session.flush()
    lista = [
        Producto(nombre="Hamburguesa", precio=Decimal("8500.00"), categoria_id=categoria.id),
        Producto(nombre="Papas", precio=Decimal("4500.00"), categoria_id=categoria.id),
        Producto(nombre="Flan", precio=Decimal("3000.00"), categoria_id=categoria.id, disponible=False),
    ]
    session.add_all(lista)
    session.commit()
    return {p.nombre: p.id for p in lista}
