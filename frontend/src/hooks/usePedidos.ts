import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../api/cliente";
import type { EstadoPedido, EventoTiempoReal, Pedido } from "../api/tipos";
import { useTiempoReal } from "./useTiempoReal";

interface Opciones {
  activos?: boolean;
  estados?: EstadoPedido[];
  /** Se llama cuando llega un pedido nuevo o cambia uno existente */
  alCambiar?: (pedido: Pedido, evento: EventoTiempoReal) => void;
}

/** Lista de pedidos que se mantiene al día con los avisos en tiempo real. */
export function usePedidos({ activos, estados, alCambiar }: Opciones = {}) {
  const [pedidos, setPedidos] = useState<Pedido[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const claveEstados = estados?.join(",") ?? "";
  const ultimaConsulta = useRef(0);

  const recargar = useCallback(async () => {
    const numero = ++ultimaConsulta.current;
    try {
      const lista = await api.pedidos({ activos, estados: claveEstados ? (claveEstados.split(",") as EstadoPedido[]) : undefined });
      // Si mientras tanto se pidió otra recarga, esta respuesta ya está vieja
      if (numero !== ultimaConsulta.current) return;
      setPedidos(lista);
      setError(null);
    } catch (e) {
      if (numero === ultimaConsulta.current) setError(e instanceof Error ? e.message : "No se pudieron cargar los pedidos");
    } finally {
      if (numero === ultimaConsulta.current) setCargando(false);
    }
  }, [activos, claveEstados]);

  useEffect(() => {
    recargar();
  }, [recargar]);

  /**
   * Reemplaza un pedido en la lista (o lo agrega si es nuevo).
   * Si la lista está filtrada por estado y el pedido ya no entra en el filtro, lo saca.
   */
  const actualizar = useCallback(
    (pedido: Pedido) => {
      const entra = !claveEstados || claveEstados.split(",").includes(pedido.estado);
      setPedidos((lista) => {
        const sinEste = lista.filter((p) => p.id !== pedido.id);
        return entra ? [pedido, ...sinEste].sort((a, b) => b.id - a.id) : sinEste;
      });
    },
    [claveEstados],
  );

  const conectado = useTiempoReal((evento) => {
    if (evento.evento === "conectado") {
      // Al reconectar, recargamos por si se perdió algún aviso
      recargar();
      return;
    }
    if ("pedido" in evento) {
      actualizar(evento.pedido);
      alCambiar?.(evento.pedido, evento);
    }
  });

  return { pedidos, cargando, error, conectado, actualizar, recargar };
}
