import type { ReactNode } from "react";
import type { Pedido } from "../api/tipos";
import { hace, hora, NOMBRE_TIPO, plata } from "../utils/formato";
import { EtiquetaEstado, EtiquetaPago } from "./ui";

export type ColorDemora = "verde" | "amarillo" | "rojo";

interface Props {
  pedido: Pedido;
  acciones?: ReactNode;
  mostrarPrecios?: boolean;
  mostrarPago?: boolean;
  /** Oculta la etiqueta de estado cuando la columna ya lo dice */
  mostrarEstado?: boolean;
  destacado?: boolean;
  /** Semáforo de cocina: minutos desde que entró a cocina y color según la demora */
  demora?: { minutos: number; color: ColorDemora };
  /** "cocina": tarjeta con letra grande para leer de lejos */
  variante?: "normal" | "cocina";
}

const DEMORA = {
  normal: {
    verde: { borde: "", chip: "bg-emerald-100 dark:bg-emerald-400/15 text-emerald-900 dark:text-emerald-200", texto: "A tiempo" },
    amarillo: { borde: "ring-2 ring-amber-400", chip: "bg-amber-200 dark:bg-amber-400/25 text-amber-950 dark:text-amber-100", texto: "Demorado" },
    rojo: { borde: "ring-2 ring-red-500", chip: "bg-red-600 text-white", texto: "Atrasado" },
  },
  cocina: {
    verde: { borde: "border-t-emerald-500", chip: "bg-emerald-100 text-emerald-900 dark:bg-emerald-500/15 dark:text-emerald-300", texto: "A tiempo" },
    amarillo: { borde: "border-t-amber-400", chip: "bg-amber-400 text-amber-950", texto: "Demorado" },
    rojo: { borde: "border-t-red-500", chip: "bg-red-600 text-white", texto: "Atrasado" },
  },
} as const;

function Lugar({ pedido }: { pedido: Pedido }) {
  return (
    <>
      {NOMBRE_TIPO[pedido.tipo]}
      {pedido.mesa ? ` ${pedido.mesa}` : ""}
    </>
  );
}

export function TarjetaPedido({
  pedido,
  acciones,
  mostrarPrecios = true,
  mostrarPago = true,
  mostrarEstado = true,
  destacado,
  demora,
  variante = "normal",
}: Props) {
  if (variante === "cocina") return <TarjetaCocina pedido={pedido} acciones={acciones} destacado={destacado} demora={demora} />;

  const anillo = demora && demora.color !== "verde" ? DEMORA.normal[demora.color].borde : destacado ? "ring-2 ring-brasa-400" : "ring-1 ring-stone-900/[0.07] dark:ring-white/[0.08]";

  return (
    <article aria-label={`Pedido ${pedido.id}`} className={`cifras rounded-2xl bg-white dark:bg-carbon-800 p-4 shadow-tarjeta ${anillo}`}>
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xl font-bold leading-none tracking-tight">#{pedido.id}</p>
          <p className="mt-1 truncate text-sm text-stone-600 dark:text-stone-300">
            {pedido.nombre_cliente} · <Lugar pedido={pedido} />
          </p>
        </div>
        <div className="flex flex-col items-end gap-1">
          {mostrarEstado && <EtiquetaEstado estado={pedido.estado} />}
          {demora && (
            <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${DEMORA.normal[demora.color].chip}`} title="Minutos desde que entró a cocina">
              {demora.minutos} min
            </span>
          )}
          {mostrarPago && <EtiquetaPago estado={pedido.estado_pago} />}
        </div>
      </header>

      <ul className="mt-3 space-y-1.5 border-t border-stone-100 dark:border-white/[0.07] pt-3 text-sm">
        {pedido.items.map((item) => (
          <li key={item.id} className="flex justify-between gap-2">
            <span>
              <strong className="font-semibold">{item.cantidad}×</strong> {item.nombre_producto}
              {item.notas && <span className="block pl-5 text-xs font-medium text-brasa-700 dark:text-brasa-300">↳ {item.notas}</span>}
            </span>
            {mostrarPrecios && <span className="whitespace-nowrap text-stone-500 dark:text-stone-400">{plata(Number(item.precio_unitario) * item.cantidad)}</span>}
          </li>
        ))}
      </ul>

      {pedido.notas && <p className="mt-3 rounded-lg bg-amber-50 dark:bg-amber-400/10 px-2.5 py-1.5 text-sm text-amber-950 dark:text-amber-100 ring-1 ring-inset ring-amber-200 dark:ring-amber-400/25">Nota: {pedido.notas}</p>}
      {pedido.motivo_cancelacion && (
        <p className="mt-3 rounded-lg bg-red-50 dark:bg-red-400/10 px-2.5 py-1.5 text-sm text-red-900 dark:text-red-200">Motivo: {pedido.motivo_cancelacion}</p>
      )}

      <footer className="mt-3 flex items-center justify-between gap-2 text-xs text-stone-500 dark:text-stone-400">
        <time dateTime={pedido.creado_en}>
          {hora(pedido.creado_en)} · {hace(pedido.creado_en)}
        </time>
        {mostrarPrecios && (
          <span className="text-right text-base font-bold text-tinta dark:text-stone-100">
            {plata(pedido.total)}
            {Number(pedido.saldo) > 0 && Number(pedido.pagado) > 0 && (
              <span className="block text-xs font-medium text-orange-700 dark:text-orange-300">falta {plata(pedido.saldo)}</span>
            )}
          </span>
        )}
      </footer>

      {acciones && <div className="mt-3 flex flex-wrap gap-2">{acciones}</div>}
    </article>
  );
}

/** Tarjeta para la pantalla de cocina: números y platos grandes y el semáforo arriba. */
function TarjetaCocina({ pedido, acciones, destacado, demora }: Pick<Props, "pedido" | "acciones" | "destacado" | "demora">) {
  const estilo = demora ? DEMORA.cocina[demora.color] : null;
  return (
    <article
      aria-label={`Pedido ${pedido.id}${demora ? `, ${demora.minutos} minutos, ${estilo!.texto.toLowerCase()}` : ""}`}
      className={`cifras rounded-2xl border-t-4 bg-white p-4 text-tinta shadow-tarjeta ring-1 ring-stone-900/[0.07] dark:bg-carbon-800 dark:text-stone-100 dark:ring-white/5 ${estilo?.borde ?? "border-t-stone-300 dark:border-t-carbon-600"} ${destacado ? "animar-latido" : ""}`}
    >
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-3xl font-black leading-none tracking-tight">#{pedido.id}</p>
          <p className="mt-1.5 text-base font-medium leading-snug text-stone-700 dark:text-stone-300">
            <Lugar pedido={pedido} />
            {pedido.nombre_cliente && <span className="text-stone-500 dark:text-stone-400"> · {pedido.nombre_cliente}</span>}
          </p>
        </div>
        {demora && estilo && (
          <div className={`shrink-0 rounded-xl px-2.5 py-1 text-center ${estilo.chip}`}>
            <span className="block text-2xl font-black leading-none">{demora.minutos}</span>
            <span className="block text-[11px] font-bold uppercase tracking-wide">min · {estilo.texto}</span>
          </div>
        )}
      </header>

      <ul className="mt-3 space-y-2 border-t border-stone-200 pt-3 dark:border-white/10">
        {pedido.items.map((item) => (
          <li key={item.id} className="flex gap-3 text-lg leading-snug">
            <span className="flex h-8 min-w-8 items-center justify-center rounded-lg bg-stone-100 px-1.5 text-lg font-black dark:bg-white/10">{item.cantidad}</span>
            <span className="pt-0.5">
              <span className="font-semibold">{item.nombre_producto}</span>
              {item.notas && <span className="mt-0.5 block text-base font-bold text-amber-800 dark:text-amber-300">↳ {item.notas}</span>}
            </span>
          </li>
        ))}
      </ul>

      {pedido.notas && (
        <p className="mt-3 rounded-lg bg-amber-300 px-3 py-2 text-base font-bold text-amber-950">Nota: {pedido.notas}</p>
      )}

      <p className="mt-3 text-xs text-stone-500 dark:text-stone-400">
        Entró <time dateTime={pedido.creado_en}>{hora(pedido.creado_en)}</time>
      </p>

      {acciones && <div className="mt-3 flex flex-wrap gap-2">{acciones}</div>}
    </article>
  );
}
