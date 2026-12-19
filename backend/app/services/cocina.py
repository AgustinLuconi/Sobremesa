"""Tiempos de cocina: cuánto tarda cada pedido desde que entra a cocina hasta que sale."""

from collections import defaultdict
from datetime import date, datetime, timezone
from statistics import median

from sqlmodel import Session, col, select

from app.config import settings
from app.models import CambioEstado, EstadoPedido, Pedido
from app.schemas_operacion import PedidoLento, ReporteCocina, TiempoPorHora, TiempoPorProducto, Umbrales
from app.services.admin import rango_utc, zona
from app.services.pedidos import ErrorNegocio


def utc(momento: datetime) -> datetime:
    """SQLite devuelve las fechas sin zona; siempre son UTC."""
    return momento if momento.tzinfo else momento.replace(tzinfo=timezone.utc)


def umbrales() -> Umbrales:
    return Umbrales(amarillo_min=settings.cocina_amarillo_min, rojo_min=settings.cocina_rojo_min)


def momento(pedido: Pedido, estado: EstadoPedido) -> datetime | None:
    """Cuándo el pedido pasó a ese estado por primera vez, según su historial."""
    for cambio in pedido.historial:
        if cambio.hacia == estado:
            return utc(cambio.creado_en)
    return None


def _minutos(desde: datetime | None, hasta: datetime | None) -> float | None:
    if desde is None or hasta is None:
        return None
    return max((hasta - desde).total_seconds() / 60, 0.0)


def _promedio(valores: list[float]) -> float | None:
    return round(sum(valores) / len(valores), 1) if valores else None


def _percentil(valores: list[float], p: float) -> float | None:
    if not valores:
        return None
    ordenados = sorted(valores)
    indice = min(int(round(p * (len(ordenados) - 1))), len(ordenados) - 1)
    return round(ordenados[indice], 1)


def reporte(session: Session, desde: date, hasta: date) -> ReporteCocina:
    """Pedidos que cocina terminó (pasaron a LISTO) entre esas fechas."""
    if hasta < desde:
        raise ErrorNegocio("La fecha final es anterior a la inicial", 422)
    inicio, fin = rango_utc(desde, hasta)
    ids = session.exec(
        select(CambioEstado.pedido_id).where(
            CambioEstado.hacia == EstadoPedido.LISTO, CambioEstado.creado_en >= inicio, CambioEstado.creado_en < fin
        )
    ).all()
    pedidos = session.exec(select(Pedido).where(col(Pedido.id).in_(set(ids)))).all() if ids else []

    u = umbrales()
    esperas, preparaciones, totales, retiros = [], [], [], []
    por_hora: dict[int, list[float]] = defaultdict(list)
    por_producto: dict[str, list[float]] = defaultdict(list)
    lentos: list[PedidoLento] = []

    for pedido in pedidos:
        entro = momento(pedido, EstadoPedido.CONFIRMADO) or utc(pedido.creado_en)
        empezo = momento(pedido, EstadoPedido.EN_PREPARACION)
        listo = momento(pedido, EstadoPedido.LISTO)
        total = _minutos(entro, listo)
        if total is None:
            continue
        totales.append(total)
        if (espera := _minutos(entro, empezo)) is not None:
            esperas.append(espera)
        if (preparacion := _minutos(empezo, listo)) is not None:
            preparaciones.append(preparacion)
        if (retiro := _minutos(listo, momento(pedido, EstadoPedido.ENTREGADO))) is not None:
            retiros.append(retiro)
        por_hora[entro.astimezone(zona()).hour].append(total)
        for nombre in {i.nombre_producto for i in pedido.items}:
            por_producto[nombre].append(total)
        detalle = ", ".join(f"{i.cantidad}× {i.nombre_producto}" for i in pedido.items)
        lentos.append(PedidoLento(pedido_id=pedido.id, total_min=round(total, 1), detalle=detalle))

    return ReporteCocina(
        pedidos=len(totales),
        umbrales=u,
        promedio_espera_min=_promedio(esperas),
        promedio_preparacion_min=_promedio(preparaciones),
        promedio_total_min=_promedio(totales),
        mediana_total_min=round(median(totales), 1) if totales else None,
        p90_total_min=_percentil(totales, 0.9),
        maximo_total_min=round(max(totales), 1) if totales else None,
        en_amarillo=sum(1 for t in totales if u.amarillo_min <= t < u.rojo_min),
        en_rojo=sum(1 for t in totales if t >= u.rojo_min),
        promedio_retiro_min=_promedio(retiros),
        por_hora=[TiempoPorHora(hora=h, pedidos=len(v), promedio_min=_promedio(v)) for h, v in sorted(por_hora.items())],
        por_producto=sorted(
            (TiempoPorProducto(nombre=n, pedidos=len(v), promedio_min=_promedio(v)) for n, v in por_producto.items()),
            key=lambda x: -x.promedio_min,
        )[:10],
        mas_lentos=sorted(lentos, key=lambda x: -x.total_min)[:5],
    )
