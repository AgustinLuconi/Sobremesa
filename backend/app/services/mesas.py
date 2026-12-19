"""Mesas con cuenta abierta: varios pedidos por mesa, división de la cuenta y cobro al final."""

from decimal import ROUND_DOWN, Decimal

from sqlmodel import Session, col, select

from app.models import (
    Cuenta,
    CuentaPedido,
    EstadoCuenta,
    EstadoPago,
    EstadoPedido,
    ItemPedido,
    Mesa,
    MetodoPago,
    Pago,
    Pedido,
    Usuario,
    ahora,
)
from app.schemas import PagoCrear
from app.schemas_operacion import CuentaLeer, Division, DivisionPedida, MesaLeer
from app.services.estados import ESTADOS_FINALES
from app.services.pedidos import CERO, ErrorNegocio, a_leer, total_pagado


def cuenta_abierta(session: Session, mesa_id: int, bloquear: bool = False) -> Cuenta | None:
    consulta = select(Cuenta).where(Cuenta.mesa_id == mesa_id, Cuenta.estado != EstadoCuenta.CERRADA)
    if bloquear:
        consulta = consulta.with_for_update()
    return session.exec(consulta).first()


def obtener_cuenta(session: Session, cuenta_id: int, bloquear: bool = False) -> Cuenta:
    consulta = select(Cuenta).where(Cuenta.id == cuenta_id)
    if bloquear:
        consulta = consulta.with_for_update()
    cuenta = session.exec(consulta).first()
    if cuenta is None:
        raise ErrorNegocio("La cuenta no existe", 404)
    return cuenta


def pedidos_de(session: Session, cuenta_id: int) -> list[Pedido]:
    return list(session.exec(
        select(Pedido).join(CuentaPedido, CuentaPedido.pedido_id == Pedido.id)
        .where(CuentaPedido.cuenta_id == cuenta_id).order_by(Pedido.id)
    ).all())


def _vigentes(pedidos: list[Pedido]) -> list[Pedido]:
    return [p for p in pedidos if p.estado != EstadoPedido.CANCELADO]


def _totales(pedidos: list[Pedido]) -> tuple[Decimal, Decimal]:
    vigentes = _vigentes(pedidos)
    total = sum((p.total for p in vigentes), CERO)
    pagado = sum((total_pagado(p) for p in vigentes), CERO)
    return total, pagado


def a_leer_cuenta(session: Session, cuenta: Cuenta) -> CuentaLeer:
    pedidos = pedidos_de(session, cuenta.id)
    total, pagado = _totales(pedidos)
    mesa = session.get(Mesa, cuenta.mesa_id)
    return CuentaLeer(
        id=cuenta.id, mesa_id=cuenta.mesa_id, mesa=mesa.nombre if mesa else "", estado=cuenta.estado,
        comensales=cuenta.comensales, abierta_en=cuenta.abierta_en, cerrada_en=cuenta.cerrada_en,
        total=total, pagado=pagado, saldo=max(total - pagado, CERO), pedidos=[a_leer(p) for p in pedidos],
    )


def listar_mesas(session: Session) -> list[MesaLeer]:
    mesas = session.exec(select(Mesa).order_by(Mesa.zona, Mesa.id)).all()
    cuentas = {c.mesa_id: c for c in session.exec(select(Cuenta).where(Cuenta.estado != EstadoCuenta.CERRADA)).all()}
    resultado = []
    for mesa in mesas:
        cuenta = cuentas.get(mesa.id)
        total = saldo = CERO
        en_curso = 0
        if cuenta:
            pedidos = pedidos_de(session, cuenta.id)
            total, pagado = _totales(pedidos)
            saldo = max(total - pagado, CERO)
            en_curso = sum(1 for p in pedidos if p.estado not in ESTADOS_FINALES)
            estado = "POR_COBRAR" if cuenta.estado == EstadoCuenta.POR_COBRAR else "OCUPADA"
        else:
            estado = "LIBRE" if mesa.activa else "FUERA_DE_SERVICIO"
        resultado.append(MesaLeer(
            id=mesa.id, nombre=mesa.nombre, capacidad=mesa.capacidad, zona=mesa.zona, activa=mesa.activa,
            estado=estado, cuenta_id=cuenta.id if cuenta else None, comensales=cuenta.comensales if cuenta else None,
            abierta_en=cuenta.abierta_en if cuenta else None, total=total, saldo=saldo, pedidos_en_curso=en_curso,
        ))
    return resultado


def abrir_cuenta(session: Session, mesa_id: int, comensales: int, usuario: Usuario | None) -> Cuenta:
    mesa = session.exec(select(Mesa).where(Mesa.id == mesa_id).with_for_update()).first()
    if mesa is None:
        raise ErrorNegocio("La mesa no existe", 404)
    if not mesa.activa:
        raise ErrorNegocio(f"La mesa {mesa.nombre} está fuera de servicio")
    if cuenta_abierta(session, mesa.id) is not None:
        raise ErrorNegocio(f"La mesa {mesa.nombre} ya tiene una cuenta abierta")
    cuenta = Cuenta(mesa_id=mesa.id, comensales=comensales, abierta_por_id=usuario.id if usuario else None)
    session.add(cuenta)
    session.commit()
    session.refresh(cuenta)
    return cuenta


def pedir_cuenta(session: Session, cuenta_id: int) -> Cuenta:
    cuenta = obtener_cuenta(session, cuenta_id, bloquear=True)
    if cuenta.estado != EstadoCuenta.ABIERTA:
        raise ErrorNegocio("La cuenta no está abierta")
    cuenta.estado = EstadoCuenta.POR_COBRAR
    session.add(cuenta)
    session.commit()
    session.refresh(cuenta)
    return cuenta


def dividir(session: Session, cuenta_id: int, pedida: DivisionPedida) -> Division:
    cuenta = obtener_cuenta(session, cuenta_id)
    pedidos = _vigentes(pedidos_de(session, cuenta.id))
    total, pagado = _totales(pedidos)
    saldo = max(total - pagado, CERO)

    if pedida.partes:
        # Partes iguales; los centavos que sobran los paga la primera parte, y así
        base = (saldo / pedida.partes).quantize(Decimal("0.01"), rounding=ROUND_DOWN)
        montos = [base] * pedida.partes
        resto = int((saldo - base * pedida.partes) * 100)
        for i in range(resto):
            montos[i] += Decimal("0.01")
        return Division(saldo=saldo, montos=montos)

    ids_pedidos = {p.id for p in pedidos}
    items = session.exec(select(ItemPedido).where(col(ItemPedido.id).in_(pedida.item_ids))).all()
    if len(items) != len(set(pedida.item_ids)) or any(i.pedido_id not in ids_pedidos for i in items):
        raise ErrorNegocio("Algún item no es de esta cuenta", 422)
    monto = sum((i.precio_unitario * i.cantidad for i in items), CERO)
    return Division(saldo=saldo, montos=[min(monto, saldo)])


def cobrar(session: Session, cuenta_id: int, datos: PagoCrear, usuario: Usuario) -> tuple[Cuenta, list[Pedido], Decimal]:
    """Reparte el pago entre los pedidos de la mesa que deben algo, del más viejo al más nuevo."""
    cuenta = obtener_cuenta(session, cuenta_id, bloquear=True)
    if cuenta.estado == EstadoCuenta.CERRADA:
        raise ErrorNegocio("La cuenta ya está cerrada")
    ids = [p.id for p in pedidos_de(session, cuenta.id)]
    pedidos = session.exec(
        select(Pedido).where(col(Pedido.id).in_(ids)).order_by(Pedido.id).with_for_update()
    ).all() if ids else []
    con_deuda = [(p, p.total - total_pagado(p)) for p in _vigentes(list(pedidos))]
    con_deuda = [(p, s) for p, s in con_deuda if s > 0]
    saldo = sum((s for _, s in con_deuda), CERO)
    if saldo <= 0:
        raise ErrorNegocio("La cuenta no tiene nada para cobrar")

    vuelto = CERO
    monto = datos.monto
    if monto > saldo:
        if datos.metodo != MetodoPago.EFECTIVO:
            raise ErrorNegocio(f"El monto supera lo que falta pagar ({saldo})", 422)
        vuelto = monto - saldo
        monto = saldo

    tocados = []
    restante = monto
    for pedido, deuda in con_deuda:
        if restante <= 0:
            break
        parte = min(deuda, restante)
        session.add(Pago(pedido_id=pedido.id, metodo=datos.metodo, monto=parte, registrado_por_id=usuario.id,
                         referencia=datos.referencia or f"Cuenta mesa #{cuenta.id}"))
        if parte == deuda:
            pedido.estado_pago = EstadoPago.PAGADO
        pedido.actualizado_en = ahora()
        session.add(pedido)
        tocados.append(pedido)
        restante -= parte
    session.commit()
    for pedido in tocados:
        session.refresh(pedido)
    session.refresh(cuenta)
    return cuenta, tocados, vuelto


def cerrar(session: Session, cuenta_id: int) -> Cuenta:
    cuenta = obtener_cuenta(session, cuenta_id, bloquear=True)
    if cuenta.estado == EstadoCuenta.CERRADA:
        raise ErrorNegocio("La cuenta ya está cerrada")
    pedidos = pedidos_de(session, cuenta.id)
    if any(p.estado not in ESTADOS_FINALES for p in pedidos):
        raise ErrorNegocio("Hay pedidos de la mesa sin entregar o cancelar")
    total, pagado = _totales(pedidos)
    if pagado < total:
        raise ErrorNegocio(f"Falta cobrar {total - pagado}")
    cuenta.estado = EstadoCuenta.CERRADA
    cuenta.cerrada_en = ahora()
    session.add(cuenta)
    session.commit()
    session.refresh(cuenta)
    return cuenta
