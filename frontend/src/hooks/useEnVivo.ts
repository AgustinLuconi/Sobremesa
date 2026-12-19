import { useCallback, useEffect, useRef, useState } from "react";
import type { EventoTiempoReal } from "../api/tipos";
import { useTiempoReal } from "./useTiempoReal";

/**
 * Carga datos y los vuelve a cargar cuando llega por WebSocket alguno de los eventos indicados.
 * Así el panel de admin se mantiene al día sin consultar cada tantos segundos.
 * Si llegan dos respuestas fuera de orden (por ejemplo al cambiar rápido las fechas), se queda con la última pedida.
 */
export function useEnVivo<T>(cargar: () => Promise<T>, eventos: EventoTiempoReal["evento"][], dependencias: unknown[] = []) {
  const [datos, setDatos] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(true);
  /** true después de la primera respuesta: sirve para distinguir "todavía no cargó" de "vino vacío" */
  const [cargado, setCargado] = useState(false);
  const ultimaConsulta = useRef(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const recargar = useCallback(cargar, dependencias);

  const ejecutar = useCallback(() => {
    const numero = ++ultimaConsulta.current;
    setCargando(true);
    recargar()
      .then((d) => {
        if (numero !== ultimaConsulta.current) return;
        setDatos(d);
        setError(null);
      })
      .catch((e) => {
        if (numero !== ultimaConsulta.current) return;
        setError(e instanceof Error ? e.message : "No se pudieron cargar los datos");
      })
      .finally(() => {
        if (numero !== ultimaConsulta.current) return;
        setCargando(false);
        setCargado(true);
      });
  }, [recargar]);

  useEffect(ejecutar, [ejecutar]);
  useTiempoReal((e) => {
    if (e.evento === "conectado" || eventos.includes(e.evento)) ejecutar();
  });

  return { datos, error, cargando, cargado, recargar: ejecutar, setDatos };
}
