import { useCallback, useEffect, useState } from "react";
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

  const recargar = useCallback(async () => {
    try {
      const lista = await api.pedidos({ activos, estados: claveEstados ? (claveEstados.split(",") as EstadoPedido[]) : undefined });
      setPedidos(lista);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudieron cargar los pedidos");
    } finally {
      setCargando(false);
    }
  }, [activos, claveEstados]);

  useEffect(() => {
    recargar();
  }, [recargar]);

  /** Reemplaza un pedido en la lista (o lo agrega si es nuevo). */
  const actualizar = useCallback((pedido: Pedido) => {
    setPedidos((lista) => {
      const sinEste = lista.filter((p) => p.id !== pedido.id);
      return [pedido, ...sinEste].sort((a, b) => b.id - a.id);
    });
  }, []);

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
