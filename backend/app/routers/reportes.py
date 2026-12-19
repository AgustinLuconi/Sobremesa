"""Reportes del admin: tiempos de cocina, costo real contra teórico e ingeniería de menú."""

from datetime import date

from fastapi import APIRouter, Depends, HTTPException

from app.models import Rol
from app.schemas_operacion import FoodCost, IngenieriaMenu, ReporteCocina
from app.security import SessionDep, requiere_rol
from app.services import cocina, costos
from app.services.admin import hoy_local
from app.services.pedidos import ErrorNegocio

router = APIRouter(prefix="/admin/reportes", tags=["reportes"], dependencies=[Depends(requiere_rol(Rol.ADMIN))])


def _fechas(desde: date | None, hasta: date | None) -> tuple[date, date]:
    hoy = hoy_local()
    return desde or hoy, hasta or hoy


@router.get("/cocina", response_model=ReporteCocina)
def tiempos_de_cocina(session: SessionDep, desde: date | None = None, hasta: date | None = None):
    try:
        return cocina.reporte(session, *_fechas(desde, hasta))
    except ErrorNegocio as e:
        raise HTTPException(e.codigo, e.mensaje)


@router.get("/food-cost", response_model=FoodCost)
def food_cost(session: SessionDep, desde: date | None = None, hasta: date | None = None):
    try:
        return costos.food_cost(session, *_fechas(desde, hasta))
    except ErrorNegocio as e:
        raise HTTPException(e.codigo, e.mensaje)


@router.get("/menu", response_model=IngenieriaMenu)
def ingenieria_de_menu(session: SessionDep, desde: date | None = None, hasta: date | None = None):
    try:
        return costos.ingenieria_menu(session, *_fechas(desde, hasta))
    except ErrorNegocio as e:
        raise HTTPException(e.codigo, e.mensaje)
