import pytest

from app.models import EstadoPedido as E
from app.models import Rol
from app.services.estados import SinPermiso, TransicionInvalida, siguientes_estados, validar_transicion


def test_camino_feliz():
    validar_transicion(E.PENDIENTE, E.CONFIRMADO, Rol.RECEPCION)
    validar_transicion(E.CONFIRMADO, E.EN_PREPARACION, Rol.COCINA)
    validar_transicion(E.EN_PREPARACION, E.LISTO, Rol.COCINA)
    validar_transicion(E.LISTO, E.ENTREGADO, Rol.RECEPCION)


@pytest.mark.parametrize("desde", [E.ENTREGADO, E.CANCELADO])
def test_estados_finales_no_se_mueven(desde):
    for hacia in E:
        with pytest.raises(TransicionInvalida):
            validar_transicion(desde, hacia, Rol.RECEPCION)


def test_rol_equivocado():
    with pytest.raises(SinPermiso):
        validar_transicion(E.EN_PREPARACION, E.LISTO, Rol.RECEPCION)


def test_siguientes_estados():
    assert set(siguientes_estados(E.PENDIENTE, Rol.RECEPCION)) == {E.CONFIRMADO, E.CANCELADO}
    assert siguientes_estados(E.PENDIENTE, Rol.CLIENTE) == [E.CANCELADO]
    assert siguientes_estados(E.LISTO, Rol.COCINA) == []
