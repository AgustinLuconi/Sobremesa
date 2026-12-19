import type { ReactNode } from "react";
import { useAuth } from "../auth/AuthContext";

const NOMBRE_ROL = { CLIENTE: "Cliente", RECEPCION: "Recepción", COCINA: "Cocina", ADMIN: "Administración" };

export function Layout({ titulo, conectado, children }: { titulo: string; conectado?: boolean; children: ReactNode }) {
  const { usuario, salir } = useAuth();
  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-10 border-b border-stone-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3">
          <div className="flex items-center gap-3">
            <span className="text-xl">🍽️</span>
            <h1 className="text-lg font-bold">{titulo}</h1>
            {conectado !== undefined && (
              <span className={`flex items-center gap-1 text-xs ${conectado ? "text-emerald-700" : "text-red-600"}`}>
                <span className={`h-2 w-2 rounded-full ${conectado ? "bg-emerald-500" : "bg-red-500"}`} />
                {conectado ? "En vivo" : "Reconectando…"}
              </span>
            )}
          </div>
          {usuario && (
            <div className="flex items-center gap-3 text-sm">
              <span className="hidden text-stone-600 sm:inline">
                {usuario.nombre} · {NOMBRE_ROL[usuario.rol]}
              </span>
              <button onClick={salir} className="text-stone-500 underline hover:text-stone-800">
                Salir
              </button>
            </div>
          )}
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-6">{children}</main>
    </div>
  );
}
