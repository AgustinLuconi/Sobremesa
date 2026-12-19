import { useEffect, type ReactNode } from "react";
import { useAuth } from "../auth/AuthContext";
import { BotonTema } from "../tema/Tema";
import { Logo } from "./ui";

const NOMBRE_ROL = { CLIENTE: "Cliente", RECEPCION: "Recepción", COCINA: "Cocina", ADMIN: "Administración" };

function EstadoConexion({ conectado }: { conectado: boolean }) {
  const color = conectado
    ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-300"
    : "bg-red-50 text-red-800 dark:bg-red-400/15 dark:text-red-300";
  return (
    <span role="status" aria-live="polite" className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${color}`}>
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
  ancho = "max-w-7xl",
  acciones,
}: {
  titulo: string;
  conectado?: boolean;
  children: ReactNode;
  ancho?: string;
  /** Botones extra en la barra de arriba */
  acciones?: ReactNode;
}) {
  const { usuario, salir } = useAuth();

  useEffect(() => {
    document.title = `${titulo} · Restaurante`;
  }, [titulo]);

  return (
    <div className="min-h-dvh">
      <a
        href="#contenido"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-white focus:px-3 focus:py-2 focus:text-tinta focus:shadow dark:focus:bg-carbon-700 dark:focus:text-stone-100"
      >
        Ir al contenido
      </a>
      <header className="sticky top-0 z-30 border-b border-stone-900/[0.07] bg-papel/90 text-tinta backdrop-blur dark:border-white/[0.08] dark:bg-carbon-900/90 dark:text-stone-100">
        <div className={`mx-auto flex ${ancho} items-center justify-between gap-3 px-4 py-2.5 pt-[max(0.625rem,env(safe-area-inset-top))]`}>
          <div className="flex min-w-0 items-center gap-2.5">
            <Logo className="size-8 shrink-0" />
            <h1 className="truncate text-lg font-bold tracking-tight">{titulo}</h1>
            {conectado !== undefined && <EstadoConexion conectado={conectado} />}
          </div>
          <div className="flex shrink-0 items-center gap-1 text-sm sm:gap-2">
            {acciones}
            <BotonTema />
            {usuario && (
              <>
                <span className="hidden text-right leading-tight text-stone-500 md:block dark:text-stone-400">
                  <span className="block font-medium text-tinta dark:text-stone-100">{usuario.nombre}</span>
                  <span className="text-xs">{NOMBRE_ROL[usuario.rol]}</span>
                </span>
                <button
                  type="button"
                  onClick={salir}
                  className="min-h-9 rounded-lg px-3 font-medium text-stone-600 hover:bg-stone-900/5 hover:text-tinta dark:text-stone-300 dark:hover:bg-white/10 dark:hover:text-stone-100"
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
