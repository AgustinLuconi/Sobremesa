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

export type EventoTiempoReal =
  | { evento: "conectado"; rol: Rol }
  | { evento: EventoAdmin; datos: Record<string, unknown> }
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
