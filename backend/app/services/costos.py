"""Mermas, costo real contra teórico e ingeniería de menú."""

from collections import defaultdict
from datetime import date
from decimal import Decimal

from sqlalchemy import func
from sqlmodel import Session, col, select

from app.models import (
    EstadoPedido,
    Insumo,
    ItemPedido,
    Merma,
    MovimientoStock,
    Pedido,
    Producto,
    RecetaItem,
    Usuario,
)
from app.schemas_admin import Monto
from app.schemas_operacion import FoodCost, FoodCostInsumo, IngenieriaMenu, MermaCrear, PlatoMenu
from app.services.admin import mover_stock, rango_utc
from app.services.pedidos import ErrorNegocio

CERO = Decimal("0.00")
NOMBRE_MOTIVO = {
    "VENCIMIENTO": "vencimiento",
    "ROTURA": "rotura",
    "PREPARACION": "error de preparación",
    "DEVOLUCION": "devolución",
    "OTRO": "otro motivo",
}


def plata(valor) -> Decimal:
    return Decimal(str(valor or 0)).quantize(Decimal("0.01"))


def cant(valor) -> Decimal:
    return Decimal(str(valor or 0)).quantize(Decimal("0.001"))


def _validar_rango(desde: date, hasta: date):
    if hasta < desde:
        raise ErrorNegocio("La fecha final es anterior a la inicial", 422)
    return rango_utc(desde, hasta)


# --- Mermas ---
def registrar_merma(session: Session, datos: MermaCrear, usuario: Usuario) -> Merma:
    insumo = session.exec(select(Insumo).where(Insumo.id == datos.insumo_id).with_for_update()).first()
    if insumo is None:
        raise ErrorNegocio("El insumo no existe", 404)
    motivo = f"Merma por {NOMBRE_MOTIVO[datos.motivo.value]}"
    if datos.detalle.strip():
        motivo = f"{motivo}: {datos.detalle.strip()}"[:200]
    mover_stock(session, insumo, -datos.cantidad, motivo, usuario)
    merma = Merma(insumo_id=insumo.id, cantidad=datos.cantidad, motivo=datos.motivo, detalle=datos.detalle.strip(),
                  costo=plata(datos.cantidad * insumo.costo_unitario), usuario_id=usuario.id)
    session.add(merma)
    session.commit()
    session.refresh(merma)
    return merma


# --- Costos ---
def costo_por_producto(session: Session) -> dict[int, Decimal]:
    """Costo de cada producto que tiene receta, con el último costo de compra de cada insumo."""
    costos: dict[int, Decimal] = defaultdict(lambda: CERO)
    for receta, insumo in session.exec(select(RecetaItem, Insumo).join(Insumo, Insumo.id == RecetaItem.insumo_id)).all():
        costos[receta.producto_id] += receta.cantidad * insumo.costo_unitario
    return {k: plata(v) for k, v in costos.items()}


def _vendidos(session: Session, inicio, fin) -> list[tuple[int, int, Decimal]]:
    """(producto_id, unidades, facturado) de los pedidos entregados en el período."""
    filas = session.exec(
        select(ItemPedido.producto_id, func.sum(ItemPedido.cantidad),
               func.sum(ItemPedido.cantidad * ItemPedido.precio_unitario))
        .join(Pedido, Pedido.id == ItemPedido.pedido_id)
        .where(Pedido.estado == EstadoPedido.ENTREGADO, Pedido.creado_en >= inicio, Pedido.creado_en < fin)
        .group_by(ItemPedido.producto_id)
    ).all()
    return [(producto_id, int(unidades), plata(total)) for producto_id, unidades, total in filas]


def food_cost(session: Session, desde: date, hasta: date) -> FoodCost:
    inicio, fin = _validar_rango(desde, hasta)
    vendidos = _vendidos(session, inicio, fin)
    ventas = sum((total for _, _, total in vendidos), CERO)

    # Teórico: lo que dicen las recetas de lo que se vendió
    recetas: dict[int, list[RecetaItem]] = defaultdict(list)
    for r in session.exec(select(RecetaItem)).all():
        recetas[r.producto_id].append(r)
    teorico: dict[int, Decimal] = defaultdict(lambda: Decimal("0"))
    sin_receta: list[int] = []
    for producto_id, unidades, _ in vendidos:
        if not recetas.get(producto_id):
            sin_receta.append(producto_id)
        for r in recetas.get(producto_id, []):
            teorico[r.insumo_id] += r.cantidad * unidades

    # Real: todo lo que bajó el stock sin contar las compras (pedidos, mermas y ajustes de inventario)
    real: dict[int, Decimal] = defaultdict(lambda: Decimal("0"))
    for insumo_id, suma in session.exec(
        select(MovimientoStock.insumo_id, func.sum(MovimientoStock.cantidad))
        .where(col(MovimientoStock.compra_id).is_(None), MovimientoStock.creado_en >= inicio,
               MovimientoStock.creado_en < fin)
        .group_by(MovimientoStock.insumo_id)
    ).all():
        real[insumo_id] = -cant(suma)

    ids = set(teorico) | set(real)
    insumos = {i.id: i for i in session.exec(select(Insumo).where(col(Insumo.id).in_(ids))).all()} if ids else {}
    filas = []
    for insumo_id in ids:
        insumo = insumos[insumo_id]
        t, r = cant(teorico.get(insumo_id)), cant(real.get(insumo_id))
        ct, cr = plata(t * insumo.costo_unitario), plata(r * insumo.costo_unitario)
        filas.append(FoodCostInsumo(insumo_id=insumo_id, nombre=insumo.nombre, unidad=insumo.unidad, teorico=t, real=r,
                                    diferencia=r - t, costo_teorico=ct, costo_real=cr, diferencia_costo=cr - ct))
    filas.sort(key=lambda f: (-f.diferencia_costo, f.nombre))

    costo_teorico = sum((f.costo_teorico for f in filas), CERO)
    costo_real = sum((f.costo_real for f in filas), CERO)
    mermas = session.exec(select(Merma).where(Merma.creado_en >= inicio, Merma.creado_en < fin)).all()
    por_motivo: dict[str, Decimal] = defaultdict(lambda: CERO)
    for m in mermas:
        por_motivo[m.motivo.value] += m.costo
    nombres = {p.id: p.nombre for p in session.exec(select(Producto).where(col(Producto.id).in_(sin_receta))).all()} \
        if sin_receta else {}

    def porcentaje(costo: Decimal) -> float | None:
        return round(float(costo / ventas * 100), 1) if ventas > 0 else None

    return FoodCost(
        ventas=ventas,
        costo_teorico=costo_teorico,
        costo_real=costo_real,
        diferencia=costo_real - costo_teorico,
        food_cost_teorico=porcentaje(costo_teorico),
        food_cost_real=porcentaje(costo_real),
        mermas=sum(por_motivo.values(), CERO),
        mermas_por_motivo=[Monto(nombre=k, monto=v) for k, v in sorted(por_motivo.items(), key=lambda x: -x[1])],
        productos_sin_receta=sorted(nombres.values()),
        insumos=filas,
    )


# --- Ingeniería de menú ---
CONSEJOS = {
    "ESTRELLA": "Se vende mucho y deja buen margen. Mantené la receta y la presentación, y dale un lugar visible en la carta.",
    "CABALLO": "Se vende mucho pero deja poco. Probá subir un poco el precio o bajar el costo de la receta.",
    "ENIGMA": "Deja buen margen pero se vende poco. Probá moverlo a un lugar más visible, cambiarle el nombre o recomendarlo.",
    "PERRO": "Se vende poco y deja poco. Pensá en sacarlo de la carta o rehacerlo.",
    "SIN_RECETA": "Cargale la receta para saber cuánto cuesta y cuánto deja.",
    "SIN_VENTAS": "No hay ventas entregadas en estas fechas para comparar.",
}


def ingenieria_menu(session: Session, desde: date, hasta: date) -> IngenieriaMenu:
    """Clasifica los platos por popularidad y margen (método de Kasavana y Smith)."""
    inicio, fin = _validar_rango(desde, hasta)
    vendidos = {pid: (u, t) for pid, u, t in _vendidos(session, inicio, fin)}
    costos = costo_por_producto(session)
    productos = [p for p in session.exec(select(Producto).order_by(Producto.nombre)).all()
                 if p.disponible or p.id in vendidos]
    total_unidades = sum(u for u, _ in vendidos.values())

    datos = []
    for p in productos:
        unidades, facturado = vendidos.get(p.id, (0, CERO))
        precio = plata(facturado / unidades) if unidades else p.precio
        costo = costos.get(p.id)
        margen = precio - costo if costo is not None else None
        datos.append((p, unidades, precio, costo, margen))

    # Popular: se vende al menos el 70% de lo que le tocaría si todos vendieran igual
    umbral = round(100 / len(productos) * 0.7, 1) if productos else 0.0
    con_costo = [(u, m) for _, u, _, _, m in datos if m is not None]
    unidades_con_costo = sum(u for u, _ in con_costo)
    if unidades_con_costo:
        margen_promedio = plata(sum(u * m for u, m in con_costo) / unidades_con_costo)
    elif con_costo:
        margen_promedio = plata(sum(m for _, m in con_costo) / len(con_costo))
    else:
        margen_promedio = None

    platos = []
    for p, unidades, precio, costo, margen in datos:
        mix = round(unidades / total_unidades * 100, 1) if total_unidades else 0.0
        if total_unidades == 0:
            clase = "SIN_VENTAS"
        elif margen is None:
            clase = "SIN_RECETA"
        else:
            popular, rentable = mix >= umbral, margen >= margen_promedio
            clase = {(True, True): "ESTRELLA", (True, False): "CABALLO",
                     (False, True): "ENIGMA", (False, False): "PERRO"}[(popular, rentable)]
        platos.append(PlatoMenu(
            producto_id=p.id, nombre=p.nombre, vendidos=unidades, mix=mix, precio_promedio=precio, costo=costo,
            margen_unitario=margen, margen_total=plata(margen * unidades) if margen is not None else None,
            clase=clase, consejo=CONSEJOS[clase],
        ))
    platos.sort(key=lambda x: (-x.vendidos, x.nombre))
    return IngenieriaMenu(platos=platos, umbral_popularidad=umbral, margen_promedio=margen_promedio,
                          total_vendidos=total_unidades)
