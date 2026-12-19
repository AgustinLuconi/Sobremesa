"""Caja, mesas y cuentas, mermas y umbrales de cocina."""

from typing import Annotated

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, status
from sqlmodel import col, select

from app.models import Insumo, Merma, Mesa, Rol, TurnoCaja, Usuario
from app.schemas import PagoCrear
from app.schemas_operacion import (
    AbrirCaja,
    AbrirCuenta,
    CerrarCaja,
    CobroCuenta,
    CuentaLeer,
    Division,
    DivisionPedida,
    EstadoCaja,
    InsumoSimple,
    MermaCrear,
    MermaLeer,
    MesaCrear,
    MesaEditar,
    MesaLeer,
    MovimientoCajaCrear,
    TurnoResumido,
    Umbrales,
)
from app.security import SessionDep, requiere_rol
from app.services import caja, cocina, costos, mesas
from app.services.pedidos import ErrorNegocio, a_dict
from app.services.tiempo_real import gestor

Personal = Annotated[Usuario, Depends(requiere_rol(Rol.RECEPCION, Rol.COCINA, Rol.ADMIN))]
Recepcion = Annotated[Usuario, Depends(requiere_rol(Rol.RECEPCION, Rol.ADMIN))]
Admin = Annotated[Usuario, Depends(requiere_rol(Rol.ADMIN))]

router = APIRouter()


def _http(e: ErrorNegocio) -> HTTPException:
    return HTTPException(e.codigo, e.mensaje)


# --- Cocina ---
@router.get("/cocina/umbrales", response_model=Umbrales, tags=["cocina"])
def ver_umbrales(_: Personal):
    """Minutos desde que el pedido entra a cocina para pintarlo de amarillo y de rojo."""
    return cocina.umbrales()


# --- Caja ---
@router.get("/caja/actual", response_model=EstadoCaja | None, tags=["caja"])
def caja_actual(session: SessionDep, _: Recepcion):
    """La caja abierta con lo cobrado hasta ahora, o null si no hay ninguna abierta."""
    turno = caja.turno_abierto(session)
    return caja.estado(session, turno) if turno else None


@router.post("/caja/abrir", response_model=EstadoCaja, status_code=status.HTTP_201_CREATED, tags=["caja"])
def abrir_caja(datos: AbrirCaja, session: SessionDep, yo: Recepcion, tareas: BackgroundTasks):
    try:
        turno = caja.abrir(session, datos.fondo_inicial, yo)
    except ErrorNegocio as e:
        raise _http(e)
    tareas.add_task(gestor.avisar_personal, "caja_actualizada")
    return caja.estado(session, turno)


@router.post("/caja/movimientos", response_model=EstadoCaja, tags=["caja"])
def movimiento_caja(datos: MovimientoCajaCrear, session: SessionDep, yo: Recepcion, tareas: BackgroundTasks):
    """Retiro (se saca plata del cajón) o ingreso (se agrega cambio)."""
    try:
        turno = caja.registrar_movimiento(session, datos, yo)
    except ErrorNegocio as e:
        raise _http(e)
    tareas.add_task(gestor.avisar_personal, "caja_actualizada")
    return caja.estado(session, turno)


@router.post("/caja/cerrar", response_model=EstadoCaja, tags=["caja"])
def cerrar_caja(datos: CerrarCaja, session: SessionDep, yo: Recepcion, tareas: BackgroundTasks):
    """Cierre de turno: se carga el efectivo contado y queda la diferencia con lo esperado."""
    try:
        turno = caja.cerrar(session, datos.efectivo_contado, datos.notas, yo)
    except ErrorNegocio as e:
        raise _http(e)
    tareas.add_task(gestor.avisar_personal, "caja_actualizada")
    return caja.estado(session, turno)


@router.get("/caja/turnos", response_model=list[TurnoResumido], tags=["caja"])
def turnos_caja(session: SessionDep, _: Recepcion, limite: Annotated[int, Query(ge=1, le=200)] = 30):
    return caja.historial(session, limite)


@router.get("/caja/turnos/{turno_id}", response_model=EstadoCaja, tags=["caja"])
def turno_caja(turno_id: int, session: SessionDep, _: Recepcion):
    turno = session.get(TurnoCaja, turno_id)
    if turno is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "El turno no existe")
    return caja.estado(session, turno)


# --- Mermas ---
@router.get("/mermas/insumos", response_model=list[InsumoSimple], tags=["mermas"])
def insumos_para_merma(session: SessionDep, _: Personal):
    return session.exec(select(Insumo).where(col(Insumo.activo).is_(True)).order_by(Insumo.nombre)).all()


@router.post("/mermas", response_model=MermaLeer, status_code=status.HTTP_201_CREATED, tags=["mermas"])
def registrar_merma(datos: MermaCrear, session: SessionDep, yo: Personal, tareas: BackgroundTasks):
    try:
        merma = costos.registrar_merma(session, datos, yo)
    except ErrorNegocio as e:
        raise _http(e)
    tareas.add_task(gestor.avisar_admin, "stock_actualizado", {})
    return _merma_leer(session, merma)


@router.get("/mermas", response_model=list[MermaLeer], tags=["mermas"])
def listar_mermas(session: SessionDep, _: Admin, limite: Annotated[int, Query(ge=1, le=500)] = 100):
    mermas = session.exec(select(Merma).order_by(col(Merma.id).desc()).limit(limite)).all()
    return [_merma_leer(session, m) for m in mermas]


def _merma_leer(session, merma: Merma) -> MermaLeer:
    insumo = session.get(Insumo, merma.insumo_id)
    return MermaLeer.model_validate({**merma.model_dump(), "nombre_insumo": insumo.nombre, "unidad": insumo.unidad})


# --- Mesas ---
@router.get("/mesas", response_model=list[MesaLeer], tags=["mesas"])
def listar_mesas(session: SessionDep, _: Recepcion):
    return mesas.listar_mesas(session)


@router.post("/mesas", response_model=MesaLeer, status_code=status.HTTP_201_CREATED, tags=["mesas"])
def crear_mesa(datos: MesaCrear, session: SessionDep, _: Admin, tareas: BackgroundTasks):
    nombre = datos.nombre.strip()
    if session.exec(select(Mesa).where(Mesa.nombre == nombre)).first():
        raise HTTPException(status.HTTP_409_CONFLICT, "Ya existe una mesa con ese nombre")
    mesa = Mesa(nombre=nombre, capacidad=datos.capacidad, zona=datos.zona.strip() or "Salón")
    session.add(mesa)
    session.commit()
    tareas.add_task(gestor.avisar_personal, "mesas_actualizadas")
    return next(m for m in mesas.listar_mesas(session) if m.id == mesa.id)


@router.patch("/mesas/{mesa_id}", response_model=MesaLeer, tags=["mesas"])
def editar_mesa(mesa_id: int, datos: MesaEditar, session: SessionDep, _: Admin, tareas: BackgroundTasks):
    mesa = session.get(Mesa, mesa_id)
    if mesa is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "La mesa no existe")
    cambios = datos.model_dump(exclude_unset=True)
    if "nombre" in cambios:
        cambios["nombre"] = cambios["nombre"].strip()
        otra = session.exec(select(Mesa).where(Mesa.nombre == cambios["nombre"], Mesa.id != mesa_id)).first()
        if otra:
            raise HTTPException(status.HTTP_409_CONFLICT, "Ya existe una mesa con ese nombre")
    if cambios.get("activa") is False and mesas.cuenta_abierta(session, mesa_id):
        raise HTTPException(status.HTTP_409_CONFLICT, "La mesa tiene una cuenta abierta")
    mesa.sqlmodel_update(cambios)
    session.add(mesa)
    session.commit()
    tareas.add_task(gestor.avisar_personal, "mesas_actualizadas")
    return next(m for m in mesas.listar_mesas(session) if m.id == mesa.id)


@router.post("/mesas/{mesa_id}/abrir", response_model=CuentaLeer, status_code=status.HTTP_201_CREATED, tags=["mesas"])
def abrir_mesa(mesa_id: int, datos: AbrirCuenta, session: SessionDep, yo: Recepcion, tareas: BackgroundTasks):
    try:
        cuenta = mesas.abrir_cuenta(session, mesa_id, datos.comensales, yo)
    except ErrorNegocio as e:
        raise _http(e)
    tareas.add_task(gestor.avisar_personal, "mesas_actualizadas")
    return mesas.a_leer_cuenta(session, cuenta)


@router.get("/cuentas/{cuenta_id}", response_model=CuentaLeer, tags=["mesas"])
def ver_cuenta(cuenta_id: int, session: SessionDep, _: Recepcion):
    try:
        return mesas.a_leer_cuenta(session, mesas.obtener_cuenta(session, cuenta_id))
    except ErrorNegocio as e:
        raise _http(e)


@router.post("/cuentas/{cuenta_id}/pedir", response_model=CuentaLeer, tags=["mesas"])
def pedir_cuenta(cuenta_id: int, session: SessionDep, _: Recepcion, tareas: BackgroundTasks):
    """La mesa pidió la cuenta: queda marcada para cobrar."""
    try:
        cuenta = mesas.pedir_cuenta(session, cuenta_id)
    except ErrorNegocio as e:
        raise _http(e)
    tareas.add_task(gestor.avisar_personal, "mesas_actualizadas")
    return mesas.a_leer_cuenta(session, cuenta)


@router.post("/cuentas/{cuenta_id}/division", response_model=Division, tags=["mesas"])
def dividir_cuenta(cuenta_id: int, datos: DivisionPedida, session: SessionDep, _: Recepcion):
    """Calcula cuánto paga cada uno: en partes iguales o por los items que consumió. No registra pagos."""
    try:
        return mesas.dividir(session, cuenta_id, datos)
    except ErrorNegocio as e:
        raise _http(e)


@router.post("/cuentas/{cuenta_id}/pagos", response_model=CobroCuenta, tags=["mesas"])
def cobrar_cuenta(cuenta_id: int, datos: PagoCrear, session: SessionDep, yo: Recepcion, tareas: BackgroundTasks):
    """Registra un pago de la mesa (puede ser una parte) y lo reparte entre sus pedidos."""
    try:
        cuenta, tocados, vuelto = mesas.cobrar(session, cuenta_id, datos, yo)
    except ErrorNegocio as e:
        raise _http(e)
    for pedido in tocados:
        tareas.add_task(gestor.avisar_pedido, "pago_registrado", a_dict(pedido))
    tareas.add_task(gestor.avisar_personal, "mesas_actualizadas")
    tareas.add_task(gestor.avisar_personal, "caja_actualizada")
    return CobroCuenta(cuenta=mesas.a_leer_cuenta(session, cuenta), vuelto=vuelto)


@router.post("/cuentas/{cuenta_id}/cerrar", response_model=CuentaLeer, tags=["mesas"])
def cerrar_cuenta(cuenta_id: int, session: SessionDep, _: Recepcion, tareas: BackgroundTasks):
    """Libera la mesa. Solo si todo está entregado (o cancelado) y cobrado."""
    try:
        cuenta = mesas.cerrar(session, cuenta_id)
    except ErrorNegocio as e:
        raise _http(e)
    tareas.add_task(gestor.avisar_personal, "mesas_actualizadas")
    return mesas.a_leer_cuenta(session, cuenta)
