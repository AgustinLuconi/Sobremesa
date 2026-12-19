import type {
  CategoriaGasto, Compra, Cuenta, EstadoCaja, EstadoCompra, EstadoPedido, FoodCost, Gasto, IngenieriaMenu, Insumo,
  InsumoSimple, Merma, Mesa, MetodoPago, MotivoMerma, Movimiento, Pedido, Producto, Categoria, Proveedor, RecetaItem,
  ReporteCocina, Resumen, Rol, TipoMovimientoCaja, TipoPedido, Token, TurnoCaja, UnidadMedida, Umbrales, Usuario,
  UsuarioAdmin,
} from "./tipos";

const CLAVE_TOKEN = "restaurante_token";

export const tokenGuardado = {
  leer: () => localStorage.getItem(CLAVE_TOKEN),
  guardar: (token: string) => localStorage.setItem(CLAVE_TOKEN, token),
  borrar: () => localStorage.removeItem(CLAVE_TOKEN),
};

/** Evento que avisa a la app que el token dejó de servir, para volver al login. */
export const EVENTO_SESION_VENCIDA = "sesion-vencida";

export function avisarSesionVencida() {
  tokenGuardado.borrar();
  window.dispatchEvent(new Event(EVENTO_SESION_VENCIDA));
}

export class ErrorApi extends Error {
  constructor(public estado: number, mensaje: string) {
    super(mensaje);
  }
}

async function pedir<T>(ruta: string, opciones: RequestInit = {}): Promise<T> {
  const token = tokenGuardado.leer();
  const respuesta = await fetch(`/api${ruta}`, {
    ...opciones,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...opciones.headers,
    },
  });
  if (respuesta.status === 204) return undefined as T;
  if (!respuesta.ok) {
    let mensaje = `Error ${respuesta.status}`;
    try {
      const cuerpo = await respuesta.json();
      if (typeof cuerpo.detail === "string") mensaje = cuerpo.detail;
      else if (Array.isArray(cuerpo.detail)) mensaje = cuerpo.detail.map((d: { msg: string }) => d.msg).join(". ");
    } catch {
      /* respuesta sin JSON */
    }
    if (respuesta.status === 401 && token) avisarSesionVencida();
    throw new ErrorApi(respuesta.status, mensaje);
  }
  return respuesta.json() as Promise<T>;
}

const post = <T>(ruta: string, cuerpo?: unknown) =>
  pedir<T>(ruta, { method: "POST", body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo) });
const patch = <T>(ruta: string, cuerpo: unknown) => pedir<T>(ruta, { method: "PATCH", body: JSON.stringify(cuerpo) });
const put = <T>(ruta: string, cuerpo: unknown) => pedir<T>(ruta, { method: "PUT", body: JSON.stringify(cuerpo) });

function query(params: Record<string, string | number | boolean | undefined | null>) {
  const q = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => v !== undefined && v !== null && v !== "" && q.set(k, String(v)));
  return q.toString();
}

export interface NuevoPedido {
  items: { producto_id: number; cantidad: number; notas: string }[];
  tipo: TipoPedido;
  mesa?: string | null;
  mesa_id?: number | null;
  notas?: string;
  nombre_cliente?: string;
}

export const api = {
  login: (email: string, password: string) => post<Token>("/auth/login", { email, password }),
  registro: (nombre: string, email: string, password: string) =>
    post<Token>("/auth/registro", { nombre, email, password }),
  yo: () => pedir<Usuario>("/auth/yo"),

  categorias: () => pedir<Categoria[]>("/categorias"),
  productos: (soloDisponibles = false) => pedir<Producto[]>(`/productos?solo_disponibles=${soloDisponibles}`),
  editarProducto: (id: number, cambios: Partial<Omit<Producto, "id">>) => patch<Producto>(`/productos/${id}`, cambios),
  crearProducto: (datos: Omit<Producto, "id">) => post<Producto>("/productos", datos),
  crearCategoria: (nombre: string, orden = 0) => post<Categoria>("/categorias", { nombre, orden }),

  pedidos: (filtros: { activos?: boolean; estados?: EstadoPedido[]; limite?: number } = {}) => {
    const params = new URLSearchParams();
    if (filtros.activos) params.set("activos", "true");
    filtros.estados?.forEach((e) => params.append("estado", e));
    if (filtros.limite) params.set("limite", String(filtros.limite));
    return pedir<Pedido[]>(`/pedidos?${params}`);
  },
  crearPedido: (datos: NuevoPedido) => post<Pedido>("/pedidos", datos),
  cambiarEstado: (id: number, estado: EstadoPedido, motivo?: string) =>
    post<Pedido>(`/pedidos/${id}/estado`, { estado, motivo }),
  cobrar: (id: number, metodo: MetodoPago, monto: string, referencia?: string) =>
    post<{ pedido: Pedido; vuelto: string }>(`/pedidos/${id}/pagos`, { metodo, monto, referencia: referencia || null }),
};

export interface NuevaCompra {
  proveedor_id: number;
  items: { insumo_id: number; cantidad: string; costo_unitario: string }[];
  numero_factura?: string;
  notas?: string;
  recibida?: boolean;
}

export const admin = {
  resumen: (desde?: string, hasta?: string) => pedir<Resumen>(`/admin/resumen?${query({ desde, hasta })}`),

  usuarios: () => pedir<UsuarioAdmin[]>("/admin/usuarios"),
  crearUsuario: (datos: { nombre: string; email: string; password: string; rol: Rol }) =>
    post<UsuarioAdmin>("/admin/usuarios", datos),
  editarUsuario: (id: number, cambios: Partial<{ nombre: string; rol: Rol; activo: boolean; password: string }>) =>
    patch<UsuarioAdmin>(`/admin/usuarios/${id}`, cambios),

  proveedores: () => pedir<Proveedor[]>("/admin/proveedores"),
  crearProveedor: (datos: Partial<Proveedor> & { nombre: string }) => post<Proveedor>("/admin/proveedores", datos),
  editarProveedor: (id: number, cambios: Partial<Proveedor>) => patch<Proveedor>(`/admin/proveedores/${id}`, cambios),

  insumos: () => pedir<Insumo[]>("/admin/insumos"),
  crearInsumo: (datos: { nombre: string; unidad: UnidadMedida; stock_actual: string; stock_minimo: string; costo_unitario: string; proveedor_id: number | null }) =>
    post<Insumo>("/admin/insumos", datos),
  editarInsumo: (id: number, cambios: Partial<Insumo>) => patch<Insumo>(`/admin/insumos/${id}`, cambios),
  ajustarStock: (id: number, cantidad: string, motivo: string) => post<Insumo>(`/admin/insumos/${id}/ajuste`, { cantidad, motivo }),
  movimientos: (id: number) => pedir<Movimiento[]>(`/admin/insumos/${id}/movimientos`),

  receta: (productoId: number) => pedir<RecetaItem[]>(`/admin/productos/${productoId}/receta`),
  guardarReceta: (productoId: number, items: { insumo_id: number; cantidad: string }[]) =>
    put<RecetaItem[]>(`/admin/productos/${productoId}/receta`, items),

  compras: (filtros: { estado?: EstadoCompra; pagada?: boolean } = {}) => pedir<Compra[]>(`/admin/compras?${query(filtros)}`),
  crearCompra: (datos: NuevaCompra) => post<Compra>("/admin/compras", datos),
  recibirCompra: (id: number) => post<Compra>(`/admin/compras/${id}/recibir`),
  anularCompra: (id: number) => post<Compra>(`/admin/compras/${id}/anular`),
  pagarCompra: (id: number) => post<Compra>(`/admin/compras/${id}/pagar`),

  gastos: (desde?: string, hasta?: string) => pedir<Gasto[]>(`/admin/gastos?${query({ desde, hasta })}`),
  crearGasto: (datos: { categoria: CategoriaGasto; descripcion: string; monto: string; fecha?: string; proveedor_id?: number | null }) =>
    post<Gasto>("/admin/gastos", datos),
  borrarGasto: (id: number) => pedir<void>(`/admin/gastos/${id}`, { method: "DELETE" }),
};

/** Caja, mesas, mermas y cocina: lo usa el personal (recepción, cocina y admin) */
export const operacion = {
  umbrales: () => pedir<Umbrales>("/cocina/umbrales"),

  cajaActual: () => pedir<EstadoCaja | null>("/caja/actual"),
  abrirCaja: (fondo_inicial: string) => post<EstadoCaja>("/caja/abrir", { fondo_inicial }),
  movimientoCaja: (tipo: TipoMovimientoCaja, monto: string, motivo: string) =>
    post<EstadoCaja>("/caja/movimientos", { tipo, monto, motivo }),
  cerrarCaja: (efectivo_contado: string, notas: string) => post<EstadoCaja>("/caja/cerrar", { efectivo_contado, notas }),
  turnos: () => pedir<TurnoCaja[]>("/caja/turnos"),
  turno: (id: number) => pedir<EstadoCaja>(`/caja/turnos/${id}`),

  insumosMerma: () => pedir<InsumoSimple[]>("/mermas/insumos"),
  registrarMerma: (datos: { insumo_id: number; cantidad: string; motivo: MotivoMerma; detalle: string }) =>
    post<Merma>("/mermas", datos),
  mermas: () => pedir<Merma[]>("/mermas"),

  mesas: () => pedir<Mesa[]>("/mesas"),
  crearMesa: (datos: { nombre: string; capacidad: number; zona: string }) => post<Mesa>("/mesas", datos),
  editarMesa: (id: number, cambios: Partial<{ nombre: string; capacidad: number; zona: string; activa: boolean }>) =>
    patch<Mesa>(`/mesas/${id}`, cambios),
  abrirMesa: (id: number, comensales: number) => post<Cuenta>(`/mesas/${id}/abrir`, { comensales }),
  cuenta: (id: number) => pedir<Cuenta>(`/cuentas/${id}`),
  pedirCuenta: (id: number) => post<Cuenta>(`/cuentas/${id}/pedir`),
  dividir: (id: number, forma: { partes: number } | { item_ids: number[] }) =>
    post<{ saldo: string; montos: string[] }>(`/cuentas/${id}/division`, forma),
  cobrarCuenta: (id: number, metodo: MetodoPago, monto: string, referencia?: string) =>
    post<{ cuenta: Cuenta; vuelto: string }>(`/cuentas/${id}/pagos`, { metodo, monto, referencia: referencia || null }),
  cerrarCuenta: (id: number) => post<Cuenta>(`/cuentas/${id}/cerrar`),
};

export const reportes = {
  cocina: (desde?: string, hasta?: string) => pedir<ReporteCocina>(`/admin/reportes/cocina?${query({ desde, hasta })}`),
  foodCost: (desde?: string, hasta?: string) => pedir<FoodCost>(`/admin/reportes/food-cost?${query({ desde, hasta })}`),
  menu: (desde?: string, hasta?: string) => pedir<IngenieriaMenu>(`/admin/reportes/menu?${query({ desde, hasta })}`),
};
