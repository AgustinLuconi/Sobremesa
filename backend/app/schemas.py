from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, model_validator

from app.models import EstadoPago, EstadoPedido, MetodoPago, Rol, TipoPedido


class Leer(BaseModel):
    model_config = ConfigDict(from_attributes=True)


# --- Usuarios y login ---
class Registro(BaseModel):
    nombre: str = Field(min_length=2, max_length=100)
    email: EmailStr
    password: str = Field(min_length=8, max_length=72)


class Login(BaseModel):
    email: EmailStr
    password: str


class UsuarioLeer(Leer):
    id: int
    nombre: str
    email: str
    rol: Rol


class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"
    usuario: UsuarioLeer


class EmpleadoCrear(Registro):
    rol: Rol


# --- Menú ---
class CategoriaCrear(BaseModel):
    nombre: str = Field(min_length=2, max_length=60)
    orden: int = 0


class CategoriaLeer(Leer):
    id: int
    nombre: str
    orden: int


class ProductoCrear(BaseModel):
    nombre: str = Field(min_length=2, max_length=120)
    descripcion: str = Field(default="", max_length=500)
    precio: Decimal = Field(gt=0, max_digits=10, decimal_places=2)
    disponible: bool = True
    categoria_id: int | None = None


class ProductoEditar(BaseModel):
    nombre: str | None = Field(default=None, min_length=2, max_length=120)
    descripcion: str | None = Field(default=None, max_length=500)
    precio: Decimal | None = Field(default=None, gt=0, max_digits=10, decimal_places=2)
    disponible: bool | None = None
    categoria_id: int | None = None


class ProductoLeer(Leer):
    id: int
    nombre: str
    descripcion: str
    precio: Decimal
    disponible: bool
    categoria_id: int | None


# --- Pedidos ---
class ItemCrear(BaseModel):
    producto_id: int
    cantidad: int = Field(ge=1, le=50)
    notas: str = Field(default="", max_length=200)


class PedidoCrear(BaseModel):
    items: list[ItemCrear] = Field(min_length=1)
    tipo: TipoPedido = TipoPedido.PARA_LLEVAR
    mesa: str | None = Field(default=None, max_length=20)
    # Si se indica, el pedido va a la cuenta abierta de esa mesa (y se abre una si está libre)
    mesa_id: int | None = None
    notas: str = Field(default="", max_length=500)
    # Solo lo usa recepción cuando toma un pedido en el mostrador
    nombre_cliente: str | None = Field(default=None, max_length=100)

    @model_validator(mode="after")
    def mesa_si_es_en_mesa(self):
        if self.tipo == TipoPedido.MESA and not self.mesa and self.mesa_id is None:
            raise ValueError("Indicá el número de mesa")
        return self


class CambiarEstado(BaseModel):
    estado: EstadoPedido
    motivo: str | None = Field(default=None, max_length=300)


class PagoCrear(BaseModel):
    metodo: MetodoPago
    monto: Decimal = Field(gt=0, max_digits=10, decimal_places=2)
    referencia: str | None = Field(default=None, max_length=120)


class ItemLeer(Leer):
    id: int
    producto_id: int
    nombre_producto: str
    precio_unitario: Decimal
    cantidad: int
    notas: str


class PagoLeer(Leer):
    id: int
    metodo: MetodoPago
    monto: Decimal
    referencia: str | None
    es_reembolso: bool
    creado_en: datetime


class CambioEstadoLeer(Leer):
    desde: EstadoPedido | None
    hacia: EstadoPedido
    usuario_id: int | None
    creado_en: datetime


class PedidoLeer(Leer):
    id: int
    cliente_id: int | None
    nombre_cliente: str
    tipo: TipoPedido
    mesa: str | None
    notas: str
    estado: EstadoPedido
    estado_pago: EstadoPago
    total: Decimal
    pagado: Decimal
    saldo: Decimal
    cuenta_id: int | None = None  # cuenta de la mesa, si el pedido se cobra al final con la mesa
    motivo_cancelacion: str | None
    creado_en: datetime
    actualizado_en: datetime
    items: list[ItemLeer]
    pagos: list[PagoLeer]
    historial: list[CambioEstadoLeer]


class PagoResultado(BaseModel):
    pedido: PedidoLeer
    vuelto: Decimal
