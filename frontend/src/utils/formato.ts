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

/** Un "ding" corto para avisar que llegó algo nuevo. */
export function sonar() {
  try {
    const ctx = new AudioContext();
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
