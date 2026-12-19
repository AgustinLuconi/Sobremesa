from datetime import date, datetime
from decimal import Decimal

from pydantic import BaseModel, EmailStr, Field

from app.models import CategoriaGasto, EstadoCompra, Rol, UnidadMedida
from app.schemas import Leer

DineroPositivo = Field(gt=0, max_digits=12, decimal_places=2)


# --- Usuarios ---
class UsuarioAdminLeer(Leer):
    id: int
    nombre: str
    email: str
    rol: Rol
    activo: bool
    creado_en: datetime


class UsuarioAdminCrear(BaseModel):
    nombre: str = Field(min_length=2, max_length=100)
    email: EmailStr
    password: str = Field(min_length=8, max_length=72)
    rol: Rol


class UsuarioAdminEditar(BaseModel):
    nombre: str | None = Field(default=None, min_length=2, max_length=100)
    rol: Rol | None = None
    activo: bool | None = None
    password: str | None = Field(default=None, min_length=8, max_length=72)


# --- Proveedores ---
class ProveedorCrear(BaseModel):
    nombre: str = Field(min_length=2, max_length=120)
    cuit: str | None = Field(default=None, pattern=r"^\d{2}-?\d{8}-?\d$")
    rubro: str = Field(default="", max_length=80)
    telefono: str | None = Field(default=None, max_length=40)
    email: EmailStr | None = None
    direccion: str | None = Field(default=None, max_length=200)
    notas: str = Field(default="", max_length=500)


class ProveedorEditar(BaseModel):
    nombre: str | None = Field(default=None, min_length=2, max_length=120)
    cuit: str | None = Field(default=None, pattern=r"^\d{2}-?\d{8}-?\d$")
    rubro: str | None = Field(default=None, max_length=80)
    telefono: str | None = Field(default=None, max_length=40)
    email: EmailStr | None = None
    direccion: str | None = Field(default=None, max_length=200)
    notas: str | None = Field(default=None, max_length=500)
    activo: bool | None = None


class ProveedorLeer(Leer):
    id: int
    nombre: str
    cuit: str | None
    rubro: str
    telefono: str | None
    email: str | None
    direccion: str | None
    notas: str
    activo: bool
    deuda: Decimal = Decimal("0.00")  # compras recibidas sin pagar


# --- Insumos y stock ---
class InsumoCrear(BaseModel):
    nombre: str = Field(min_length=2, max_length=120)
    unidad: UnidadMedida = UnidadMedida.UNIDAD
    stock_actual: Decimal = Field(default=Decimal("0"), ge=0, max_digits=12, decimal_places=3)
    stock_minimo: Decimal = Field(default=Decimal("0"), ge=0, max_digits=12, decimal_places=3)
    costo_unitario: Decimal = Field(default=Decimal("0"), ge=0, max_digits=12, decimal_places=2)
    proveedor_id: int | None = None


class InsumoEditar(BaseModel):
    nombre: str | None = Field(default=None, min_length=2, max_length=120)
    unidad: UnidadMedida | None = None
    stock_minimo: Decimal | None = Field(default=None, ge=0, max_digits=12, decimal_places=3)
    costo_unitario: Decimal | None = Field(default=None, ge=0, max_digits=12, decimal_places=2)
    proveedor_id: int | None = None
    activo: bool | None = None


class InsumoLeer(Leer):
    id: int
    nombre: str
    unidad: UnidadMedida
    stock_actual: Decimal
    stock_minimo: Decimal
    costo_unitario: Decimal
    proveedor_id: int | None
    activo: bool
    bajo_stock: bool = False


class AjusteStock(BaseModel):
    cantidad: Decimal = Field(max_digits=12, decimal_places=3)  # positiva suma, negativa resta
    motivo: str = Field(min_length=3, max_length=200)


class MovimientoLeer(Leer):
    id: int
    insumo_id: int
    cantidad: Decimal
    motivo: str
    compra_id: int | None
    usuario_id: int | None
    creado_en: datetime


class RecetaItemDatos(BaseModel):
    insumo_id: int
    cantidad: Decimal = Field(gt=0, max_digits=12, decimal_places=3)


class RecetaItemLeer(RecetaItemDatos):
    nombre_insumo: str
    unidad: UnidadMedida


# --- Compras ---
class ItemCompraCrear(BaseModel):
    insumo_id: int
    cantidad: Decimal = Field(gt=0, max_digits=12, decimal_places=3)
    costo_unitario: Decimal = Field(ge=0, max_digits=12, decimal_places=2)


class CompraCrear(BaseModel):
    proveedor_id: int
    items: list[ItemCompraCrear] = Field(min_length=1)
    numero_factura: str | None = Field(default=None, max_length=40)
    notas: str = Field(default="", max_length=500)
    recibida: bool = False  # si la mercadería ya llegó, se suma al stock en el momento


class ItemCompraLeer(Leer):
    id: int
    insumo_id: int
    nombre_insumo: str
    cantidad: Decimal
    costo_unitario: Decimal


class CompraLeer(Leer):
    id: int
    proveedor_id: int
    estado: EstadoCompra
    numero_factura: str | None
    total: Decimal
    pagada: bool
    fecha_pago: datetime | None
    notas: str
    creado_en: datetime
    recibida_en: datetime | None
    items: list[ItemCompraLeer]


# --- Gastos ---
class GastoCrear(BaseModel):
    categoria: CategoriaGasto
    descripcion: str = Field(min_length=2, max_length=200)
    monto: Decimal = DineroPositivo
    fecha: date | None = None  # si no se indica, hoy
    proveedor_id: int | None = None


class GastoLeer(Leer):
    id: int
    categoria: CategoriaGasto
    descripcion: str
    monto: Decimal
    fecha: datetime
    proveedor_id: int | None


# --- Resumen ---
class Monto(BaseModel):
    nombre: str
    monto: Decimal


class ProductoVendido(BaseModel):
    nombre: str
    cantidad: int
    total: Decimal


class Resumen(BaseModel):
    desde: date
    hasta: date
    ingresos: Decimal              # cobros menos devoluciones
    ingresos_por_metodo: list[Monto]
    pedidos_entregados: int
    pedidos_cancelados: int
    pedidos_en_curso: int
    ticket_promedio: Decimal
    mas_vendidos: list[ProductoVendido]
    gastos: Decimal
    gastos_por_categoria: list[Monto]
    compras: Decimal               # compras recibidas en el período
    resultado: Decimal             # ingresos - gastos - compras
    deuda_proveedores: Decimal     # total de compras recibidas sin pagar (a hoy)
    insumos_bajo_stock: int


