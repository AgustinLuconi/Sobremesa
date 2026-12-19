"""Datos de ejemplo para probar la app: menú y un usuario de cada rol."""

from decimal import Decimal

from sqlmodel import Session, select

from app.models import Categoria, Producto, Rol, Usuario
from app.security import hashear_password

PASSWORD_DEMO = "demo1234"

USUARIOS_DEMO = [
    ("Cliente Demo", "cliente@demo.com", Rol.CLIENTE),
    ("Recepción Demo", "recepcion@demo.com", Rol.RECEPCION),
    ("Cocina Demo", "cocina@demo.com", Rol.COCINA),
]

MENU = {
    "Hamburguesas": [
        ("Hamburguesa clásica", "Carne, queso, lechuga y tomate", "8500"),
        ("Hamburguesa doble", "Doble carne, doble cheddar y panceta", "11500"),
    ],
    "Pizzas": [
        ("Pizza muzzarella", "Ocho porciones", "9000"),
        ("Pizza napolitana", "Muzzarella, tomate y ajo", "10500"),
    ],
    "Acompañamientos": [
        ("Papas fritas", "Porción grande", "4500"),
        ("Empanada de carne", "Cortada a cuchillo", "1800"),
    ],
    "Bebidas": [
        ("Gaseosa 500 ml", "", "2500"),
        ("Agua 500 ml", "", "2000"),
        ("Limonada", "Con menta y jengibre", "3500"),
    ],
}


def cargar_demo(session: Session) -> None:
    if session.exec(select(Usuario)).first() is not None:
        return  # ya hay datos

    for nombre, email, rol in USUARIOS_DEMO:
        session.add(Usuario(nombre=nombre, email=email, rol=rol,
                            password_hash=hashear_password(PASSWORD_DEMO)))

    for orden, (nombre_categoria, productos) in enumerate(MENU.items()):
        categoria = Categoria(nombre=nombre_categoria, orden=orden)
        session.add(categoria)
        session.flush()
        for nombre, descripcion, precio in productos:
            session.add(Producto(nombre=nombre, descripcion=descripcion,
                                 precio=Decimal(precio), categoria_id=categoria.id))
    session.commit()
