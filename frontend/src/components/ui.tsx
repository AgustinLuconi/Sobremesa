import { useEffect, useId, useRef, type ComponentProps, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { EstadoPago, EstadoPedido } from "../api/tipos";
import { NOMBRE_ESTADO } from "../utils/formato";

/* ---------- Botones ---------- */

const VARIANTES = {
  primario: "bg-brasa-600 text-white shadow-sm hover:bg-brasa-700 active:bg-brasa-800",
  secundario: "bg-white dark:bg-carbon-800 text-tinta dark:text-stone-100 ring-1 ring-inset ring-stone-300 dark:ring-carbon-600 hover:bg-stone-50 dark:hover:bg-white/[0.03] active:bg-stone-100 dark:active:bg-carbon-700",
  peligro: "bg-white dark:bg-carbon-800 text-red-700 dark:text-red-300 ring-1 ring-inset ring-red-300 dark:ring-red-400/40 hover:bg-red-50 dark:hover:bg-red-400/10 active:bg-red-100 dark:active:bg-red-400/15",
  exito: "bg-emerald-700 text-white shadow-sm hover:bg-emerald-800 active:bg-emerald-900",
  fantasma: "text-stone-600 dark:text-stone-300 hover:bg-stone-900/5 dark:hover:bg-white/5 hover:text-tinta dark:hover:text-stone-100",
};

const TAMANOS = {
  sm: "min-h-8 px-2.5 text-xs gap-1",
  md: "min-h-10 px-3.5 text-sm gap-1.5",
  lg: "min-h-12 px-5 text-base gap-2",
};

type PropsBoton = ComponentProps<"button"> & {
  variante?: keyof typeof VARIANTES;
  tamano?: keyof typeof TAMANOS;
};

/** Botón de la app. Por defecto es type="button" para que no mande formularios sin querer. */
export function Boton({ variante = "primario", tamano = "md", className = "", type = "button", ...props }: PropsBoton) {
  return (
    <button
      type={type}
      {...props}
      className={`inline-flex items-center justify-center rounded-lg font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${TAMANOS[tamano]} ${VARIANTES[variante]} ${className}`}
    />
  );
}

/* ---------- Etiquetas de estado ---------- */

const COLOR_ESTADO: Record<EstadoPedido, string> = {
  PENDIENTE: "bg-amber-100 dark:bg-amber-400/15 text-amber-900 dark:text-amber-200 [--punto:var(--color-amber-500)]",
  CONFIRMADO: "bg-sky-100 dark:bg-sky-400/15 text-sky-900 dark:text-sky-200 [--punto:var(--color-sky-500)]",
  EN_PREPARACION: "bg-violet-100 dark:bg-violet-400/15 text-violet-900 dark:text-violet-200 [--punto:var(--color-violet-500)]",
  LISTO: "bg-emerald-100 dark:bg-emerald-400/15 text-emerald-900 dark:text-emerald-200 [--punto:var(--color-emerald-600)]",
  ENTREGADO: "bg-stone-200 dark:bg-carbon-700 text-stone-700 dark:text-stone-300 [--punto:var(--color-stone-500)]",
  CANCELADO: "bg-red-100 dark:bg-red-400/15 text-red-800 dark:text-red-200 [--punto:var(--color-red-500)]",
};

function Chip({ clase, children }: { clase: string; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${clase}`}>
      <span aria-hidden className="size-1.5 rounded-full bg-(--punto)" />
      {children}
    </span>
  );
}

export function EtiquetaEstado({ estado }: { estado: EstadoPedido }) {
  return <Chip clase={COLOR_ESTADO[estado]}>{NOMBRE_ESTADO[estado]}</Chip>;
}

const ESTILO_PAGO: Record<EstadoPago, { clase: string; texto: string }> = {
  PENDIENTE: { clase: "bg-orange-100 dark:bg-orange-400/15 text-orange-900 dark:text-orange-200 [--punto:var(--color-orange-500)]", texto: "Sin pagar" },
  PAGADO: { clase: "bg-emerald-100 dark:bg-emerald-400/15 text-emerald-900 dark:text-emerald-200 [--punto:var(--color-emerald-600)]", texto: "Pagado" },
  REEMBOLSADO: { clase: "bg-stone-200 dark:bg-carbon-700 text-stone-700 dark:text-stone-300 [--punto:var(--color-stone-500)]", texto: "Devuelto" },
};

export function EtiquetaPago({ estado }: { estado: EstadoPago }) {
  return <Chip clase={ESTILO_PAGO[estado].clase}>{ESTILO_PAGO[estado].texto}</Chip>;
}

/* ---------- Tablero en columnas ---------- */

export function Columna({
  titulo,
  cantidad,
  children,
  vacio = "Nada por ahora",
  className = "",
}: {
  titulo: string;
  cantidad: number;
  children: ReactNode;
  vacio?: string;
  className?: string;
}) {
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      className={`flex min-h-40 flex-col gap-3 rounded-2xl bg-stone-900/[0.04] p-3 text-stone-600 dark:bg-white/[0.04] dark:text-stone-300 ${className}`}
    >
      <h2 id={id} className="flex items-center justify-between px-1 text-xs font-bold uppercase tracking-wider">
        {titulo}
        <span className="cifras min-w-7 rounded-full bg-white px-2 py-0.5 text-center text-sm text-tinta shadow-sm dark:bg-carbon-700 dark:text-stone-100">{cantidad}</span>
      </h2>
      {children}
      {cantidad === 0 && (
        <p className="rounded-xl border border-dashed border-stone-300 py-8 text-center text-sm text-stone-500 dark:border-white/15 dark:text-stone-400">
          {vacio}
        </p>
      )}
    </section>
  );
}

/* ---------- Avisos ---------- */

const ESTILO_AVISO = {
  error: "bg-red-50 dark:bg-red-400/10 text-red-900 dark:text-red-200 ring-red-200 dark:ring-red-400/25",
  alerta: "bg-amber-50 dark:bg-amber-400/10 text-amber-950 dark:text-amber-100 ring-amber-300 dark:ring-amber-400/40",
  ok: "bg-emerald-50 dark:bg-emerald-400/10 text-emerald-900 dark:text-emerald-200 ring-emerald-200 dark:ring-emerald-400/25",
  info: "bg-sky-50 dark:bg-sky-400/10 text-sky-950 dark:text-sky-100 ring-sky-200 dark:ring-sky-400/25",
};

/** Mensaje en línea. Los errores se anuncian a lectores de pantalla en el momento. */
export function Aviso({
  tipo = "error",
  children,
  alCerrar,
}: {
  tipo?: keyof typeof ESTILO_AVISO;
  children: ReactNode;
  alCerrar?: () => void;
}) {
  return (
    <div
      role={tipo === "error" ? "alert" : "status"}
      className={`flex items-start gap-3 rounded-xl px-3.5 py-2.5 text-sm ring-1 ring-inset ${ESTILO_AVISO[tipo]}`}
    >
      <div className="flex-1">{children}</div>
      {alCerrar && (
        <button type="button" onClick={alCerrar} aria-label="Cerrar aviso" className="-m-1 rounded p-1 opacity-60 hover:opacity-100">
          <IconoCerrar />
        </button>
      )}
    </div>
  );
}

/* ---------- Formularios ---------- */

export const campo =
  "block w-full min-h-10 rounded-lg border-0 bg-white dark:bg-carbon-900 px-3 py-2 text-sm text-tinta dark:text-stone-100 shadow-sm ring-1 ring-inset ring-stone-300 dark:ring-carbon-600 placeholder:text-stone-400 dark:placeholder:text-stone-500 focus:ring-2 focus:ring-brasa-500 focus:outline-none disabled:bg-stone-100 dark:disabled:bg-carbon-700";

/** Campo chico para editar dentro de una tabla. */
export const campoChico =
  "min-h-9 rounded-lg border-0 bg-white dark:bg-carbon-900 px-2 py-1 text-sm text-tinta dark:text-stone-100 ring-1 ring-inset ring-stone-300 dark:ring-carbon-600 focus:ring-2 focus:ring-brasa-500 focus:outline-none disabled:bg-stone-100 dark:disabled:bg-carbon-700 disabled:text-stone-500 dark:disabled:text-stone-400";

/** Interruptor de sí/no (disponible, activo). Se anuncia como interruptor a lectores de pantalla. */
export function Interruptor({ activo, alCambiar, etiqueta, textoSi, textoNo, disabled }: {
  activo: boolean;
  alCambiar: (valor: boolean) => void;
  etiqueta: string;
  textoSi: string;
  textoNo: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={activo}
      aria-label={etiqueta}
      disabled={disabled}
      onClick={() => alCambiar(!activo)}
      className="inline-flex items-center gap-2 rounded-lg py-1 text-sm font-medium disabled:opacity-50"
    >
      <span className={`relative inline-flex h-6 w-10 shrink-0 rounded-full transition-colors ${activo ? "bg-emerald-600" : "bg-stone-300 dark:bg-carbon-600"}`}>
        <span className={`absolute top-0.5 size-5 rounded-full bg-white shadow transition-transform dark:bg-stone-100 ${activo ? "translate-x-[18px]" : "translate-x-0.5"}`} />
      </span>
      <span className={activo ? "text-emerald-800 dark:text-emerald-200" : "text-stone-500 dark:text-stone-400"}>{activo ? textoSi : textoNo}</span>
    </button>
  );
}

/** Etiqueta visible arriba de un campo. Siempre que se pueda, mejor que un placeholder solo. */
export function Campo({ etiqueta, ayuda, children, className = "" }: { etiqueta: string; ayuda?: string; children: ReactNode; className?: string }) {
  return (
    <label className={`block space-y-1 ${className}`}>
      <span className="text-sm font-medium text-stone-700 dark:text-stone-300">{etiqueta}</span>
      {children}
      {ayuda && <span className="block text-xs text-stone-500 dark:text-stone-400">{ayuda}</span>}
    </label>
  );
}

/* ---------- Superficies ---------- */

export function Tarjeta({ titulo, children, className = "", accion }: { titulo?: string; children: ReactNode; className?: string; accion?: ReactNode }) {
  return (
    <section className={`rounded-2xl bg-white dark:bg-carbon-800 p-4 shadow-tarjeta ring-1 ring-stone-900/[0.07] dark:ring-white/[0.08] sm:p-5 ${className}`}>
      {(titulo || accion) && (
        <div className="mb-3 flex items-center justify-between gap-2">
          {titulo && <h3 className="font-semibold">{titulo}</h3>}
          {accion}
        </div>
      )}
      {children}
    </section>
  );
}

export function Dato({ titulo, valor, tono = "normal" }: { titulo: string; valor: ReactNode; tono?: "normal" | "bien" | "mal" | "alerta" }) {
  const color = { normal: "text-tinta dark:text-stone-100", bien: "text-emerald-700 dark:text-emerald-300", mal: "text-red-700 dark:text-red-300", alerta: "text-orange-700 dark:text-orange-300" }[tono];
  return (
    <div className="rounded-2xl bg-white dark:bg-carbon-800 p-4 shadow-tarjeta ring-1 ring-stone-900/[0.07] dark:ring-white/[0.08]">
      <p className="text-xs font-medium uppercase tracking-wider text-stone-500 dark:text-stone-400">{titulo}</p>
      <p className={`cifras mt-1.5 text-2xl font-bold tracking-tight ${color}`}>{valor}</p>
    </div>
  );
}

export function Tabla({ encabezados, children }: { encabezados: string[]; children: ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-2xl bg-white dark:bg-carbon-800 shadow-tarjeta ring-1 ring-stone-900/[0.07] dark:ring-white/[0.08]">
      <table className="cifras w-full text-sm">
        <thead className="bg-stone-50 dark:bg-white/[0.03] text-left text-xs uppercase tracking-wider text-stone-500 dark:text-stone-400">
          <tr>
            {encabezados.map((e) => (
              <th key={e} scope="col" className="whitespace-nowrap px-3 py-2.5 font-semibold">
                {e}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="[&>tr]:border-t [&>tr]:border-stone-100 dark:[&>tr]:border-white/[0.07] [&>tr:hover]:bg-stone-50/60 dark:[&>tr:hover]:bg-white/[0.03]">{children}</tbody>
      </table>
    </div>
  );
}

/* ---------- Pestañas ---------- */

interface Pestana<T extends string> {
  valor: T;
  texto: string;
  /** Número chico al lado del texto (pedidos activos, etc.) */
  contador?: number;
  /** Punto de alerta (caja cerrada, stock bajo) */
  alerta?: boolean;
}

/** Fila de pestañas. En celular se desliza de costado en vez de partirse en varias filas. */
export function Pestanas<T extends string>({
  pestanas,
  activa,
  alCambiar,
  etiqueta,
}: {
  pestanas: Pestana<T>[];
  activa: T;
  alCambiar: (valor: T) => void;
  etiqueta: string;
}) {
  return (
    <nav aria-label={etiqueta} className="-mx-4 mb-5 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0">
      <div className="inline-flex min-w-max gap-1 rounded-xl bg-stone-900/[0.05] dark:bg-white/[0.06] p-1">
        {pestanas.map((p) => {
          const elegida = p.valor === activa;
          return (
            <button
              key={p.valor}
              type="button"
              aria-current={elegida ? "page" : undefined}
              onClick={() => alCambiar(p.valor)}
              className={`relative inline-flex min-h-9 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-sm font-semibold transition-colors ${
                elegida ? "bg-white dark:bg-carbon-700 text-tinta dark:text-stone-100 shadow-sm" : "text-stone-600 dark:text-stone-300 hover:text-tinta dark:hover:text-stone-100"
              }`}
            >
              {p.texto}
              {p.contador !== undefined && p.contador > 0 && (
                <span className={`cifras rounded-full px-1.5 text-xs ${elegida ? "bg-brasa-600 text-white" : "bg-stone-900/10 dark:bg-white/10"}`}>{p.contador}</span>
              )}
              {p.alerta && <span aria-hidden className="size-2 rounded-full bg-amber-500" />}
            </button>
          );
        })}
      </div>
    </nav>
  );
}

/* ---------- Modal ---------- */

const ENFOCABLES = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Ventana sobre la pantalla. Se cierra con Escape o tocando afuera, mantiene el foco del teclado
 * adentro mientras está abierta y lo devuelve al botón que la abrió al cerrarse.
 */
export function Modal({
  titulo,
  descripcion,
  alCerrar,
  children,
  ancho = "max-w-md",
}: {
  titulo: ReactNode;
  descripcion?: ReactNode;
  alCerrar: () => void;
  children: ReactNode;
  ancho?: string;
}) {
  const caja = useRef<HTMLDivElement>(null);
  const idTitulo = useId();
  const cerrar = useRef(alCerrar);
  cerrar.current = alCerrar;
  // Se guarda en el primer render, antes de que el foco entre al modal
  const anterior = useRef(document.activeElement as HTMLElement | null);

  useEffect(() => {
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    // El foco va al elemento marcado con data-autofoco, o si no al primero del modal (salvo la X)
    if (caja.current) {
      const marcado = caja.current.querySelector<HTMLElement>("[data-autofoco]");
      const primero = [...caja.current.querySelectorAll<HTMLElement>(ENFOCABLES)].find((el) => !el.dataset.cerrar);
      (marcado ?? primero ?? caja.current).focus();
    }

    const alTeclear = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        cerrar.current();
        return;
      }
      if (e.key !== "Tab" || !caja.current) return;
      const lista = [...caja.current.querySelectorAll<HTMLElement>(ENFOCABLES)];
      if (!lista.length) return;
      const [inicio, fin] = [lista[0], lista[lista.length - 1]];
      if (e.shiftKey && document.activeElement === inicio) {
        e.preventDefault();
        fin.focus();
      } else if (!e.shiftKey && document.activeElement === fin) {
        e.preventDefault();
        inicio.focus();
      }
    };
    document.addEventListener("keydown", alTeclear);
    return () => {
      document.removeEventListener("keydown", alTeclear);
      document.body.style.overflow = overflow;
      anterior.current?.focus?.();
    };
  }, []);

  return createPortal(
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-tinta/50 dark:bg-black/60 backdrop-blur-[2px] sm:items-center sm:p-4"
      onMouseDown={(e) => e.target === e.currentTarget && alCerrar()}
    >
      <div
        ref={caja}
        role="dialog"
        aria-modal="true"
        aria-labelledby={idTitulo}
        tabIndex={-1}
        className={`animar-entrada max-h-[92dvh] w-full ${ancho} space-y-4 overflow-y-auto rounded-t-3xl bg-white dark:bg-carbon-800 p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-xl sm:rounded-2xl sm:pb-5`}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id={idTitulo} className="text-lg font-bold tracking-tight">
              {titulo}
            </h2>
            {descripcion && <p className="mt-0.5 text-sm text-stone-600 dark:text-stone-300">{descripcion}</p>}
          </div>
          <button type="button" data-cerrar="si" onClick={alCerrar} aria-label="Cerrar" className="-m-1.5 rounded-lg p-1.5 text-stone-400 dark:text-stone-400 hover:bg-stone-100 dark:hover:bg-carbon-700 hover:text-tinta dark:hover:text-stone-100">
            <IconoCerrar />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

/* ---------- Estados de carga y vacío ---------- */

/** Bloques grises mientras llegan los datos, para que la pantalla no salte al cargar. */
export function Cargando({ filas = 3, texto = "Cargando…" }: { filas?: number; texto?: string }) {
  return (
    <div role="status" aria-live="polite" className="space-y-3">
      <span className="sr-only">{texto}</span>
      {Array.from({ length: filas }, (_, i) => (
        <div key={i} className="h-16 animate-pulse rounded-2xl bg-stone-900/[0.06] dark:bg-white/[0.07]" />
      ))}
    </div>
  );
}

export function Vacio({ titulo, children }: { titulo: string; children?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-stone-300 dark:border-white/15 px-6 py-10 text-center">
      <p className="font-semibold text-stone-700 dark:text-stone-300">{titulo}</p>
      {children && <div className="mt-1 text-sm text-stone-500 dark:text-stone-400">{children}</div>}
    </div>
  );
}

/* ---------- Íconos ---------- */

export function IconoCerrar() {
  return (
    <svg aria-hidden viewBox="0 0 20 20" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
      <path d="M5 5l10 10M15 5 5 15" />
    </svg>
  );
}

/** Marca de la app: una campana de servicio. */
export function Logo({ className = "size-8" }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 32 32" className={className}>
      <rect width="32" height="32" rx="8" className="fill-brasa-600" />
      <path d="M9 21h14M10.5 21a5.5 5.5 0 0 1 11 0M16 13.5v-1.5" fill="none" stroke="#fdf4ef" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}
