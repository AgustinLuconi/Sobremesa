from collections import defaultdict
from datetime import date, datetime, time, timedelta, timezone
from decimal import Decimal
from zoneinfo import ZoneInfo

from sqlalchemy import func
from sqlmodel import Session, col, select

from app.config import settings
from app.models import (
    CategoriaGasto,
    Compra,
    EstadoCompra,
    EstadoPedido,
    Gasto,
    Insumo,
    ItemCompra,
    ItemPedido,
    MovimientoStock,
    Pago,
    Pedido,
    Proveedor,
    Usuario,
    ahora,
)
from app.schemas_admin import CompraCrear, Monto, ProductoVendido, Resumen
from app.services.estados import ESTADOS_FINALES
from app.services.pedidos import ErrorNegocio

CERO = Decimal("0.00")


def zona() -> ZoneInfo:
    return ZoneInfo(settings.zona_horaria)


def rango_utc(desde: date, hasta: date) -> tuple[datetime, datetime]:
    """Convierte días locales (de Mendoza) a un rango en UTC: [desde 00:00, hasta+1 00:00)."""
    z = zona()
    inicio = datetime.combine(desde, time.min, tzinfo=z).astimezone(timezone.utc)
    fin = datetime.combine(hasta + timedelta(days=1), time.min, tzinfo=z).astimezone(timezone.utc)
    return inicio, fin


def fecha_local_a_utc(dia: date) -> datetime:
    """Un gasto cargado con fecha (sin hora) se guarda al mediodía local de ese día."""
    return datetime.combine(dia, time(12, 0), tzinfo=zona()).astimezone(timezone.utc)


def hoy_local() -> date:
    return datetime.now(zona()).date()


# --- Stock ---
def mover_stock(session: Session, insumo: Insumo, cantidad: Decimal, motivo: str,
                usuario: Usuario, compra_id: int | None = None) -> None:
    nuevo = insumo.stock_actual + cantidad
    if nuevo < 0:
        raise ErrorNegocio(f"No hay suficiente {insumo.nombre}: quedan {insumo.stock_actual}", 409)
    insumo.stock_actual = nuevo
    session.add(insumo)
    session.add(MovimientoStock(insumo_id=insumo.id, cantidad=cantidad, motivo=motivo,
                                compra_id=compra_id, usuario_id=usuario.id))


def deuda_por_proveedor(session: Session) -> dict[int, Decimal]:
    filas = session.exec(
        select(Compra.proveedor_id, func.sum(Compra.total))
        .where(Compra.estado == EstadoCompra.RECIBIDA, col(Compra.pagada).is_(False))
        .group_by(Compra.proveedor_id)
    ).all()
    return {proveedor_id: _a_decimal(total) for proveedor_id, total in filas}


# --- Compras ---
def crear_compra(session: Session, datos: CompraCrear, usuario: Usuario) -> Compra:
    proveedor = session.get(Proveedor, datos.proveedor_id)
    if proveedor is None:
        raise ErrorNegocio("El proveedor no existe", 422)
    if not proveedor.activo:
        raise ErrorNegocio("El proveedor está dado de baja")

    ids = {i.insumo_id for i in datos.items}
    insumos = {i.id: i for i in session.exec(select(Insumo).where(col(Insumo.id).in_(ids))).all()}
    if ids - insumos.keys():
        raise ErrorNegocio(f"No existen los insumos {sorted(ids - insumos.keys())}", 422)

    items = [
        ItemCompra(insumo_id=i.insumo_id, nombre_insumo=insumos[i.insumo_id].nombre,
                   cantidad=i.cantidad, costo_unitario=i.costo_unitario)
        for i in datos.items
    ]
    total = sum((i.cantidad * i.costo_unitario for i in items), CERO).quantize(Decimal("0.01"))
    compra = Compra(proveedor_id=proveedor.id, numero_factura=datos.numero_factura, notas=datos.notas,
                    total=total, creado_por_id=usuario.id, items=items)
    session.add(compra)
    session.flush()
    if datos.recibida:
        _recibir(session, compra, insumos, usuario)
    session.commit()
    session.refresh(compra)
    return compra


def _recibir(session: Session, compra: Compra, insumos: dict[int, Insumo], usuario: Usuario) -> None:
    for item in compra.items:
        insumo = insumos[item.insumo_id]
        mover_stock(session, insumo, item.cantidad, f"Compra #{compra.id}", usuario, compra.id)
        insumo.costo_unitario = item.costo_unitario  # queda el último costo
    compra.estado = EstadoCompra.RECIBIDA
    compra.recibida_en = ahora()
    session.add(compra)


def obtener_compra(session: Session, compra_id: int) -> Compra:
    compra = session.exec(select(Compra).where(Compra.id == compra_id).with_for_update()).first()
    if compra is None:
        raise ErrorNegocio("La compra no existe", 404)
    return compra


def recibir_compra(session: Session, compra_id: int, usuario: Usuario) -> Compra:
    compra = obtener_compra(session, compra_id)
    if compra.estado != EstadoCompra.PEDIDA:
        raise ErrorNegocio(f"La compra ya está {compra.estado.value.lower()}")
    ids = [i.insumo_id for i in compra.items]
    insumos = {i.id: i for i in session.exec(select(Insumo).where(col(Insumo.id).in_(ids))).all()}
    _recibir(session, compra, insumos, usuario)
    session.commit()
    session.refresh(compra)
    return compra


def anular_compra(session: Session, compra_id: int) -> Compra:
    compra = obtener_compra(session, compra_id)
    if compra.estado != EstadoCompra.PEDIDA:
        raise ErrorNegocio("Solo se puede anular una compra que todavía no llegó")
    if compra.pagada:
        raise ErrorNegocio("La compra ya está pagada; registrá la devolución con el proveedor")
    compra.estado = EstadoCompra.ANULADA
    session.add(compra)
    session.commit()
    session.refresh(compra)
    return compra


def pagar_compra(session: Session, compra_id: int) -> Compra:
    compra = obtener_compra(session, compra_id)
    if compra.estado == EstadoCompra.ANULADA:
        raise ErrorNegocio("La compra está anulada")
    if compra.pagada:
        raise ErrorNegocio("La compra ya está pagada")
    compra.pagada = True
    compra.fecha_pago = ahora()
    session.add(compra)
    session.commit()
    session.refresh(compra)
    return compra


# --- Resumen ---
def _a_decimal(valor) -> Decimal:
    return Decimal(valor or 0).quantize(Decimal("0.01"))


def resumen(session: Session, desde: date, hasta: date) -> Resumen:
    if hasta < desde:
        raise ErrorNegocio("La fecha final es anterior a la inicial", 422)
    inicio, fin = rango_utc(desde, hasta)

    # Ingresos: lo cobrado en el período, menos lo devuelto
    pagos = session.exec(select(Pago).where(Pago.creado_en >= inicio, Pago.creado_en < fin)).all()
    por_metodo: dict[str, Decimal] = defaultdict(lambda: CERO)
    for pago in pagos:
        por_metodo[pago.metodo.value] += -pago.monto if pago.es_reembolso else pago.monto
    ingresos = sum(por_metodo.values(), CERO)

    pedidos = session.exec(select(Pedido).where(Pedido.creado_en >= inicio, Pedido.creado_en < fin)).all()
    entregados = [p for p in pedidos if p.estado == EstadoPedido.ENTREGADO]
    cancelados = sum(1 for p in pedidos if p.estado == EstadoPedido.CANCELADO)
    en_curso = sum(1 for p in pedidos if p.estado not in ESTADOS_FINALES)
    ticket = _a_decimal(sum((p.total for p in entregados), CERO) / len(entregados)) if entregados else CERO

    vendidos = session.exec(
        select(ItemPedido.nombre_producto, func.sum(ItemPedido.cantidad),
               func.sum(ItemPedido.cantidad * ItemPedido.precio_unitario))
        .join(Pedido, Pedido.id == ItemPedido.pedido_id)
        .where(Pedido.estado == EstadoPedido.ENTREGADO, Pedido.creado_en >= inicio, Pedido.creado_en < fin)
        .group_by(ItemPedido.nombre_producto)
        .order_by(func.sum(ItemPedido.cantidad).desc())
        .limit(5)
    ).all()

    gastos = session.exec(select(Gasto).where(Gasto.fecha >= inicio, Gasto.fecha < fin)).all()
    por_categoria: dict[CategoriaGasto, Decimal] = defaultdict(lambda: CERO)
    for gasto in gastos:
        por_categoria[gasto.categoria] += gasto.monto
    total_gastos = sum(por_categoria.values(), CERO)

    total_compras = _a_decimal(session.exec(
        select(func.sum(Compra.total)).where(Compra.estado == EstadoCompra.RECIBIDA,
                                             Compra.recibida_en >= inicio, Compra.recibida_en < fin)
    ).one())

    bajo_stock = session.exec(
        select(func.count()).select_from(Insumo)
        .where(col(Insumo.activo).is_(True), Insumo.stock_actual <= Insumo.stock_minimo)
    ).one()

    return Resumen(
        desde=desde,
        hasta=hasta,
        ingresos=_a_decimal(ingresos),
        ingresos_por_metodo=[Monto(nombre=m, monto=_a_decimal(v)) for m, v in sorted(por_metodo.items())],
        pedidos_entregados=len(entregados),
        pedidos_cancelados=cancelados,
        pedidos_en_curso=en_curso,
        ticket_promedio=ticket,
        mas_vendidos=[ProductoVendido(nombre=n, cantidad=int(c), total=_a_decimal(t)) for n, c, t in vendidos],
        gastos=_a_decimal(total_gastos),
        gastos_por_categoria=[Monto(nombre=c.value, monto=_a_decimal(v))
                              for c, v in sorted(por_categoria.items(), key=lambda x: -x[1])],
        compras=total_compras,
        resultado=_a_decimal(ingresos - total_gastos - total_compras),
        deuda_proveedores=_a_decimal(sum(deuda_por_proveedor(session).values(), CERO)),
        insumos_bajo_stock=int(bajo_stock),
    )
