import type { ButtonHTMLAttributes, ReactNode } from "react";
import type { EstadoPago, EstadoPedido } from "../api/tipos";
import { NOMBRE_ESTADO } from "../utils/formato";

const VARIANTES = {
  primario: "bg-orange-600 text-white hover:bg-orange-700",
  secundario: "bg-white text-stone-800 border border-stone-300 hover:bg-stone-50",
  peligro: "bg-white text-red-700 border border-red-300 hover:bg-red-50",
  exito: "bg-emerald-600 text-white hover:bg-emerald-700",
};

export function Boton({
  variante = "primario",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variante?: keyof typeof VARIANTES }) {
  return (
    <button
      {...props}
      className={`rounded-lg px-3 py-2 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-50 ${VARIANTES[variante]} ${className}`}
    />
  );
}

const COLOR_ESTADO: Record<EstadoPedido, string> = {
  PENDIENTE: "bg-amber-100 text-amber-800",
  CONFIRMADO: "bg-sky-100 text-sky-800",
  EN_PREPARACION: "bg-violet-100 text-violet-800",
  LISTO: "bg-emerald-100 text-emerald-800",
  ENTREGADO: "bg-stone-200 text-stone-700",
  CANCELADO: "bg-red-100 text-red-700",
};

export function EtiquetaEstado({ estado }: { estado: EstadoPedido }) {
  return <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${COLOR_ESTADO[estado]}`}>{NOMBRE_ESTADO[estado]}</span>;
}

export function EtiquetaPago({ estado }: { estado: EstadoPago }) {
  const estilos: Record<EstadoPago, string> = {
    PENDIENTE: "bg-orange-100 text-orange-800",
    PAGADO: "bg-emerald-100 text-emerald-800",
    REEMBOLSADO: "bg-stone-200 text-stone-700",
  };
  const texto: Record<EstadoPago, string> = { PENDIENTE: "Sin pagar", PAGADO: "Pagado", REEMBOLSADO: "Devuelto" };
  return <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${estilos[estado]}`}>{texto[estado]}</span>;
}

export function Columna({ titulo, cantidad, children }: { titulo: string; cantidad: number; children: ReactNode }) {
  return (
    <section className="flex min-h-40 flex-col gap-3 rounded-xl bg-stone-200/60 p-3">
      <h2 className="flex items-center justify-between text-sm font-semibold uppercase tracking-wide text-stone-600">
        {titulo}
        <span className="rounded-full bg-white px-2 text-stone-700">{cantidad}</span>
      </h2>
      {children}
      {cantidad === 0 && <p className="py-6 text-center text-sm text-stone-500">Nada por ahora</p>}
    </section>
  );
}

export function Aviso({ tipo = "error", children }: { tipo?: "error" | "ok"; children: ReactNode }) {
  const estilo = tipo === "error" ? "bg-red-50 text-red-800 border-red-200" : "bg-emerald-50 text-emerald-800 border-emerald-200";
  return <div className={`rounded-lg border px-3 py-2 text-sm ${estilo}`}>{children}</div>;
}
