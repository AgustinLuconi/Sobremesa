"""Máquina de estados del pedido.

PENDIENTE -> CONFIRMADO -> EN_PREPARACION -> LISTO -> ENTREGADO
     \\            \\
      +-> CANCELADO +-> CANCELADO
"""

from app.models import EstadoPedido as E
from app.models import Rol

# (desde, hacia) -> roles que pueden hacer ese cambio
TRANSICIONES: dict[tuple[E, E], set[Rol]] = {
    (E.PENDIENTE, E.CONFIRMADO): {Rol.RECEPCION},
    (E.PENDIENTE, E.CANCELADO): {Rol.RECEPCION, Rol.CLIENTE},
    (E.CONFIRMADO, E.EN_PREPARACION): {Rol.COCINA},
    (E.CONFIRMADO, E.CANCELADO): {Rol.RECEPCION},
    (E.EN_PREPARACION, E.LISTO): {Rol.COCINA},
    (E.LISTO, E.ENTREGADO): {Rol.RECEPCION},
}

# Estados que se muestran en la pantalla de cocina
ESTADOS_COCINA = {E.CONFIRMADO, E.EN_PREPARACION, E.LISTO}
ESTADOS_FINALES = {E.ENTREGADO, E.CANCELADO}


class TransicionInvalida(Exception):
    pass


class SinPermiso(Exception):
    pass


def _roles(desde: E, hacia: E) -> set[Rol] | None:
    roles = TRANSICIONES.get((desde, hacia))
    if roles is not None and Rol.RECEPCION in roles:
        # El admin puede hacer todo lo que hace recepción
        return roles | {Rol.ADMIN}
    return roles


def validar_transicion(desde: E, hacia: E, rol: Rol) -> None:
    roles = _roles(desde, hacia)
    if roles is None:
        raise TransicionInvalida(f"No se puede pasar de {desde.value} a {hacia.value}")
    if rol not in roles:
        raise SinPermiso(f"El rol {rol.value} no puede pasar un pedido de {desde.value} a {hacia.value}")


def siguientes_estados(desde: E, rol: Rol) -> list[E]:
    return [hacia for (d, hacia) in TRANSICIONES if d == desde and rol in (_roles(d, hacia) or set())]
