import type { ReactNode } from "react";
import type { Pedido } from "../api/tipos";
import { hace, hora, NOMBRE_TIPO, plata } from "../utils/formato";
import { EtiquetaEstado, EtiquetaPago } from "./ui";

interface Props {
  pedido: Pedido;
  acciones?: ReactNode;
  mostrarPrecios?: boolean;
  mostrarPago?: boolean;
  destacado?: boolean;
  /** Semáforo de cocina: minutos desde que entró a cocina y color según la demora */
  demora?: { minutos: number; color: "verde" | "amarillo" | "rojo" };
}

const ESTILO_DEMORA = {
  verde: { borde: "", etiqueta: "bg-emerald-100 text-emerald-800" },
  amarillo: { borde: "ring-2 ring-amber-400 bg-amber-50", etiqueta: "bg-amber-200 text-amber-900" },
  rojo: { borde: "ring-2 ring-red-500 bg-red-50", etiqueta: "bg-red-600 text-white" },
};

export function TarjetaPedido({ pedido, acciones, mostrarPrecios = true, mostrarPago = true, destacado, demora }: Props) {
  const anillo = demora && demora.color !== "verde"
    ? ESTILO_DEMORA[demora.color].borde
    : destacado ? "ring-2 ring-orange-400" : "ring-stone-200";
  return (
    <article className={`rounded-xl bg-white p-4 shadow-sm ring-1 ${anillo}`}>
      <header className="mb-2 flex items-start justify-between gap-2">
        <div>
          <p className="text-lg font-bold">#{pedido.id}</p>
          <p className="text-sm text-stone-600">
            {pedido.nombre_cliente} · {NOMBRE_TIPO[pedido.tipo]}
            {pedido.mesa ? ` ${pedido.mesa}` : ""}
          </p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <EtiquetaEstado estado={pedido.estado} />
          {demora && (
            <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${ESTILO_DEMORA[demora.color].etiqueta}`}
              title="Minutos desde que entró a cocina">
              ⏱ {demora.minutos} min
            </span>
          )}
          {mostrarPago && <EtiquetaPago estado={pedido.estado_pago} />}
        </div>
      </header>

      <ul className="space-y-1 text-sm">
        {pedido.items.map((item) => (
          <li key={item.id} className="flex justify-between gap-2">
            <span>
              <strong>{item.cantidad}×</strong> {item.nombre_producto}
              {item.notas && <span className="block pl-5 text-xs text-orange-700">→ {item.notas}</span>}
            </span>
            {mostrarPrecios && <span className="text-stone-600">{plata(Number(item.precio_unitario) * item.cantidad)}</span>}
          </li>
        ))}
      </ul>

      {pedido.notas && <p className="mt-2 rounded bg-amber-50 px-2 py-1 text-sm text-amber-900">📝 {pedido.notas}</p>}
      {pedido.motivo_cancelacion && (
        <p className="mt-2 rounded bg-red-50 px-2 py-1 text-sm text-red-800">Motivo: {pedido.motivo_cancelacion}</p>
      )}

      <footer className="mt-3 flex items-center justify-between text-xs text-stone-500">
        <span title={hora(pedido.creado_en)}>
          {hora(pedido.creado_en)} · {hace(pedido.creado_en)}
        </span>
        {mostrarPrecios && (
          <span className="text-sm font-semibold text-stone-800">
            {plata(pedido.total)}
            {Number(pedido.saldo) > 0 && Number(pedido.pagado) > 0 && (
              <span className="ml-1 font-normal text-orange-700">(falta {plata(pedido.saldo)})</span>
            )}
          </span>
        )}
      </footer>

      {acciones && <div className="mt-3 flex flex-wrap gap-2">{acciones}</div>}
    </article>
  );
}
