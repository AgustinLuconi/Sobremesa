from datetime import datetime, timezone
from decimal import Decimal
from enum import Enum

from sqlalchemy import Column, Numeric
from sqlmodel import Field, Relationship, SQLModel


def ahora() -> datetime:
    return datetime.now(timezone.utc)


class Rol(str, Enum):
    CLIENTE = "CLIENTE"
    RECEPCION = "RECEPCION"
    COCINA = "COCINA"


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
    return Column(Numeric(10, 2), nullable=False)


class Usuario(SQLModel, table=True):
    __tablename__ = "usuarios"

    id: int | None = Field(default=None, primary_key=True)
    nombre: str = Field(max_length=100)
    email: str = Field(max_length=255, unique=True, index=True)
    password_hash: str
    rol: Rol = Field(default=Rol.CLIENTE)
    activo: bool = True
    creado_en: datetime = Field(default_factory=ahora)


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
    creado_en: datetime = Field(default_factory=ahora, index=True)
    actualizado_en: datetime = Field(default_factory=ahora)

    items: list["ItemPedido"] = Relationship(
        back_populates="pedido", sa_relationship_kwargs={"lazy": "selectin", "order_by": "ItemPedido.id"}
    )
    pagos: list["Pago"] = Relationship(
        back_populates="pedido", sa_relationship_kwargs={"lazy": "selectin", "order_by": "Pago.id"}
    )
    historial: list["CambioEstado"] = Relationship(
        back_populates="pedido", sa_relationship_kwargs={"lazy": "selectin", "order_by": "CambioEstado.id"}
    )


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
    creado_en: datetime = Field(default_factory=ahora)

    pedido: Pedido = Relationship(back_populates="pagos")


class CambioEstado(SQLModel, table=True):
    __tablename__ = "cambios_estado"

    id: int | None = Field(default=None, primary_key=True)
    pedido_id: int = Field(foreign_key="pedidos.id", index=True)
    desde: EstadoPedido | None = None
    hacia: EstadoPedido
    usuario_id: int | None = Field(default=None, foreign_key="usuarios.id")
    creado_en: datetime = Field(default_factory=ahora)

    pedido: Pedido = Relationship(back_populates="historial")
