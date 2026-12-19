from typing import Annotated

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, status
from sqlmodel import col, select

from app.models import EstadoPedido, Pedido, Rol, Usuario
from app.schemas import CambiarEstado, PagoCrear, PagoResultado, PedidoCrear, PedidoLeer
from app.security import SessionDep, UsuarioActual, requiere_rol
from app.services import pedidos as servicio
from app.services.estados import ESTADOS_COCINA, ESTADOS_FINALES, SinPermiso, TransicionInvalida
from app.services.tiempo_real import gestor

router = APIRouter(prefix="/pedidos", tags=["pedidos"])
Recepcion = Annotated[Usuario, Depends(requiere_rol(Rol.RECEPCION, Rol.ADMIN))]
ClienteORecepcion = Annotated[Usuario, Depends(requiere_rol(Rol.CLIENTE, Rol.RECEPCION))]


def _error(e: Exception) -> HTTPException:
    if isinstance(e, servicio.ErrorNegocio):
        return HTTPException(e.codigo, e.mensaje)
    if isinstance(e, SinPermiso):
        return HTTPException(status.HTTP_403_FORBIDDEN, str(e))
    return HTTPException(status.HTTP_409_CONFLICT, str(e))


@router.post("", response_model=PedidoLeer, status_code=status.HTTP_201_CREATED)
def crear(datos: PedidoCrear, session: SessionDep, usuario: ClienteORecepcion, tareas: BackgroundTasks):
    try:
        pedido = servicio.crear_pedido(session, datos, usuario)
    except servicio.ErrorNegocio as e:
        raise _error(e)
    tareas.add_task(gestor.avisar_pedido, "pedido_creado", servicio.a_dict(pedido))
    return servicio.a_leer(pedido)


@router.get("", response_model=list[PedidoLeer])
def listar(
    session: SessionDep,
    usuario: UsuarioActual,
    estado: Annotated[list[EstadoPedido] | None, Query()] = None,
    activos: bool = False,
    limite: Annotated[int, Query(ge=1, le=200)] = 100,
):
    """Cada rol ve lo suyo: el cliente sus pedidos, cocina los de su pantalla y recepción todos."""
    consulta = select(Pedido)
    if usuario.rol == Rol.CLIENTE:
        consulta = consulta.where(Pedido.cliente_id == usuario.id)
    elif usuario.rol == Rol.COCINA:
        consulta = consulta.where(col(Pedido.estado).in_(ESTADOS_COCINA))
    if estado:
        consulta = consulta.where(col(Pedido.estado).in_(estado))
    if activos:
        consulta = consulta.where(col(Pedido.estado).not_in(ESTADOS_FINALES))
    consulta = consulta.order_by(col(Pedido.creado_en).desc(), col(Pedido.id).desc()).limit(limite)
    return [servicio.a_leer(p) for p in session.exec(consulta).all()]


@router.get("/{pedido_id}", response_model=PedidoLeer)
def detalle(pedido_id: int, session: SessionDep, usuario: UsuarioActual):
    pedido = session.get(Pedido, pedido_id)
    visible = pedido is not None and (
        usuario.rol in (Rol.RECEPCION, Rol.ADMIN)
        or (usuario.rol == Rol.CLIENTE and pedido.cliente_id == usuario.id)
        or (usuario.rol == Rol.COCINA and pedido.estado in ESTADOS_COCINA)
    )
    if not visible:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "El pedido no existe")
    return servicio.a_leer(pedido)


@router.post("/{pedido_id}/estado", response_model=PedidoLeer)
def cambiar_estado(pedido_id: int, datos: CambiarEstado, session: SessionDep, usuario: UsuarioActual,
                   tareas: BackgroundTasks):
    try:
        pedido, anterior = servicio.cambiar_estado(session, pedido_id, datos.estado, usuario, datos.motivo)
    except (servicio.ErrorNegocio, TransicionInvalida, SinPermiso) as e:
        raise _error(e)
    tareas.add_task(gestor.avisar_pedido, "estado_cambiado", servicio.a_dict(pedido), anterior.value)
    if pedido.estado == EstadoPedido.EN_PREPARACION:
        tareas.add_task(gestor.avisar_admin, "stock_actualizado", {})
    return servicio.a_leer(pedido)


@router.post("/{pedido_id}/pagos", response_model=PagoResultado)
def cobrar(pedido_id: int, datos: PagoCrear, session: SessionDep, usuario: Recepcion, tareas: BackgroundTasks):
    try:
        pedido, vuelto = servicio.registrar_pago(session, pedido_id, datos, usuario)
    except servicio.ErrorNegocio as e:
        raise _error(e)
    tareas.add_task(gestor.avisar_pedido, "pago_registrado", servicio.a_dict(pedido))
    return PagoResultado(pedido=servicio.a_leer(pedido), vuelto=vuelto)
