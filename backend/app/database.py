from collections.abc import Iterator

from sqlalchemy.pool import StaticPool
from sqlmodel import Session, SQLModel, create_engine

from app.config import settings


def crear_engine(url: str):
    if url.startswith("sqlite"):
        # SQLite solo se usa en los tests rápidos
        return create_engine(url, connect_args={"check_same_thread": False}, poolclass=StaticPool)
    return create_engine(url, pool_pre_ping=True)


engine = crear_engine(settings.database_url)


def init_db() -> None:
    # Importar los modelos para que queden registrados en la metadata.
    from app import models  # noqa: F401

    SQLModel.metadata.create_all(engine)


def get_session() -> Iterator[Session]:
    with Session(engine) as session:
        yield session
