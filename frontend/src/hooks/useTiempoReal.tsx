import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { avisarSesionVencida, tokenGuardado } from "../api/cliente";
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
        let evento: EventoTiempoReal;
        try {
          evento = JSON.parse(e.data) as EventoTiempoReal;
        } catch {
          return; // mensaje que no es JSON: se ignora en vez de romper la pantalla
        }
        if (evento.evento === "pong") return;
        oyentes.current.forEach((oyente) => {
          try {
            oyente(evento);
          } catch (error) {
            console.error("Error al procesar un evento en tiempo real", error);
          }
        });
      };
      ws.onclose = (e) => {
        setConectado(false);
        window.clearInterval(ping);
        // 1008: el backend cortó porque el usuario ya no es válido. No tiene sentido reintentar.
        if (e.code === 1008) {
          avisarSesionVencida();
          return;
        }
        if (!cerrado) {
          reintento = window.setTimeout(conectar, espera);
          espera = Math.min(espera * 2, 15000);
        }
      };
    };

    // Al volver a la pestaña (o desbloquear la tablet) se reconecta enseguida en vez de esperar el reintento
    const alVolver = () => {
      if (document.visibilityState === "visible" && ws?.readyState === WebSocket.CLOSED && !cerrado) {
        window.clearTimeout(reintento);
        espera = 1000;
        conectar();
      }
    };
    document.addEventListener("visibilitychange", alVolver);

    conectar();
    return () => {
      document.removeEventListener("visibilitychange", alVolver);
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

  const valor = useMemo(() => ({ conectado, suscribir }), [conectado, suscribir]);
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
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
