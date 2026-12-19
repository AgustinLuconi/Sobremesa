"""Datos de ejemplo para probar la app: menú y un usuario de cada rol."""

from decimal import Decimal

from sqlmodel import Session, select

from app.models import Categoria, Insumo, Mesa, Producto, Proveedor, RecetaItem, Rol, UnidadMedida, Usuario
from app.security import hashear_password

PASSWORD_DEMO = "demo1234"

USUARIOS_DEMO = [
    ("Cliente Demo", "cliente@demo.com", Rol.CLIENTE),
    ("Recepción Demo", "recepcion@demo.com", Rol.RECEPCION),
    ("Cocina Demo", "cocina@demo.com", Rol.COCINA),
    ("Admin Demo", "admin@demo.com", Rol.ADMIN),
]

PROVEEDORES = [
    # nombre, rubro, teléfono
    ("Carnes del Valle", "Carnicería", "261 400-1000"),
    ("Panificadora San Carlos", "Panadería", "2622 45-2000"),
    ("Distribuidora Andina", "Almacén y bebidas", "261 400-3000"),
]

INSUMOS = [
    # nombre, unidad, stock, mínimo, costo, proveedor
    ("Medallón de carne", UnidadMedida.UNIDAD, "60", "20", "1200", "Carnes del Valle"),
    ("Pan de hamburguesa", UnidadMedida.UNIDAD, "50", "20", "350", "Panificadora San Carlos"),
    ("Queso cheddar", UnidadMedida.KG, "3", "1", "9500", "Distribuidora Andina"),
    ("Papa", UnidadMedida.KG, "25", "10", "700", "Distribuidora Andina"),
    ("Gaseosa 500 ml", UnidadMedida.UNIDAD, "48", "24", "900", "Distribuidora Andina"),
    ("Agua 500 ml", UnidadMedida.UNIDAD, "12", "24", "600", "Distribuidora Andina"),
]

RECETAS = {
    "Hamburguesa clásica": [("Medallón de carne", "1"), ("Pan de hamburguesa", "1"), ("Queso cheddar", "0.03")],
    "Hamburguesa doble": [("Medallón de carne", "2"), ("Pan de hamburguesa", "1"), ("Queso cheddar", "0.06")],
    "Papas fritas": [("Papa", "0.4")],
    "Gaseosa 500 ml": [("Gaseosa 500 ml", "1")],
    "Agua 500 ml": [("Agua 500 ml", "1")],
}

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


# nombre, capacidad, zona
MESAS = [(str(n), 4, "Salón") for n in range(1, 9)] + [("Terraza 1", 2, "Terraza"), ("Terraza 2", 6, "Terraza")]


def cargar_mesas(session: Session) -> None:
    """Mesas de ejemplo. Se cargan aparte para que también aparezcan en bases que ya tenían datos."""
    if session.exec(select(Mesa)).first() is not None:
        return
    session.add_all(Mesa(nombre=n, capacidad=c, zona=z) for n, c, z in MESAS)
    session.commit()


def cargar_demo(session: Session) -> None:
    cargar_mesas(session)
    if session.exec(select(Usuario)).first() is not None:
        return  # ya hay datos

    for nombre, email, rol in USUARIOS_DEMO:
        session.add(Usuario(nombre=nombre, email=email, rol=rol,
                            password_hash=hashear_password(PASSWORD_DEMO)))

    productos: dict[str, Producto] = {}
    for orden, (nombre_categoria, lista) in enumerate(MENU.items()):
        categoria = Categoria(nombre=nombre_categoria, orden=orden)
        session.add(categoria)
        session.flush()
        for nombre, descripcion, precio in lista:
            producto = Producto(nombre=nombre, descripcion=descripcion, precio=Decimal(precio),
                                categoria_id=categoria.id)
            session.add(producto)
            productos[nombre] = producto

    proveedores = {nombre: Proveedor(nombre=nombre, rubro=rubro, telefono=tel) for nombre, rubro, tel in PROVEEDORES}
    session.add_all(proveedores.values())
    session.flush()

    insumos: dict[str, Insumo] = {}
    for nombre, unidad, stock, minimo, costo, proveedor in INSUMOS:
        insumos[nombre] = Insumo(nombre=nombre, unidad=unidad, stock_actual=Decimal(stock),
                                 stock_minimo=Decimal(minimo), costo_unitario=Decimal(costo),
                                 proveedor_id=proveedores[proveedor].id)
    session.add_all(insumos.values())
    session.flush()

    for producto, usos in RECETAS.items():
        for insumo, cantidad in usos:
            session.add(RecetaItem(producto_id=productos[producto].id, insumo_id=insumos[insumo].id,
                                   cantidad=Decimal(cantidad)))
    session.commit()
