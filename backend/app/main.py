from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlmodel import Session

from app.config import settings
from app.database import engine, init_db
from app.routers import admin, auth, menu, operacion, pedidos, reportes, ws
from app.seed import cargar_demo


@asynccontextmanager
async def ciclo_de_vida(_: FastAPI):
    settings.validar()
    init_db()
    if settings.seed_demo:
        with Session(engine) as session:
            cargar_demo(session)
    yield


app = FastAPI(
    title="Restaurante Pedidos",
    version="0.1.0",
    lifespan=ciclo_de_vida,
    docs_url="/api/docs",
    redoc_url=None,
    openapi_url="/api/openapi.json",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

for router in (auth.router, menu.router, pedidos.router, admin.router, reportes.router, operacion.router, ws.router):
    app.include_router(router, prefix="/api")


@app.get("/api/salud", tags=["salud"])
def salud():
    return {"ok": True}
