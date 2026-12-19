import { useCallback, useEffect, useState } from "react";
import type { EventoTiempoReal } from "../api/tipos";
import { useTiempoReal } from "./useTiempoReal";

/**
 * Carga datos y los vuelve a cargar cuando llega por WebSocket alguno de los eventos indicados.
 * Así el panel de admin se mantiene al día sin consultar cada tantos segundos.
 */
export function useEnVivo<T>(cargar: () => Promise<T>, eventos: EventoTiempoReal["evento"][], dependencias: unknown[] = []) {
  const [datos, setDatos] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const recargar = useCallback(cargar, dependencias);

  const ejecutar = useCallback(() => {
    recargar()
      .then((d) => {
        setDatos(d);
        setError(null);
      })
      .catch((e) => setError(e instanceof Error ? e.message : "No se pudieron cargar los datos"));
  }, [recargar]);

  useEffect(ejecutar, [ejecutar]);
  useTiempoReal((e) => {
    if (e.evento === "conectado" || eventos.includes(e.evento)) ejecutar();
  });

  return { datos, error, recargar: ejecutar, setDatos };
}
