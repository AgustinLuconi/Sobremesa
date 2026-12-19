import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { useLocation } from "react-router-dom";

/**
 * Modo claro / oscuro.
 *
 * - Si la persona eligió uno con el botón, se guarda en este dispositivo (localStorage "tema") y se respeta siempre.
 * - Si no eligió nada, cocina arranca en oscuro (menos reflejo y más contraste de lejos) y el resto de las
 *   pantallas sigue la preferencia del sistema (y cambia sola si el sistema cambia).
 *
 * El script de index.html aplica la clase "dark" antes de que cargue React, para que la página no parpadee en blanco.
 */

export type Tema = "claro" | "oscuro";

const CLAVE = "tema";
const COLOR_BARRA: Record<Tema, string> = { claro: "#f6f3ee", oscuro: "#1b1916" };
const CONSULTA_OSCURO = "(prefers-color-scheme: dark)";

/** Modo de cada pantalla cuando la persona no eligió uno. Tiene que coincidir con el script de index.html. */
function porDefectoDe(ruta: string): Tema | null {
  return ruta.startsWith("/cocina") ? "oscuro" : null;
}

function leerGuardado(): Tema | null {
  try {
    const valor = localStorage.getItem(CLAVE);
    return valor === "claro" || valor === "oscuro" ? valor : null;
  } catch {
    return null;
  }
}

function guardar(tema: Tema) {
  try {
    localStorage.setItem(CLAVE, tema);
  } catch {
    // Navegación privada o almacenamiento lleno: el cambio vale solo hasta recargar
  }
}

/** Preferencia del sistema, escuchando cambios (por ejemplo, el celular pasa a oscuro de noche). */
function useSistemaOscuro() {
  return useSyncExternalStore(
    (avisar) => {
      const consulta = window.matchMedia(CONSULTA_OSCURO);
      consulta.addEventListener("change", avisar);
      return () => consulta.removeEventListener("change", avisar);
    },
    () => window.matchMedia(CONSULTA_OSCURO).matches,
  );
}

interface ValorTema {
  tema: Tema;
  alternar: () => void;
}

const ContextoTema = createContext<ValorTema | null>(null);

/** Va adentro del router: el modo por defecto depende de la pantalla. */
export function ProveedorTema({ children }: { children: ReactNode }) {
  const [guardado, setGuardado] = useState<Tema | null>(leerGuardado);
  const { pathname } = useLocation();
  const sistemaOscuro = useSistemaOscuro();

  const tema: Tema = guardado ?? porDefectoDe(pathname) ?? (sistemaOscuro ? "oscuro" : "claro");

  // Antes de pintar, para que al cambiar de pantalla no se vea un cuadro del modo anterior
  useLayoutEffect(() => {
    document.documentElement.classList.toggle("dark", tema === "oscuro");
    // La barra del navegador del celular toma el color de la pantalla
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", COLOR_BARRA[tema]);
  }, [tema]);

  // Si se cambia el modo en otra pestaña del mismo navegador, esta también se actualiza
  useEffect(() => {
    const alCambiar = (e: StorageEvent) => e.key === CLAVE && setGuardado(leerGuardado());
    window.addEventListener("storage", alCambiar);
    return () => window.removeEventListener("storage", alCambiar);
  }, []);

  const alternar = useCallback(() => {
    const nuevo: Tema = tema === "oscuro" ? "claro" : "oscuro";
    guardar(nuevo);
    setGuardado(nuevo);
  }, [tema]);

  const valor = useMemo(() => ({ tema, alternar }), [tema, alternar]);

  return <ContextoTema.Provider value={valor}>{children}</ContextoTema.Provider>;
}

export function useTema() {
  const valor = useContext(ContextoTema);
  if (!valor) throw new Error("useTema necesita estar dentro de <ProveedorTema>");
  return valor;
}

/** Botón de sol / luna para cambiar de modo. Va en la barra de arriba. */
export function BotonTema({ className = "" }: { className?: string }) {
  const { tema, alternar } = useTema();
  const aOscuro = tema === "claro";
  const texto = aOscuro ? "Cambiar a modo oscuro" : "Cambiar a modo claro";
  return (
    <button
      type="button"
      onClick={alternar}
      aria-label={texto}
      title={texto}
      className={`inline-flex size-9 items-center justify-center rounded-lg text-stone-600 hover:bg-stone-900/5 hover:text-tinta dark:text-stone-300 dark:hover:bg-white/10 dark:hover:text-stone-100 ${className}`}
    >
      {aOscuro ? <IconoLuna /> : <IconoSol />}
    </button>
  );
}

function IconoLuna() {
  return (
    <svg aria-hidden viewBox="0 0 20 20" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M16.5 12.2A7 7 0 0 1 7.8 3.5a7 7 0 1 0 8.7 8.7Z" />
    </svg>
  );
}

function IconoSol() {
  return (
    <svg aria-hidden viewBox="0 0 20 20" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
      <circle cx="10" cy="10" r="3.5" />
      <path d="M10 1.5v2M10 16.5v2M1.5 10h2M16.5 10h2M4 4l1.4 1.4M14.6 14.6 16 16M4 16l1.4-1.4M14.6 5.4 16 4" />
    </svg>
  );
}
