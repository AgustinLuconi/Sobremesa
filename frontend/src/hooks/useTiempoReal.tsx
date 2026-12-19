import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { tokenGuardado } from "../api/cliente";
import type { EventoTiempoReal } from "../api/tipos";

type Oyente = (evento: EventoTiempoReal) => void;

interface ValorTiempoReal {
  conectado: boolean;
  suscribir: (oyente: Oyente) => () => void;
}

const Contexto = createContext<ValorTiempoReal | null>(null);

/**
 * Abre un único WebSocket con el backend mientras haya sesión iniciada
 * y reparte cada evento a los componentes que lo escuchan.
 * Si la conexión se corta, reintenta solo.
 */
export function ProveedorTiempoReal({ activo, children }: { activo: boolean; children: ReactNode }) {
  const [conectado, setConectado] = useState(false);
  const oyentes = useRef(new Set<Oyente>());

  useEffect(() => {
    if (!activo) return;
    let ws: WebSocket | null = null;
    let reintento: number | undefined;
    let ping: number | undefined;
    let cerrado = false;
    let espera = 1000;

    const conectar = () => {
      const token = tokenGuardado.leer();
      if (!token || cerrado) return;
      const protocolo = location.protocol === "https:" ? "wss" : "ws";
      ws = new WebSocket(`${protocolo}://${location.host}/api/ws?token=${encodeURIComponent(token)}`);
      ws.onopen = () => {
        setConectado(true);
        espera = 1000;
        ping = window.setInterval(() => ws?.readyState === WebSocket.OPEN && ws.send("ping"), 25000);
      };
      ws.onmessage = (e) => {
        const evento = JSON.parse(e.data) as EventoTiempoReal;
        oyentes.current.forEach((oyente) => oyente(evento));
      };
      ws.onclose = () => {
        setConectado(false);
        window.clearInterval(ping);
        if (!cerrado) {
          reintento = window.setTimeout(conectar, espera);
          espera = Math.min(espera * 2, 15000);
        }
      };
    };

    conectar();
    return () => {
      cerrado = true;
      window.clearTimeout(reintento);
      window.clearInterval(ping);
      ws?.close();
      setConectado(false);
    };
  }, [activo]);

  const suscribir = useCallback((oyente: Oyente) => {
    oyentes.current.add(oyente);
    return () => {
      oyentes.current.delete(oyente);
    };
  }, []);

  return <Contexto.Provider value={{ conectado, suscribir }}>{children}</Contexto.Provider>;
}

/** Escucha los eventos en tiempo real y devuelve si la conexión está activa. */
export function useTiempoReal(alRecibir: Oyente) {
  const valor = useContext(Contexto);
  if (!valor) throw new Error("useTiempoReal tiene que usarse dentro de ProveedorTiempoReal");
  const callback = useRef(alRecibir);
  callback.current = alRecibir;
  const { suscribir } = valor;

  useEffect(() => suscribir((evento) => callback.current(evento)), [suscribir]);

  return valor.conectado;
}
