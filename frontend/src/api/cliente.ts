import type { EstadoPedido, MetodoPago, Pedido, Producto, Categoria, TipoPedido, Token, Usuario } from "./tipos";

const CLAVE_TOKEN = "restaurante_token";

export const tokenGuardado = {
  leer: () => localStorage.getItem(CLAVE_TOKEN),
  guardar: (token: string) => localStorage.setItem(CLAVE_TOKEN, token),
  borrar: () => localStorage.removeItem(CLAVE_TOKEN),
};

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
  if (!respuesta.ok) {
    let mensaje = `Error ${respuesta.status}`;
    try {
      const cuerpo = await respuesta.json();
      if (typeof cuerpo.detail === "string") mensaje = cuerpo.detail;
      else if (Array.isArray(cuerpo.detail)) mensaje = cuerpo.detail.map((d: { msg: string }) => d.msg).join(". ");
    } catch {
      /* respuesta sin JSON */
    }
    if (respuesta.status === 401 && token) tokenGuardado.borrar();
    throw new ErrorApi(respuesta.status, mensaje);
  }
  return respuesta.json() as Promise<T>;
}

const post = <T>(ruta: string, cuerpo: unknown) => pedir<T>(ruta, { method: "POST", body: JSON.stringify(cuerpo) });

export interface NuevoPedido {
  items: { producto_id: number; cantidad: number; notas: string }[];
  tipo: TipoPedido;
  mesa?: string | null;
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
  editarProducto: (id: number, cambios: Partial<Pick<Producto, "precio" | "disponible" | "nombre" | "descripcion">>) =>
    pedir<Producto>(`/productos/${id}`, { method: "PATCH", body: JSON.stringify(cambios) }),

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
