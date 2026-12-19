"""Caja: apertura con fondo, retiros e ingresos de efectivo, y arqueo al cerrar."""

from collections import defaultdict
from decimal import Decimal

from sqlmodel import Session, col, select

from app.models import MetodoPago, MovimientoCaja, Pago, TipoMovimientoCaja, TurnoCaja, Usuario, ahora
from app.schemas_admin import Monto
from app.schemas_operacion import EstadoCaja, MovimientoCajaCrear, MovimientoCajaLeer, TurnoResumido
from app.services.pedidos import ErrorNegocio

CERO = Decimal("0.00")


def turno_abierto(session: Session, bloquear: bool = False) -> TurnoCaja | None:
    consulta = select(TurnoCaja).where(col(TurnoCaja.cerrada_en).is_(None)).order_by(col(TurnoCaja.id).desc())
    if bloquear:
        consulta = consulta.with_for_update()
    return session.exec(consulta).first()


def _nombre(session: Session, usuario_id: int | None) -> str | None:
    if usuario_id is None:
        return None
    usuario = session.get(Usuario, usuario_id)
    return usuario.nombre if usuario else None


def estado(session: Session, turno: TurnoCaja) -> EstadoCaja:
    fin = turno.cerrada_en or ahora()
    pagos = session.exec(select(Pago).where(Pago.creado_en >= turno.abierta_en, Pago.creado_en < fin)).all()
    por_metodo: dict[str, Decimal] = defaultdict(lambda: CERO)
    for pago in pagos:
        por_metodo[pago.metodo.value] += -pago.monto if pago.es_reembolso else pago.monto
    movimientos = session.exec(
        select(MovimientoCaja).where(MovimientoCaja.turno_id == turno.id).order_by(MovimientoCaja.id)
    ).all()
    ingresos = sum((m.monto for m in movimientos if m.tipo == TipoMovimientoCaja.INGRESO), CERO)
    retiros = sum((m.monto for m in movimientos if m.tipo == TipoMovimientoCaja.RETIRO), CERO)
    efectivo = por_metodo.get(MetodoPago.EFECTIVO.value, CERO)

    if turno.cerrada_en is not None and turno.efectivo_esperado is not None:
        esperado = turno.efectivo_esperado
    else:
        esperado = turno.fondo_inicial + efectivo + ingresos - retiros
    diferencia = turno.efectivo_contado - esperado if turno.efectivo_contado is not None else None

    return EstadoCaja(
        id=turno.id,
        abierta=turno.cerrada_en is None,
        fondo_inicial=turno.fondo_inicial,
        abierta_en=turno.abierta_en,
        abierta_por=_nombre(session, turno.abierta_por_id) or "",
        cerrada_en=turno.cerrada_en,
        cerrada_por=_nombre(session, turno.cerrada_por_id),
        cobros_por_metodo=[Monto(nombre=m, monto=v) for m, v in sorted(por_metodo.items())],
        total_cobrado=sum(por_metodo.values(), CERO),
        cantidad_cobros=sum(1 for p in pagos if not p.es_reembolso),
        efectivo_cobrado=efectivo,
        ingresos=ingresos,
        retiros=retiros,
        efectivo_esperado=esperado,
        efectivo_contado=turno.efectivo_contado,
        diferencia=diferencia,
        notas=turno.notas,
        movimientos=[MovimientoCajaLeer.model_validate(m) for m in movimientos],
    )


def abrir(session: Session, fondo: Decimal, usuario: Usuario) -> TurnoCaja:
    if turno_abierto(session, bloquear=True) is not None:
        raise ErrorNegocio("Ya hay una caja abierta; cerrala antes de abrir otra")
    turno = TurnoCaja(fondo_inicial=fondo, abierta_por_id=usuario.id)
    session.add(turno)
    session.commit()
    session.refresh(turno)
    return turno


def registrar_movimiento(session: Session, datos: MovimientoCajaCrear, usuario: Usuario) -> TurnoCaja:
    turno = turno_abierto(session, bloquear=True)
    if turno is None:
        raise ErrorNegocio("No hay una caja abierta")
    if datos.tipo == TipoMovimientoCaja.RETIRO:
        disponible = estado(session, turno).efectivo_esperado
        if datos.monto > disponible:
            raise ErrorNegocio(f"En la caja debería haber {disponible}; no se puede retirar más que eso")
    session.add(MovimientoCaja(turno_id=turno.id, tipo=datos.tipo, monto=datos.monto,
                               motivo=datos.motivo.strip(), usuario_id=usuario.id))
    session.commit()
    session.refresh(turno)
    return turno


def cerrar(session: Session, contado: Decimal, notas: str, usuario: Usuario) -> TurnoCaja:
    turno = turno_abierto(session, bloquear=True)
    if turno is None:
        raise ErrorNegocio("No hay una caja abierta")
    cierre = ahora()
    turno.cerrada_en = cierre
    # El esperado se calcula hasta el momento del cierre y queda guardado
    turno.efectivo_esperado = estado(session, turno).efectivo_esperado
    turno.efectivo_contado = contado
    turno.cerrada_por_id = usuario.id
    turno.notas = notas.strip()
    session.add(turno)
    session.commit()
    session.refresh(turno)
    return turno


def historial(session: Session, limite: int) -> list[TurnoResumido]:
    turnos = session.exec(select(TurnoCaja).order_by(col(TurnoCaja.id).desc()).limit(limite)).all()
    resultado = []
    for turno in turnos:
        e = estado(session, turno)
        resultado.append(TurnoResumido(
            id=e.id, abierta_en=e.abierta_en, cerrada_en=e.cerrada_en, abierta_por=e.abierta_por,
            total_cobrado=e.total_cobrado, efectivo_esperado=e.efectivo_esperado,
            efectivo_contado=e.efectivo_contado, diferencia=e.diferencia,
        ))
    return resultado
