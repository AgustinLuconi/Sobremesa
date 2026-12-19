"""Panel de administración: usuarios, proveedores, insumos y stock, recetas, compras, gastos y resumen."""

from datetime import date
from typing import Annotated

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, status
from sqlmodel import col, delete, select

from app.models import (
    CategoriaGasto,
    Compra,
    EstadoCompra,
    Gasto,
    Insumo,
    MovimientoStock,
    Producto,
    Proveedor,
    RecetaItem,
    Rol,
    Usuario,
)
from app.schemas_admin import (
    AjusteStock,
    CompraCrear,
    CompraLeer,
    GastoCrear,
    GastoLeer,
    InsumoCrear,
    InsumoEditar,
    InsumoLeer,
    MovimientoLeer,
    ProveedorCrear,
    ProveedorEditar,
    ProveedorLeer,
    RecetaItemDatos,
    RecetaItemLeer,
    Resumen,
    UsuarioAdminCrear,
    UsuarioAdminEditar,
    UsuarioAdminLeer,
)
from app.security import SessionDep, hashear_password, requiere_rol
from app.services import admin as servicio
from app.services.pedidos import ErrorNegocio
from app.services.tiempo_real import gestor

Admin = Annotated[Usuario, Depends(requiere_rol(Rol.ADMIN))]
router = APIRouter(prefix="/admin", tags=["admin"], dependencies=[Depends(requiere_rol(Rol.ADMIN))])


def _http(e: ErrorNegocio) -> HTTPException:
    return HTTPException(e.codigo, e.mensaje)


def _buscar(session, modelo, id_: int, nombre: str):
    obj = session.get(modelo, id_)
    if obj is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, f"{nombre} no existe")
    return obj


def _avisar(tareas: BackgroundTasks, evento: str, **datos) -> None:
    tareas.add_task(gestor.avisar_admin, evento, datos)


# --- Usuarios ---
@router.get("/usuarios", response_model=list[UsuarioAdminLeer])
def listar_usuarios(session: SessionDep, rol: Rol | None = None):
    consulta = select(Usuario).order_by(Usuario.rol, Usuario.nombre)
    if rol:
        consulta = consulta.where(Usuario.rol == rol)
    return session.exec(consulta).all()


@router.post("/usuarios", response_model=UsuarioAdminLeer, status_code=status.HTTP_201_CREATED)
def crear_usuario(datos: UsuarioAdminCrear, session: SessionDep, tareas: BackgroundTasks):
    email = datos.email.lower()
    if session.exec(select(Usuario).where(Usuario.email == email)).first():
        raise HTTPException(status.HTTP_409_CONFLICT, "Ya existe un usuario con ese email")
    usuario = Usuario(nombre=datos.nombre.strip(), email=email, rol=datos.rol,
                      password_hash=hashear_password(datos.password))
    session.add(usuario)
    session.commit()
    session.refresh(usuario)
    _avisar(tareas, "usuarios_actualizados")
    return usuario


@router.patch("/usuarios/{usuario_id}", response_model=UsuarioAdminLeer)
def editar_usuario(usuario_id: int, datos: UsuarioAdminEditar, session: SessionDep, yo: Admin,
                   tareas: BackgroundTasks):
    usuario = _buscar(session, Usuario, usuario_id, "El usuario")
    if usuario.id == yo.id and (datos.activo is False or (datos.rol and datos.rol != Rol.ADMIN)):
        raise HTTPException(status.HTTP_409_CONFLICT, "No podés sacarte el rol de admin ni desactivarte a vos mismo")
    cambios = datos.model_dump(exclude_unset=True, exclude={"password"})
    usuario.sqlmodel_update(cambios)
    if datos.password:
        usuario.password_hash = hashear_password(datos.password)
    session.add(usuario)
    session.commit()
    session.refresh(usuario)
    if not usuario.activo or datos.rol is not None or datos.password:
        # Si se desactiva, cambia de rol o de clave, se corta su conexión en vivo para que vuelva a entrar
        tareas.add_task(gestor.cerrar_de_usuario, usuario.id)
    _avisar(tareas, "usuarios_actualizados")
    return usuario


# --- Proveedores ---
@router.get("/proveedores", response_model=list[ProveedorLeer])
def listar_proveedores(session: SessionDep, solo_activos: bool = False):
    consulta = select(Proveedor).order_by(Proveedor.nombre)
    if solo_activos:
        consulta = consulta.where(col(Proveedor.activo).is_(True))
    deudas = servicio.deuda_por_proveedor(session)
    return [ProveedorLeer.model_validate({**p.model_dump(), "deuda": deudas.get(p.id, servicio.CERO)})
            for p in session.exec(consulta).all()]


@router.post("/proveedores", response_model=ProveedorLeer, status_code=status.HTTP_201_CREATED)
def crear_proveedor(datos: ProveedorCrear, session: SessionDep, tareas: BackgroundTasks):
    if session.exec(select(Proveedor).where(Proveedor.nombre == datos.nombre)).first():
        raise HTTPException(status.HTTP_409_CONFLICT, "Ya existe un proveedor con ese nombre")
    proveedor = Proveedor.model_validate(datos)
    session.add(proveedor)
    session.commit()
    session.refresh(proveedor)
    _avisar(tareas, "proveedores_actualizados")
    return proveedor


@router.patch("/proveedores/{proveedor_id}", response_model=ProveedorLeer)
def editar_proveedor(proveedor_id: int, datos: ProveedorEditar, session: SessionDep, tareas: BackgroundTasks):
    proveedor = _buscar(session, Proveedor, proveedor_id, "El proveedor")
    proveedor.sqlmodel_update(datos.model_dump(exclude_unset=True))
    session.add(proveedor)
    session.commit()
    session.refresh(proveedor)
    _avisar(tareas, "proveedores_actualizados")
    deuda = servicio.deuda_por_proveedor(session).get(proveedor.id, servicio.CERO)
    return ProveedorLeer.model_validate({**proveedor.model_dump(), "deuda": deuda})


# --- Insumos y stock ---
def _insumo_leer(insumo: Insumo) -> InsumoLeer:
    return InsumoLeer.model_validate(
        {**insumo.model_dump(), "bajo_stock": insumo.activo and insumo.stock_actual <= insumo.stock_minimo}
    )


@router.get("/insumos", response_model=list[InsumoLeer])
def listar_insumos(session: SessionDep, solo_bajo_stock: bool = False):
    insumos = [_insumo_leer(i) for i in session.exec(select(Insumo).order_by(Insumo.nombre)).all()]
    return [i for i in insumos if i.bajo_stock] if solo_bajo_stock else insumos


@router.post("/insumos", response_model=InsumoLeer, status_code=status.HTTP_201_CREATED)
def crear_insumo(datos: InsumoCrear, session: SessionDep, tareas: BackgroundTasks):
    if session.exec(select(Insumo).where(Insumo.nombre == datos.nombre)).first():
        raise HTTPException(status.HTTP_409_CONFLICT, "Ya existe un insumo con ese nombre")
    if datos.proveedor_id is not None:
        _buscar(session, Proveedor, datos.proveedor_id, "El proveedor")
    insumo = Insumo.model_validate(datos)
    session.add(insumo)
    session.commit()
    session.refresh(insumo)
    _avisar(tareas, "stock_actualizado")
    return _insumo_leer(insumo)


@router.patch("/insumos/{insumo_id}", response_model=InsumoLeer)
def editar_insumo(insumo_id: int, datos: InsumoEditar, session: SessionDep, tareas: BackgroundTasks):
    insumo = _buscar(session, Insumo, insumo_id, "El insumo")
    cambios = datos.model_dump(exclude_unset=True)
    if cambios.get("proveedor_id") is not None:
        _buscar(session, Proveedor, cambios["proveedor_id"], "El proveedor")
    insumo.sqlmodel_update(cambios)
    session.add(insumo)
    session.commit()
    session.refresh(insumo)
    _avisar(tareas, "stock_actualizado")
    return _insumo_leer(insumo)


@router.post("/insumos/{insumo_id}/ajuste", response_model=InsumoLeer)
def ajustar_stock(insumo_id: int, datos: AjusteStock, session: SessionDep, yo: Admin, tareas: BackgroundTasks):
    """Ajuste manual: conteo de inventario, merma, rotura, etc."""
    insumo = _buscar(session, Insumo, insumo_id, "El insumo")
    if datos.cantidad == 0:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "La cantidad no puede ser cero")
    try:
        servicio.mover_stock(session, insumo, datos.cantidad, datos.motivo, yo)
    except ErrorNegocio as e:
        raise _http(e)
    session.commit()
    session.refresh(insumo)
    _avisar(tareas, "stock_actualizado")
    return _insumo_leer(insumo)


@router.get("/insumos/{insumo_id}/movimientos", response_model=list[MovimientoLeer])
def movimientos(insumo_id: int, session: SessionDep, limite: Annotated[int, Query(ge=1, le=500)] = 100):
    _buscar(session, Insumo, insumo_id, "El insumo")
    return session.exec(
        select(MovimientoStock).where(MovimientoStock.insumo_id == insumo_id)
        .order_by(col(MovimientoStock.id).desc()).limit(limite)
    ).all()


# --- Recetas ---
def _receta(session, producto_id: int) -> list[RecetaItemLeer]:
    filas = session.exec(
        select(RecetaItem, Insumo).join(Insumo, Insumo.id == RecetaItem.insumo_id)
        .where(RecetaItem.producto_id == producto_id).order_by(Insumo.nombre)
    ).all()
    return [RecetaItemLeer(insumo_id=r.insumo_id, cantidad=r.cantidad, nombre_insumo=i.nombre, unidad=i.unidad)
            for r, i in filas]


@router.get("/productos/{producto_id}/receta", response_model=list[RecetaItemLeer])
def ver_receta(producto_id: int, session: SessionDep):
    _buscar(session, Producto, producto_id, "El producto")
    return _receta(session, producto_id)


@router.put("/productos/{producto_id}/receta", response_model=list[RecetaItemLeer])
def guardar_receta(producto_id: int, items: list[RecetaItemDatos], session: SessionDep):
    """Reemplaza la receta completa del producto. Una lista vacía la borra."""
    _buscar(session, Producto, producto_id, "El producto")
    ids = [i.insumo_id for i in items]
    if len(ids) != len(set(ids)):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Hay insumos repetidos en la receta")
    existentes = set(session.exec(select(Insumo.id).where(col(Insumo.id).in_(ids))).all())
    if set(ids) - existentes:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Algún insumo no existe")
    session.exec(delete(RecetaItem).where(RecetaItem.producto_id == producto_id))
    session.add_all(RecetaItem(producto_id=producto_id, insumo_id=i.insumo_id, cantidad=i.cantidad) for i in items)
    session.commit()
    return _receta(session, producto_id)


# --- Compras a proveedores ---
@router.get("/compras", response_model=list[CompraLeer])
def listar_compras(
    session: SessionDep,
    estado: EstadoCompra | None = None,
    proveedor_id: int | None = None,
    pagada: bool | None = None,
    limite: Annotated[int, Query(ge=1, le=500)] = 100,
):
    consulta = select(Compra)
    if estado:
        consulta = consulta.where(Compra.estado == estado)
    if proveedor_id:
        consulta = consulta.where(Compra.proveedor_id == proveedor_id)
    if pagada is not None:
        consulta = consulta.where(Compra.pagada == pagada)
    return session.exec(consulta.order_by(col(Compra.id).desc()).limit(limite)).all()


@router.post("/compras", response_model=CompraLeer, status_code=status.HTTP_201_CREATED)
def crear_compra(datos: CompraCrear, session: SessionDep, yo: Admin, tareas: BackgroundTasks):
    try:
        compra = servicio.crear_compra(session, datos, yo)
    except ErrorNegocio as e:
        raise _http(e)
    _avisar(tareas, "compras_actualizadas", compra_id=compra.id)
    if compra.estado == EstadoCompra.RECIBIDA:
        _avisar(tareas, "stock_actualizado")
    return compra


@router.post("/compras/{compra_id}/recibir", response_model=CompraLeer)
def recibir_compra(compra_id: int, session: SessionDep, yo: Admin, tareas: BackgroundTasks):
    try:
        compra = servicio.recibir_compra(session, compra_id, yo)
    except ErrorNegocio as e:
        raise _http(e)
    _avisar(tareas, "compras_actualizadas", compra_id=compra.id)
    _avisar(tareas, "stock_actualizado")
    return compra


@router.post("/compras/{compra_id}/anular", response_model=CompraLeer)
def anular_compra(compra_id: int, session: SessionDep, tareas: BackgroundTasks):
    try:
        compra = servicio.anular_compra(session, compra_id)
    except ErrorNegocio as e:
        raise _http(e)
    _avisar(tareas, "compras_actualizadas", compra_id=compra.id)
    return compra


@router.post("/compras/{compra_id}/pagar", response_model=CompraLeer)
def pagar_compra(compra_id: int, session: SessionDep, tareas: BackgroundTasks):
    """Marca la compra como pagada al proveedor (el pago se hace por fuera del sistema)."""
    try:
        compra = servicio.pagar_compra(session, compra_id)
    except ErrorNegocio as e:
        raise _http(e)
    _avisar(tareas, "compras_actualizadas", compra_id=compra.id)
    return compra


# --- Gastos ---
@router.get("/gastos", response_model=list[GastoLeer])
def listar_gastos(session: SessionDep, desde: date | None = None, hasta: date | None = None,
                  categoria: CategoriaGasto | None = None):
    consulta = select(Gasto)
    if desde or hasta:
        inicio, fin = servicio.rango_utc(desde or date(2000, 1, 1), hasta or servicio.hoy_local())
        consulta = consulta.where(Gasto.fecha >= inicio, Gasto.fecha < fin)
    if categoria:
        consulta = consulta.where(Gasto.categoria == categoria)
    return session.exec(consulta.order_by(col(Gasto.fecha).desc(), col(Gasto.id).desc())).all()


@router.post("/gastos", response_model=GastoLeer, status_code=status.HTTP_201_CREATED)
def crear_gasto(datos: GastoCrear, session: SessionDep, yo: Admin, tareas: BackgroundTasks):
    if datos.proveedor_id is not None:
        _buscar(session, Proveedor, datos.proveedor_id, "El proveedor")
    gasto = Gasto(categoria=datos.categoria, descripcion=datos.descripcion, monto=datos.monto,
                  proveedor_id=datos.proveedor_id, registrado_por_id=yo.id,
                  fecha=servicio.fecha_local_a_utc(datos.fecha or servicio.hoy_local()))
    session.add(gasto)
    session.commit()
    session.refresh(gasto)
    _avisar(tareas, "gastos_actualizados")
    return gasto


@router.delete("/gastos/{gasto_id}", status_code=status.HTTP_204_NO_CONTENT)
def borrar_gasto(gasto_id: int, session: SessionDep, tareas: BackgroundTasks):
    session.delete(_buscar(session, Gasto, gasto_id, "El gasto"))
    session.commit()
    _avisar(tareas, "gastos_actualizados")


# --- Resumen ---
@router.get("/resumen", response_model=Resumen)
def ver_resumen(session: SessionDep, desde: date | None = None, hasta: date | None = None):
    hoy = servicio.hoy_local()
    try:
        return servicio.resumen(session, desde or hoy, hasta or hoy)
    except ErrorNegocio as e:
        raise _http(e)
