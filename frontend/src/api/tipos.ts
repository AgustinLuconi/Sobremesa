export type Rol = "CLIENTE" | "RECEPCION" | "COCINA" | "ADMIN";
export type EstadoPedido = "PENDIENTE" | "CONFIRMADO" | "EN_PREPARACION" | "LISTO" | "ENTREGADO" | "CANCELADO";
export type EstadoPago = "PENDIENTE" | "PAGADO" | "REEMBOLSADO";
export type TipoPedido = "MESA" | "PARA_LLEVAR" | "MOSTRADOR";
export type MetodoPago = "EFECTIVO" | "DEBITO" | "CREDITO" | "TRANSFERENCIA" | "MERCADOPAGO";

export interface Usuario {
  id: number;
  nombre: string;
  email: string;
  rol: Rol;
}

export interface Token {
  access_token: string;
  usuario: Usuario;
}

export interface Categoria {
  id: number;
  nombre: string;
  orden: number;
}

export interface Producto {
  id: number;
  nombre: string;
  descripcion: string;
  precio: string;
  disponible: boolean;
  categoria_id: number | null;
}

export interface ItemPedido {
  id: number;
  producto_id: number;
  nombre_producto: string;
  precio_unitario: string;
  cantidad: number;
  notas: string;
}

export interface Pago {
  id: number;
  metodo: MetodoPago;
  monto: string;
  referencia: string | null;
  es_reembolso: boolean;
  creado_en: string;
}

export interface CambioEstado {
  desde: EstadoPedido | null;
  hacia: EstadoPedido;
  usuario_id: number | null;
  creado_en: string;
}

export interface Pedido {
  id: number;
  cliente_id: number | null;
  nombre_cliente: string;
  tipo: TipoPedido;
  mesa: string | null;
  notas: string;
  estado: EstadoPedido;
  estado_pago: EstadoPago;
  total: string;
  pagado: string;
  saldo: string;
  cuenta_id: number | null;
  motivo_cancelacion: string | null;
  creado_en: string;
  actualizado_en: string;
  items: ItemPedido[];
  pagos: Pago[];
  historial: CambioEstado[];
}

export interface ItemCarrito {
  producto: Producto;
  cantidad: number;
  notas: string;
}

export type EventoAdmin =
  | "stock_actualizado"
  | "compras_actualizadas"
  | "gastos_actualizados"
  | "proveedores_actualizados"
  | "usuarios_actualizados";

/** Avisos de caja y mesas: llegan a recepción y al admin */
export type EventoPersonal = "caja_actualizada" | "mesas_actualizadas";

export type EventoTiempoReal =
  | { evento: "conectado"; rol: Rol }
  | { evento: EventoAdmin | EventoPersonal; datos: Record<string, unknown> }
  | { evento: "pong" }
  | { evento: "menu_actualizado" }
  | { evento: "pedido_creado" | "estado_cambiado" | "pago_registrado"; pedido: Pedido; estado_anterior: EstadoPedido | null };

// --- Administración ---
export type UnidadMedida = "UNIDAD" | "KG" | "G" | "LITRO" | "ML";
export type EstadoCompra = "PEDIDA" | "RECIBIDA" | "ANULADA";
export type CategoriaGasto = "ALQUILER" | "SERVICIOS" | "SUELDOS" | "IMPUESTOS" | "MANTENIMIENTO" | "OTROS";

export interface UsuarioAdmin extends Usuario {
  activo: boolean;
  creado_en: string;
}

export interface Proveedor {
  id: number;
  nombre: string;
  cuit: string | null;
  rubro: string;
  telefono: string | null;
  email: string | null;
  direccion: string | null;
  notas: string;
  activo: boolean;
  deuda: string;
}

export interface Insumo {
  id: number;
  nombre: string;
  unidad: UnidadMedida;
  stock_actual: string;
  stock_minimo: string;
  costo_unitario: string;
  proveedor_id: number | null;
  activo: boolean;
  bajo_stock: boolean;
}

export interface Movimiento {
  id: number;
  cantidad: string;
  motivo: string;
  compra_id: number | null;
  creado_en: string;
}

export interface RecetaItem {
  insumo_id: number;
  cantidad: string;
  nombre_insumo: string;
  unidad: UnidadMedida;
}

export interface Compra {
  id: number;
  proveedor_id: number;
  estado: EstadoCompra;
  numero_factura: string | null;
  total: string;
  pagada: boolean;
  fecha_pago: string | null;
  notas: string;
  creado_en: string;
  recibida_en: string | null;
  items: { id: number; insumo_id: number; nombre_insumo: string; cantidad: string; costo_unitario: string }[];
}

export interface Gasto {
  id: number;
  categoria: CategoriaGasto;
  descripcion: string;
  monto: string;
  fecha: string;
  proveedor_id: number | null;
}

export interface Monto {
  nombre: string;
  monto: string;
}

export interface Resumen {
  desde: string;
  hasta: string;
  ingresos: string;
  ingresos_por_metodo: Monto[];
  pedidos_entregados: number;
  pedidos_cancelados: number;
  pedidos_en_curso: number;
  ticket_promedio: string;
  mas_vendidos: { nombre: string; cantidad: number; total: string }[];
  gastos: string;
  gastos_por_categoria: Monto[];
  compras: string;
  resultado: string;
  deuda_proveedores: string;
  insumos_bajo_stock: number;
}

// --- Cocina ---
export interface Umbrales {
  amarillo_min: number;
  rojo_min: number;
}

export interface ReporteCocina {
  pedidos: number;
  umbrales: Umbrales;
  promedio_espera_min: number | null;
  promedio_preparacion_min: number | null;
  promedio_total_min: number | null;
  mediana_total_min: number | null;
  p90_total_min: number | null;
  maximo_total_min: number | null;
  en_amarillo: number;
  en_rojo: number;
  promedio_retiro_min: number | null;
  por_hora: { hora: number; pedidos: number; promedio_min: number }[];
  por_producto: { nombre: string; pedidos: number; promedio_min: number }[];
  mas_lentos: { pedido_id: number; total_min: number; detalle: string }[];
}

// --- Caja ---
export type TipoMovimientoCaja = "RETIRO" | "INGRESO";

export interface EstadoCaja {
  id: number;
  abierta: boolean;
  fondo_inicial: string;
  abierta_en: string;
  abierta_por: string;
  cerrada_en: string | null;
  cerrada_por: string | null;
  cobros_por_metodo: Monto[];
  total_cobrado: string;
  cantidad_cobros: number;
  efectivo_cobrado: string;
  ingresos: string;
  retiros: string;
  efectivo_esperado: string;
  efectivo_contado: string | null;
  diferencia: string | null;
  notas: string;
  movimientos: { id: number; tipo: TipoMovimientoCaja; monto: string; motivo: string; creado_en: string }[];
}

export interface TurnoCaja {
  id: number;
  abierta_en: string;
  cerrada_en: string | null;
  abierta_por: string;
  total_cobrado: string;
  efectivo_esperado: string;
  efectivo_contado: string | null;
  diferencia: string | null;
}

// --- Mermas y costos ---
export type MotivoMerma = "VENCIMIENTO" | "ROTURA" | "PREPARACION" | "DEVOLUCION" | "OTRO";

export interface InsumoSimple {
  id: number;
  nombre: string;
  unidad: UnidadMedida;
  stock_actual: string;
}

export interface Merma {
  id: number;
  insumo_id: number;
  nombre_insumo: string;
  unidad: UnidadMedida;
  cantidad: string;
  motivo: MotivoMerma;
  detalle: string;
  costo: string;
  creado_en: string;
}

export interface FoodCost {
  ventas: string;
  costo_teorico: string;
  costo_real: string;
  diferencia: string;
  food_cost_teorico: number | null;
  food_cost_real: number | null;
  mermas: string;
  mermas_por_motivo: Monto[];
  productos_sin_receta: string[];
  insumos: {
    insumo_id: number;
    nombre: string;
    unidad: UnidadMedida;
    teorico: string;
    real: string;
    diferencia: string;
    costo_teorico: string;
    costo_real: string;
    diferencia_costo: string;
  }[];
}

export type ClasePlato = "ESTRELLA" | "CABALLO" | "ENIGMA" | "PERRO" | "SIN_RECETA" | "SIN_VENTAS";

export interface IngenieriaMenu {
  platos: {
    producto_id: number;
    nombre: string;
    vendidos: number;
    mix: number;
    precio_promedio: string;
    costo: string | null;
    margen_unitario: string | null;
    margen_total: string | null;
    clase: ClasePlato;
    consejo: string;
  }[];
  umbral_popularidad: number;
  margen_promedio: string | null;
  total_vendidos: number;
}

// --- Mesas ---
export type EstadoMesa = "LIBRE" | "OCUPADA" | "POR_COBRAR" | "FUERA_DE_SERVICIO";

export interface Mesa {
  id: number;
  nombre: string;
  capacidad: number;
  zona: string;
  activa: boolean;
  estado: EstadoMesa;
  cuenta_id: number | null;
  comensales: number | null;
  abierta_en: string | null;
  total: string;
  saldo: string;
  pedidos_en_curso: number;
}

export interface Cuenta {
  id: number;
  mesa_id: number;
  mesa: string;
  estado: "ABIERTA" | "POR_COBRAR" | "CERRADA";
  comensales: number;
  abierta_en: string;
  cerrada_en: string | null;
  total: string;
  pagado: string;
  saldo: string;
  pedidos: Pedido[];
}
