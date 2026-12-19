from decimal import Decimal

from sqlmodel import Session, select

from app.models import (
    CambioEstado,
    Cuenta,
    CuentaPedido,
    EstadoCuenta,
    Mesa,
    Insumo,
    MovimientoStock,
    RecetaItem,
    EstadoPago,
    EstadoPedido,
    ItemPedido,
    MetodoPago,
    Pago,
    Pedido,
    Producto,
    Rol,
    TipoPedido,
    Usuario,
    ahora,
)
from app.schemas import PagoCrear, PedidoCrear, PedidoLeer
from app.services.estados import validar_transicion

CERO = Decimal("0.00")


class ErrorNegocio(Exception):
    """Error de una regla del negocio. Se devuelve como 409 o 422."""

    def __init__(self, mensaje: str, codigo: int = 409):
        super().__init__(mensaje)
        self.mensaje = mensaje
        self.codigo = codigo


def total_pagado(pedido: Pedido) -> Decimal:
    pagado = CERO
    for pago in pedido.pagos:
        pagado += -pago.monto if pago.es_reembolso else pago.monto
    return pagado


def a_leer(pedido: Pedido) -> PedidoLeer:
    pagado = total_pagado(pedido)
    saldo = max(pedido.total - pagado, CERO)
    datos = PedidoLeer.model_validate(
        {**pedido.model_dump(), "items": pedido.items, "pagos": pedido.pagos,
         "historial": pedido.historial, "pagado": pagado, "saldo": saldo,
         "cuenta_id": pedido.en_cuenta.cuenta_id if pedido.en_cuenta else None}
    )
    return datos


def a_dict(pedido: Pedido) -> dict:
    return a_leer(pedido).model_dump(mode="json")


def obtener_para_actualizar(session: Session, pedido_id: int) -> Pedido:
    # FOR UPDATE evita que dos pantallas cambien el mismo pedido a la vez (en PostgreSQL)
    pedido = session.exec(select(Pedido).where(Pedido.id == pedido_id).with_for_update()).first()
    if pedido is None:
        raise ErrorNegocio("El pedido no existe", 404)
    return pedido


def en_cuenta(session: Session, pedido_id: int) -> bool:
    return session.get(CuentaPedido, pedido_id) is not None


def _mesa_para_pedido(session: Session, mesa_id: int) -> Mesa:
    mesa = session.get(Mesa, mesa_id)
    if mesa is None:
        raise ErrorNegocio("La mesa no existe", 422)
    if not mesa.activa:
        raise ErrorNegocio(f"La mesa {mesa.nombre} está fuera de servicio")
    return mesa


def _sumar_a_cuenta(session: Session, mesa: Mesa, pedido: Pedido, usuario: Usuario) -> None:
    """El pedido va a la cuenta abierta de la mesa; si la mesa está libre, se abre una."""
    cuenta = session.exec(
        select(Cuenta).where(Cuenta.mesa_id == mesa.id, Cuenta.estado != EstadoCuenta.CERRADA).with_for_update()
    ).first()
    if cuenta is None:
        cuenta = Cuenta(mesa_id=mesa.id, abierta_por_id=usuario.id)
        session.add(cuenta)
        session.flush()
    elif cuenta.estado == EstadoCuenta.POR_COBRAR:
        cuenta.estado = EstadoCuenta.ABIERTA  # pidieron algo más después de pedir la cuenta
        session.add(cuenta)
    session.add(CuentaPedido(cuenta_id=cuenta.id, pedido_id=pedido.id))


def crear_pedido(session: Session, datos: PedidoCrear, usuario: Usuario) -> Pedido:
    mesa = _mesa_para_pedido(session, datos.mesa_id) if datos.mesa_id is not None else None
    ids = {item.producto_id for item in datos.items}
    productos = {p.id: p for p in session.exec(select(Producto).where(Producto.id.in_(ids))).all()}

    faltantes = ids - productos.keys()
    if faltantes:
        raise ErrorNegocio(f"No existen los productos {sorted(faltantes)}", 422)
    no_disponibles = [p.nombre for p in productos.values() if not p.disponible]
    if no_disponibles:
        raise ErrorNegocio(f"Sin stock por ahora: {', '.join(no_disponibles)}")

    if usuario.rol == Rol.CLIENTE:
        nombre_cliente = usuario.nombre
        cliente_id = usuario.id
        estado_inicial = EstadoPedido.PENDIENTE
    else:
        # Recepción toma el pedido en el mostrador: ya sale confirmado hacia cocina
        nombre_cliente = (datos.nombre_cliente or "").strip() or "Cliente en mostrador"
        cliente_id = None
        estado_inicial = EstadoPedido.CONFIRMADO

    items = [
        ItemPedido(
            producto_id=item.producto_id,
            nombre_producto=productos[item.producto_id].nombre,
            precio_unitario=productos[item.producto_id].precio,
            cantidad=item.cantidad,
            notas=item.notas,
        )
        for item in datos.items
    ]
    total = sum((i.precio_unitario * i.cantidad for i in items), CERO)

    pedido = Pedido(
        cliente_id=cliente_id,
        nombre_cliente=nombre_cliente,
        tipo=TipoPedido.MESA if mesa else datos.tipo,
        mesa=mesa.nombre if mesa else datos.mesa,
        notas=datos.notas,
        estado=estado_inicial,
        total=total,
        creado_por_id=usuario.id,
        items=items,
    )
    session.add(pedido)
    session.flush()
    session.add(CambioEstado(pedido_id=pedido.id, desde=None, hacia=estado_inicial, usuario_id=usuario.id))
    if mesa:
        _sumar_a_cuenta(session, mesa, pedido, usuario)
    session.commit()
    session.refresh(pedido)
    return pedido


def consumir_insumos(session: Session, pedido: Pedido, usuario: Usuario) -> bool:
    """Descuenta del stock lo que usa cada producto según su receta.

    Se permite quedar en negativo: la comida ya se está haciendo y el panel de admin
    lo muestra como faltante para corregir con un ajuste o una compra.
    Devuelve True si se movió algo de stock.
    """
    productos = {i.producto_id: i.cantidad for i in pedido.items}
    if not productos:
        return False
    usos: dict[int, Decimal] = {}
    for receta in session.exec(select(RecetaItem).where(RecetaItem.producto_id.in_(productos))).all():
        usos[receta.insumo_id] = usos.get(receta.insumo_id, CERO) + receta.cantidad * productos[receta.producto_id]
    if not usos:
        return False
    for insumo in session.exec(select(Insumo).where(Insumo.id.in_(usos)).with_for_update()).all():
        insumo.stock_actual -= usos[insumo.id]
        session.add(insumo)
        session.add(MovimientoStock(insumo_id=insumo.id, cantidad=-usos[insumo.id],
                                    motivo=f"Pedido #{pedido.id}", usuario_id=usuario.id))
    return True


def cambiar_estado(
    session: Session, pedido_id: int, nuevo: EstadoPedido, usuario: Usuario, motivo: str | None = None
) -> tuple[Pedido, EstadoPedido]:
    pedido = obtener_para_actualizar(session, pedido_id)
    anterior = pedido.estado

    if usuario.rol == Rol.CLIENTE and pedido.cliente_id != usuario.id:
        raise ErrorNegocio("El pedido no existe", 404)

    validar_transicion(anterior, nuevo, usuario.rol)

    if nuevo == EstadoPedido.ENTREGADO and total_pagado(pedido) < pedido.total and not en_cuenta(session, pedido.id):
        # Los pedidos de una mesa con cuenta abierta se cobran al final, cuando la mesa pide la cuenta
        raise ErrorNegocio("Antes de entregar el pedido hay que cobrarlo")

    if nuevo == EstadoPedido.CANCELADO:
        pedido.motivo_cancelacion = motivo or "Sin motivo"
        devolver = total_pagado(pedido)
        if devolver > 0:
            # Se registra la devolución de lo cobrado. La plata se devuelve por fuera del sistema.
            metodo = pedido.pagos[-1].metodo if pedido.pagos else MetodoPago.EFECTIVO
            session.add(Pago(pedido_id=pedido.id, metodo=metodo, monto=devolver,
                             es_reembolso=True, registrado_por_id=usuario.id,
                             referencia="Devolución por cancelación"))
            pedido.estado_pago = EstadoPago.REEMBOLSADO

    if nuevo == EstadoPedido.EN_PREPARACION:
        consumir_insumos(session, pedido, usuario)

    pedido.estado = nuevo
    pedido.actualizado_en = ahora()
    session.add(CambioEstado(pedido_id=pedido.id, desde=anterior, hacia=nuevo, usuario_id=usuario.id))
    session.add(pedido)
    session.commit()
    session.refresh(pedido)
    return pedido, anterior


def registrar_pago(session: Session, pedido_id: int, datos: PagoCrear, usuario: Usuario) -> tuple[Pedido, Decimal]:
    pedido = obtener_para_actualizar(session, pedido_id)
    if pedido.estado == EstadoPedido.CANCELADO:
        raise ErrorNegocio("No se puede cobrar un pedido cancelado")

    saldo = pedido.total - total_pagado(pedido)
    if saldo <= 0:
        raise ErrorNegocio("El pedido ya está pagado")

    vuelto = CERO
    monto = datos.monto
    if monto > saldo:
        if datos.metodo != MetodoPago.EFECTIVO:
            raise ErrorNegocio(f"El monto supera lo que falta pagar ({saldo})", 422)
        # En efectivo se acepta más plata y se calcula el vuelto
        vuelto = monto - saldo
        monto = saldo

    session.add(Pago(pedido_id=pedido.id, metodo=datos.metodo, monto=monto,
                     referencia=datos.referencia, registrado_por_id=usuario.id))
    if monto == saldo:
        pedido.estado_pago = EstadoPago.PAGADO
    pedido.actualizado_en = ahora()
    session.add(pedido)
    session.commit()
    session.refresh(pedido)
    return pedido, vuelto
