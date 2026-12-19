import { useEffect, type ReactNode } from "react";
import { useAuth } from "../auth/AuthContext";
import { Logo } from "./ui";

const NOMBRE_ROL = { CLIENTE: "Cliente", RECEPCION: "Recepción", COCINA: "Cocina", ADMIN: "Administración" };

function EstadoConexion({ conectado, oscuro }: { conectado: boolean; oscuro: boolean }) {
  const color = conectado
    ? oscuro ? "bg-emerald-400/15 text-emerald-300" : "bg-emerald-50 text-emerald-800"
    : oscuro ? "bg-red-400/15 text-red-300" : "bg-red-50 text-red-800";
  return (
    <span role="status" aria-live="polite" className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-semibold ${color}`}>
      <span className="relative flex size-2">
        {conectado && <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-500 opacity-60" />}
        <span className={`relative inline-flex size-2 rounded-full ${conectado ? "bg-emerald-500" : "bg-red-500"}`} />
      </span>
      {conectado ? "En vivo" : "Reconectando…"}
    </span>
  );
}

export function Layout({
  titulo,
  conectado,
  children,
  oscuro = false,
  ancho = "max-w-7xl",
  acciones,
}: {
  titulo: string;
  conectado?: boolean;
  children: ReactNode;
  /** Tema oscuro (pantalla de cocina): menos reflejo y más contraste de lejos */
  oscuro?: boolean;
  ancho?: string;
  /** Botones extra en la barra de arriba */
  acciones?: ReactNode;
}) {
  const { usuario, salir } = useAuth();

  useEffect(() => {
    document.title = `${titulo} · Restaurante`;
  }, [titulo]);

  // La barra del navegador del celular toma el color de la pantalla
  useEffect(() => {
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", oscuro ? "#1b1916" : "#f6f3ee");
  }, [oscuro]);

  const cabecera = oscuro ? "border-carbon-700 bg-carbon-900/95 text-white" : "border-stone-900/[0.07] bg-papel/90 text-tinta";

  return (
    <div className={`min-h-dvh ${oscuro ? "bg-carbon-900 text-stone-100" : ""}`}>
      <a
        href="#contenido"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-white focus:px-3 focus:py-2 focus:text-tinta focus:shadow"
      >
        Ir al contenido
      </a>
      <header className={`sticky top-0 z-30 border-b backdrop-blur ${cabecera}`}>
        <div className={`mx-auto flex ${ancho} items-center justify-between gap-3 px-4 py-2.5 pt-[max(0.625rem,env(safe-area-inset-top))]`}>
          <div className="flex min-w-0 items-center gap-2.5">
            <Logo className="size-8 shrink-0" />
            <h1 className="truncate text-lg font-bold tracking-tight">{titulo}</h1>
            {conectado !== undefined && <EstadoConexion conectado={conectado} oscuro={oscuro} />}
          </div>
          <div className="flex shrink-0 items-center gap-2 text-sm">
            {acciones}
            {usuario && (
              <>
                <span className={`hidden text-right leading-tight md:block ${oscuro ? "text-stone-400" : "text-stone-500"}`}>
                  <span className={`block font-medium ${oscuro ? "text-stone-200" : "text-tinta"}`}>{usuario.nombre}</span>
                  <span className="text-xs">{NOMBRE_ROL[usuario.rol]}</span>
                </span>
                <button
                  type="button"
                  onClick={salir}
                  className={`min-h-9 rounded-lg px-3 font-medium ${oscuro ? "text-stone-300 hover:bg-white/10" : "text-stone-600 hover:bg-stone-900/5 hover:text-tinta"}`}
                >
                  Salir
                </button>
              </>
            )}
          </div>
        </div>
      </header>
      <main id="contenido" className={`mx-auto ${ancho} px-4 py-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:py-6`}>
        {children}
      </main>
    </div>
  );
}
