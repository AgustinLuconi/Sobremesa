export type Rol = "CLIENTE" | "RECEPCION" | "COCINA";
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

export type EventoTiempoReal =
  | { evento: "conectado"; rol: Rol }
  | { evento: "pong" }
  | { evento: "menu_actualizado" }
  | { evento: "pedido_creado" | "estado_cambiado" | "pago_registrado"; pedido: Pedido; estado_anterior: EstadoPedido | null };
