import type { EstadoPedido, MetodoPago, TipoPedido } from "../api/tipos";

const pesos = new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" });

export const plata = (valor: string | number) => pesos.format(Number(valor));

export const hora = (iso: string) =>
  new Date(fechaUtc(iso)).toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" });

/** El backend puede mandar fechas sin zona; son UTC. */
export const fechaUtc = (iso: string) => (/[zZ]|[+-]\d\d:\d\d$/.test(iso) ? iso : `${iso}Z`);

export function hace(iso: string, ahora = Date.now()) {
  const minutos = Math.max(0, Math.floor((ahora - new Date(fechaUtc(iso)).getTime()) / 60000));
  if (minutos < 1) return "recién";
  if (minutos < 60) return `hace ${minutos} min`;
  return `hace ${Math.floor(minutos / 60)} h ${minutos % 60} min`;
}

export const NOMBRE_ESTADO: Record<EstadoPedido, string> = {
  PENDIENTE: "Por aceptar",
  CONFIRMADO: "En cocina",
  EN_PREPARACION: "Preparando",
  LISTO: "Listo",
  ENTREGADO: "Entregado",
  CANCELADO: "Cancelado",
};

export const NOMBRE_TIPO: Record<TipoPedido, string> = {
  MESA: "Mesa",
  PARA_LLEVAR: "Para llevar",
  MOSTRADOR: "Mostrador",
};

export const NOMBRE_METODO: Record<MetodoPago, string> = {
  EFECTIVO: "Efectivo",
  DEBITO: "Débito",
  CREDITO: "Crédito",
  TRANSFERENCIA: "Transferencia",
  MERCADOPAGO: "MercadoPago",
};

let audio: AudioContext | null = null;

/** Un "ding" corto para avisar que llegó algo nuevo. Usa un solo AudioContext (el navegador limita cuántos hay). */
export function sonar() {
  try {
    audio ??= new AudioContext();
    const ctx = audio;
    if (ctx.state === "suspended") void ctx.resume();
    const osc = ctx.createOscillator();
    const vol = ctx.createGain();
    osc.frequency.value = 880;
    vol.gain.setValueAtTime(0.2, ctx.currentTime);
    vol.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4);
    osc.connect(vol).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.4);
  } catch {
    /* el navegador no deja reproducir sonido todavía */
  }
}

export const NOMBRE_UNIDAD = { UNIDAD: "u.", KG: "kg", G: "g", LITRO: "l", ML: "ml" } as const;

export const NOMBRE_CATEGORIA_GASTO = {
  ALQUILER: "Alquiler",
  SERVICIOS: "Servicios",
  SUELDOS: "Sueldos",
  IMPUESTOS: "Impuestos",
  MANTENIMIENTO: "Mantenimiento",
  OTROS: "Otros",
} as const;

/** Cantidad sin ceros de más: "4.000" → "4", "0.250" → "0,25" */
export const numero = (valor: string | number) =>
  Number(valor).toLocaleString("es-AR", { maximumFractionDigits: 3 });

export const fecha = (iso: string) =>
  new Date(fechaUtc(iso)).toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit", year: "numeric" });

/** Hoy en formato AAAA-MM-DD según la hora local del navegador */
export function hoyIso(desplazamientoDias = 0) {
  const d = new Date();
  d.setDate(d.getDate() + desplazamientoDias);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export const primerDiaDelMes = () => `${hoyIso().slice(0, 8)}01`;

export const NOMBRE_MOTIVO_MERMA = {
  VENCIMIENTO: "Vencimiento",
  ROTURA: "Rotura o caída",
  PREPARACION: "Error de preparación",
  DEVOLUCION: "Devolución del cliente",
  OTRO: "Otro",
} as const;

/** "12,5 min" o "1 h 5 min" */
export function minutos(valor: number | null | undefined) {
  if (valor === null || valor === undefined) return "—";
  if (valor < 60) return `${valor.toLocaleString("es-AR", { maximumFractionDigits: 1 })} min`;
  return `${Math.floor(valor / 60)} h ${Math.round(valor % 60)} min`;
}

/** Minutos enteros desde un momento hasta ahora */
export const minutosDesde = (iso: string, ahora = Date.now()) =>
  Math.max(0, Math.floor((ahora - new Date(fechaUtc(iso)).getTime()) / 60000));

/** Los navegadores solo dejan sonar después de que la persona toca la pantalla: se prepara el audio en el primer toque. */
export function prepararSonido() {
  const activar = () => {
    try {
      audio ??= new AudioContext();
      void audio.resume();
    } catch {
      /* sin audio */
    }
  };
  window.addEventListener("pointerdown", activar, { once: true });
  window.addEventListener("keydown", activar, { once: true });
}
