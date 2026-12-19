"""Lo que entra y sale de la API para caja, mesas, mermas y reportes."""

from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, Field, model_validator

from app.models import EstadoCuenta, MotivoMerma, TipoMovimientoCaja, UnidadMedida
from app.schemas import Leer, PedidoLeer
from app.schemas_admin import Monto

Dinero = Field(max_digits=12, decimal_places=2)


# --- Cocina ---
class Umbrales(BaseModel):
    amarillo_min: int
    rojo_min: int


class TiempoPorHora(BaseModel):
    hora: int  # hora local, 0 a 23
    pedidos: int
    promedio_min: float


class TiempoPorProducto(BaseModel):
    nombre: str
    pedidos: int
    promedio_min: float


class PedidoLento(BaseModel):
    pedido_id: int
    total_min: float
    detalle: str


class ReporteCocina(BaseModel):
    pedidos: int
    umbrales: Umbrales
    promedio_espera_min: float | None        # desde que entra a cocina hasta que lo empiezan
    promedio_preparacion_min: float | None   # desde que lo empiezan hasta que está listo
    promedio_total_min: float | None         # entra a cocina → listo
    mediana_total_min: float | None
    p90_total_min: float | None
    maximo_total_min: float | None
    en_amarillo: int
    en_rojo: int
    promedio_retiro_min: float | None        # listo → entregado
    por_hora: list[TiempoPorHora]
    por_producto: list[TiempoPorProducto]
    mas_lentos: list[PedidoLento]


# --- Caja ---
class AbrirCaja(BaseModel):
    fondo_inicial: Decimal = Field(ge=0, max_digits=12, decimal_places=2)


class MovimientoCajaCrear(BaseModel):
    tipo: TipoMovimientoCaja
    monto: Decimal = Field(gt=0, max_digits=12, decimal_places=2)
    motivo: str = Field(min_length=3, max_length=200)


class CerrarCaja(BaseModel):
    efectivo_contado: Decimal = Field(ge=0, max_digits=12, decimal_places=2)
    notas: str = Field(default="", max_length=500)


class MovimientoCajaLeer(Leer):
    id: int
    tipo: TipoMovimientoCaja
    monto: Decimal
    motivo: str
    creado_en: datetime


class EstadoCaja(BaseModel):
    id: int
    abierta: bool
    fondo_inicial: Decimal
    abierta_en: datetime
    abierta_por: str
    cerrada_en: datetime | None
    cerrada_por: str | None
    cobros_por_metodo: list[Monto]   # neto de devoluciones
    total_cobrado: Decimal
    cantidad_cobros: int
    efectivo_cobrado: Decimal
    ingresos: Decimal                # plata que se agregó al cajón
    retiros: Decimal
    efectivo_esperado: Decimal       # fondo + efectivo cobrado + ingresos - retiros
    efectivo_contado: Decimal | None
    diferencia: Decimal | None       # contado - esperado: positiva sobra, negativa falta
    notas: str
    movimientos: list[MovimientoCajaLeer]


class TurnoResumido(BaseModel):
    id: int
    abierta_en: datetime
    cerrada_en: datetime | None
    abierta_por: str
    total_cobrado: Decimal
    efectivo_esperado: Decimal
    efectivo_contado: Decimal | None
    diferencia: Decimal | None


# --- Mermas y food cost ---
class MermaCrear(BaseModel):
    insumo_id: int
    cantidad: Decimal = Field(gt=0, max_digits=12, decimal_places=3)
    motivo: MotivoMerma
    detalle: str = Field(default="", max_length=200)


class MermaLeer(Leer):
    id: int
    insumo_id: int
    nombre_insumo: str
    unidad: UnidadMedida
    cantidad: Decimal
    motivo: MotivoMerma
    detalle: str
    costo: Decimal
    usuario_id: int
    creado_en: datetime


class InsumoSimple(Leer):
    id: int
    nombre: str
    unidad: UnidadMedida
    stock_actual: Decimal


class FoodCostInsumo(BaseModel):
    insumo_id: int
    nombre: str
    unidad: UnidadMedida
    teorico: Decimal          # lo que dicen las recetas de lo vendido
    real: Decimal             # lo que bajó el stock (pedidos, mermas y ajustes)
    diferencia: Decimal       # real - teórico
    costo_teorico: Decimal
    costo_real: Decimal
    diferencia_costo: Decimal


class FoodCost(BaseModel):
    ventas: Decimal
    costo_teorico: Decimal
    costo_real: Decimal
    diferencia: Decimal
    food_cost_teorico: float | None  # % de las ventas
    food_cost_real: float | None
    mermas: Decimal
    mermas_por_motivo: list[Monto]
    productos_sin_receta: list[str]
    insumos: list[FoodCostInsumo]


# --- Ingeniería de menú ---
class PlatoMenu(BaseModel):
    producto_id: int
    nombre: str
    vendidos: int
    mix: float                   # % de las unidades vendidas
    precio_promedio: Decimal
    costo: Decimal | None        # según la receta; None si no tiene
    margen_unitario: Decimal | None
    margen_total: Decimal | None
    clase: str                   # ESTRELLA, CABALLO, ENIGMA, PERRO, SIN_RECETA o SIN_VENTAS
    consejo: str


class IngenieriaMenu(BaseModel):
    platos: list[PlatoMenu]
    umbral_popularidad: float    # % de mix desde el que un plato se considera popular
    margen_promedio: Decimal | None
    total_vendidos: int


# --- Mesas y cuentas ---
class MesaCrear(BaseModel):
    nombre: str = Field(min_length=1, max_length=20)
    capacidad: int = Field(default=4, ge=1, le=50)
    zona: str = Field(default="Salón", max_length=40)


class MesaEditar(BaseModel):
    nombre: str | None = Field(default=None, min_length=1, max_length=20)
    capacidad: int | None = Field(default=None, ge=1, le=50)
    zona: str | None = Field(default=None, max_length=40)
    activa: bool | None = None


class MesaLeer(BaseModel):
    id: int
    nombre: str
    capacidad: int
    zona: str
    activa: bool
    estado: str                  # LIBRE, OCUPADA, POR_COBRAR o FUERA_DE_SERVICIO
    cuenta_id: int | None
    comensales: int | None
    abierta_en: datetime | None
    total: Decimal
    saldo: Decimal
    pedidos_en_curso: int


class AbrirCuenta(BaseModel):
    comensales: int = Field(default=1, ge=1, le=50)


class CuentaLeer(BaseModel):
    id: int
    mesa_id: int
    mesa: str
    estado: EstadoCuenta
    comensales: int
    abierta_en: datetime
    cerrada_en: datetime | None
    total: Decimal
    pagado: Decimal
    saldo: Decimal
    pedidos: list[PedidoLeer]


class Division(BaseModel):
    saldo: Decimal
    montos: list[Decimal]        # lo que paga cada parte


class DivisionPedida(BaseModel):
    partes: int | None = Field(default=None, ge=2, le=50)
    item_ids: list[int] | None = Field(default=None, min_length=1)

    @model_validator(mode="after")
    def una_forma(self):
        if (self.partes is None) == (self.item_ids is None):
            raise ValueError("Indicá en cuántas partes dividir o qué items paga cada uno")
        return self


class CobroCuenta(BaseModel):
    cuenta: CuentaLeer
    vuelto: Decimal
