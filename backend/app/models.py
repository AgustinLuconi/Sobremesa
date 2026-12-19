from datetime import datetime, timezone
from decimal import Decimal
from enum import Enum
from typing import Optional

from sqlalchemy import Column, DateTime, Numeric
from sqlmodel import Field, Relationship, SQLModel


def ahora() -> datetime:
    return datetime.now(timezone.utc)


CON_ZONA = DateTime(timezone=True)


class Rol(str, Enum):
    CLIENTE = "CLIENTE"
    RECEPCION = "RECEPCION"
    COCINA = "COCINA"
    ADMIN = "ADMIN"


class EstadoPedido(str, Enum):
    PENDIENTE = "PENDIENTE"            # El cliente lo hizo y espera que recepción lo acepte
    CONFIRMADO = "CONFIRMADO"          # Recepción lo aceptó y lo mandó a cocina
    EN_PREPARACION = "EN_PREPARACION"  # Cocina lo está preparando
    LISTO = "LISTO"                    # Cocina lo terminó y lo devolvió a recepción
    ENTREGADO = "ENTREGADO"            # Recepción se lo dio al cliente
    CANCELADO = "CANCELADO"


class TipoPedido(str, Enum):
    MESA = "MESA"
    PARA_LLEVAR = "PARA_LLEVAR"
    MOSTRADOR = "MOSTRADOR"


class EstadoPago(str, Enum):
    PENDIENTE = "PENDIENTE"
    PAGADO = "PAGADO"
    REEMBOLSADO = "REEMBOLSADO"


class MetodoPago(str, Enum):
    EFECTIVO = "EFECTIVO"
    DEBITO = "DEBITO"
    CREDITO = "CREDITO"
    TRANSFERENCIA = "TRANSFERENCIA"
    MERCADOPAGO = "MERCADOPAGO"


def dinero() -> Column:
    return Column(Numeric(12, 2), nullable=False)


def cantidad() -> Column:
    return Column(Numeric(12, 3), nullable=False)


class Usuario(SQLModel, table=True):
    __tablename__ = "usuarios"

    id: int | None = Field(default=None, primary_key=True)
    nombre: str = Field(max_length=100)
    email: str = Field(max_length=255, unique=True, index=True)
    password_hash: str
    rol: Rol = Field(default=Rol.CLIENTE)
    activo: bool = True
    creado_en: datetime = Field(default_factory=ahora, sa_type=CON_ZONA)


class Categoria(SQLModel, table=True):
    __tablename__ = "categorias"

    id: int | None = Field(default=None, primary_key=True)
    nombre: str = Field(max_length=60, unique=True)
    orden: int = 0


class Producto(SQLModel, table=True):
    __tablename__ = "productos"

    id: int | None = Field(default=None, primary_key=True)
    nombre: str = Field(max_length=120)
    descripcion: str = Field(default="", max_length=500)
    precio: Decimal = Field(sa_column=dinero())
    disponible: bool = True
    categoria_id: int | None = Field(default=None, foreign_key="categorias.id")


class Pedido(SQLModel, table=True):
    __tablename__ = "pedidos"

    id: int | None = Field(default=None, primary_key=True)
    cliente_id: int | None = Field(default=None, foreign_key="usuarios.id", index=True)
    nombre_cliente: str = Field(max_length=100)
    tipo: TipoPedido = Field(default=TipoPedido.PARA_LLEVAR)
    mesa: str | None = Field(default=None, max_length=20)
    notas: str = Field(default="", max_length=500)
    estado: EstadoPedido = Field(default=EstadoPedido.PENDIENTE, index=True)
    estado_pago: EstadoPago = Field(default=EstadoPago.PENDIENTE)
    total: Decimal = Field(sa_column=dinero())
    creado_por_id: int | None = Field(default=None, foreign_key="usuarios.id")
    motivo_cancelacion: str | None = Field(default=None, max_length=300)
    creado_en: datetime = Field(default_factory=ahora, index=True, sa_type=CON_ZONA)
    actualizado_en: datetime = Field(default_factory=ahora, sa_type=CON_ZONA)

    items: list["ItemPedido"] = Relationship(
        back_populates="pedido", sa_relationship_kwargs={"lazy": "selectin", "order_by": "ItemPedido.id"}
    )
    pagos: list["Pago"] = Relationship(
        back_populates="pedido", sa_relationship_kwargs={"lazy": "selectin", "order_by": "Pago.id"}
    )
    historial: list["CambioEstado"] = Relationship(
        back_populates="pedido", sa_relationship_kwargs={"lazy": "selectin", "order_by": "CambioEstado.id"}
    )
    # Si el pedido es de una mesa con cuenta abierta (no agrega columnas: usa la tabla cuenta_pedidos)
    en_cuenta: Optional["CuentaPedido"] = Relationship(sa_relationship_kwargs={"lazy": "selectin", "uselist": False})


class ItemPedido(SQLModel, table=True):
    __tablename__ = "items_pedido"

    id: int | None = Field(default=None, primary_key=True)
    pedido_id: int = Field(foreign_key="pedidos.id", index=True)
    producto_id: int = Field(foreign_key="productos.id")
    nombre_producto: str = Field(max_length=120)  # copia, por si el producto cambia después
    precio_unitario: Decimal = Field(sa_column=dinero())
    cantidad: int = Field(ge=1)
    notas: str = Field(default="", max_length=200)

    pedido: Pedido = Relationship(back_populates="items")


class Pago(SQLModel, table=True):
    __tablename__ = "pagos"

    id: int | None = Field(default=None, primary_key=True)
    pedido_id: int = Field(foreign_key="pedidos.id", index=True)
    metodo: MetodoPago
    monto: Decimal = Field(sa_column=dinero())
    referencia: str | None = Field(default=None, max_length=120)
    es_reembolso: bool = False
    registrado_por_id: int = Field(foreign_key="usuarios.id")
    creado_en: datetime = Field(default_factory=ahora, sa_type=CON_ZONA)

    pedido: Pedido = Relationship(back_populates="pagos")


class CambioEstado(SQLModel, table=True):
    __tablename__ = "cambios_estado"

    id: int | None = Field(default=None, primary_key=True)
    pedido_id: int = Field(foreign_key="pedidos.id", index=True)
    desde: EstadoPedido | None = None
    hacia: EstadoPedido
    usuario_id: int | None = Field(default=None, foreign_key="usuarios.id")
    creado_en: datetime = Field(default_factory=ahora, sa_type=CON_ZONA)

    pedido: Pedido = Relationship(back_populates="historial")


# --- Parte administrativa ---
class UnidadMedida(str, Enum):
    UNIDAD = "UNIDAD"
    KG = "KG"
    G = "G"
    LITRO = "LITRO"
    ML = "ML"


class EstadoCompra(str, Enum):
    PEDIDA = "PEDIDA"        # se le pidió al proveedor
    RECIBIDA = "RECIBIDA"    # llegó la mercadería y se sumó al stock
    ANULADA = "ANULADA"


class CategoriaGasto(str, Enum):
    ALQUILER = "ALQUILER"
    SERVICIOS = "SERVICIOS"      # luz, gas, agua, internet
    SUELDOS = "SUELDOS"
    IMPUESTOS = "IMPUESTOS"
    MANTENIMIENTO = "MANTENIMIENTO"
    OTROS = "OTROS"


class Proveedor(SQLModel, table=True):
    __tablename__ = "proveedores"

    id: int | None = Field(default=None, primary_key=True)
    nombre: str = Field(max_length=120, unique=True)
    cuit: str | None = Field(default=None, max_length=13)
    rubro: str = Field(default="", max_length=80)
    telefono: str | None = Field(default=None, max_length=40)
    email: str | None = Field(default=None, max_length=255)
    direccion: str | None = Field(default=None, max_length=200)
    notas: str = Field(default="", max_length=500)
    activo: bool = True
    creado_en: datetime = Field(default_factory=ahora, sa_type=CON_ZONA)


class Insumo(SQLModel, table=True):
    __tablename__ = "insumos"

    id: int | None = Field(default=None, primary_key=True)
    nombre: str = Field(max_length=120, unique=True)
    unidad: UnidadMedida = Field(default=UnidadMedida.UNIDAD)
    stock_actual: Decimal = Field(default=Decimal("0"), sa_column=cantidad())
    stock_minimo: Decimal = Field(default=Decimal("0"), sa_column=cantidad())
    costo_unitario: Decimal = Field(default=Decimal("0"), sa_column=dinero())  # último costo de compra
    proveedor_id: int | None = Field(default=None, foreign_key="proveedores.id")
    activo: bool = True


class MovimientoStock(SQLModel, table=True):
    """Cada entrada o salida de un insumo: compras, ajustes de inventario, mermas."""

    __tablename__ = "movimientos_stock"

    id: int | None = Field(default=None, primary_key=True)
    insumo_id: int = Field(foreign_key="insumos.id", index=True)
    cantidad: Decimal = Field(sa_column=cantidad())  # positiva entra, negativa sale
    motivo: str = Field(max_length=200)
    compra_id: int | None = Field(default=None, foreign_key="compras.id")
    usuario_id: int | None = Field(default=None, foreign_key="usuarios.id")
    creado_en: datetime = Field(default_factory=ahora, sa_type=CON_ZONA)


class Compra(SQLModel, table=True):
    __tablename__ = "compras"

    id: int | None = Field(default=None, primary_key=True)
    proveedor_id: int = Field(foreign_key="proveedores.id", index=True)
    estado: EstadoCompra = Field(default=EstadoCompra.PEDIDA)
    numero_factura: str | None = Field(default=None, max_length=40)
    total: Decimal = Field(sa_column=dinero())
    pagada: bool = False
    fecha_pago: datetime | None = Field(default=None, sa_type=CON_ZONA)
    notas: str = Field(default="", max_length=500)
    creado_por_id: int | None = Field(default=None, foreign_key="usuarios.id")
    creado_en: datetime = Field(default_factory=ahora, index=True, sa_type=CON_ZONA)
    recibida_en: datetime | None = Field(default=None, sa_type=CON_ZONA)

    items: list["ItemCompra"] = Relationship(
        back_populates="compra", sa_relationship_kwargs={"lazy": "selectin", "order_by": "ItemCompra.id"}
    )


class ItemCompra(SQLModel, table=True):
    __tablename__ = "items_compra"

    id: int | None = Field(default=None, primary_key=True)
    compra_id: int = Field(foreign_key="compras.id", index=True)
    insumo_id: int = Field(foreign_key="insumos.id")
    nombre_insumo: str = Field(max_length=120)
    cantidad: Decimal = Field(sa_column=cantidad())
    costo_unitario: Decimal = Field(sa_column=dinero())

    compra: Compra = Relationship(back_populates="items")


class Gasto(SQLModel, table=True):
    __tablename__ = "gastos"

    id: int | None = Field(default=None, primary_key=True)
    categoria: CategoriaGasto
    descripcion: str = Field(max_length=200)
    monto: Decimal = Field(sa_column=dinero())
    fecha: datetime = Field(default_factory=ahora, index=True, sa_type=CON_ZONA)
    proveedor_id: int | None = Field(default=None, foreign_key="proveedores.id")
    registrado_por_id: int | None = Field(default=None, foreign_key="usuarios.id")


class RecetaItem(SQLModel, table=True):
    """Cuánto de cada insumo usa un producto. Se descuenta del stock cuando cocina empieza el pedido."""

    __tablename__ = "recetas"

    producto_id: int = Field(foreign_key="productos.id", primary_key=True)
    insumo_id: int = Field(foreign_key="insumos.id", primary_key=True)
    cantidad: Decimal = Field(sa_column=cantidad())


# --- Caja y turnos ---
class TipoMovimientoCaja(str, Enum):
    RETIRO = "RETIRO"    # se saca plata del cajón (pago a un proveedor, depósito, etc.)
    INGRESO = "INGRESO"  # se agrega cambio al cajón


class TurnoCaja(SQLModel, table=True):
    """Un turno de caja: se abre con un fondo de cambio y se cierra contando el efectivo."""

    __tablename__ = "turnos_caja"

    id: int | None = Field(default=None, primary_key=True)
    fondo_inicial: Decimal = Field(sa_column=dinero())
    abierta_por_id: int = Field(foreign_key="usuarios.id")
    abierta_en: datetime = Field(default_factory=ahora, index=True, sa_type=CON_ZONA)
    cerrada_por_id: int | None = Field(default=None, foreign_key="usuarios.id")
    cerrada_en: datetime | None = Field(default=None, sa_type=CON_ZONA)
    # Se guardan al cerrar, para que el cierre no cambie aunque después se toquen pagos
    efectivo_esperado: Decimal | None = Field(default=None, sa_column=Column(Numeric(12, 2), nullable=True))
    efectivo_contado: Decimal | None = Field(default=None, sa_column=Column(Numeric(12, 2), nullable=True))
    notas: str = Field(default="", max_length=500)


class MovimientoCaja(SQLModel, table=True):
    __tablename__ = "movimientos_caja"

    id: int | None = Field(default=None, primary_key=True)
    turno_id: int = Field(foreign_key="turnos_caja.id", index=True)
    tipo: TipoMovimientoCaja
    monto: Decimal = Field(sa_column=dinero())
    motivo: str = Field(max_length=200)
    usuario_id: int = Field(foreign_key="usuarios.id")
    creado_en: datetime = Field(default_factory=ahora, sa_type=CON_ZONA)


# --- Mermas ---
class MotivoMerma(str, Enum):
    VENCIMIENTO = "VENCIMIENTO"
    ROTURA = "ROTURA"              # se cayó, se rompió
    PREPARACION = "PREPARACION"    # se quemó o salió mal
    DEVOLUCION = "DEVOLUCION"      # el cliente lo devolvió
    OTRO = "OTRO"


class Merma(SQLModel, table=True):
    """Insumo que se tiró. Descuenta del stock y suma al costo real."""

    __tablename__ = "mermas"

    id: int | None = Field(default=None, primary_key=True)
    insumo_id: int = Field(foreign_key="insumos.id", index=True)
    cantidad: Decimal = Field(sa_column=cantidad())
    motivo: MotivoMerma
    detalle: str = Field(default="", max_length=200)
    costo: Decimal = Field(sa_column=dinero())  # cantidad × costo del insumo en ese momento
    usuario_id: int = Field(foreign_key="usuarios.id")
    creado_en: datetime = Field(default_factory=ahora, index=True, sa_type=CON_ZONA)


# --- Mesas y cuentas ---
class EstadoCuenta(str, Enum):
    ABIERTA = "ABIERTA"
    POR_COBRAR = "POR_COBRAR"  # la mesa pidió la cuenta
    CERRADA = "CERRADA"


class Mesa(SQLModel, table=True):
    __tablename__ = "mesas"

    id: int | None = Field(default=None, primary_key=True)
    nombre: str = Field(max_length=20, unique=True)  # "1", "12", "Terraza 3"
    capacidad: int = Field(default=4, ge=1)
    zona: str = Field(default="Salón", max_length=40)
    activa: bool = True


class Cuenta(SQLModel, table=True):
    """Lo que consume una mesa desde que se sientan hasta que pagan. Puede tener varios pedidos."""

    __tablename__ = "cuentas"

    id: int | None = Field(default=None, primary_key=True)
    mesa_id: int = Field(foreign_key="mesas.id", index=True)
    estado: EstadoCuenta = Field(default=EstadoCuenta.ABIERTA, index=True)
    comensales: int = Field(default=1, ge=1)
    abierta_por_id: int | None = Field(default=None, foreign_key="usuarios.id")
    abierta_en: datetime = Field(default_factory=ahora, sa_type=CON_ZONA)
    cerrada_en: datetime | None = Field(default=None, sa_type=CON_ZONA)


class CuentaPedido(SQLModel, table=True):
    __tablename__ = "cuenta_pedidos"

    cuenta_id: int = Field(foreign_key="cuentas.id", index=True)
    pedido_id: int = Field(foreign_key="pedidos.id", primary_key=True)  # un pedido va a una sola cuenta
