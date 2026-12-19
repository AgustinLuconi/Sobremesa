import { useEffect, useState } from "react";
import { api, operacion } from "../api/cliente";
import type { EstadoPedido, Pedido, Umbrales } from "../api/tipos";
import { Layout } from "../components/Layout";
import { ModalMerma } from "../components/ModalMerma";
import { TarjetaPedido, type ColorDemora } from "../components/TarjetaPedido";
import { Aviso, Boton, Cargando, Columna } from "../components/ui";
import { usePantallaEncendida } from "../hooks/usePantallaEncendida";
import { usePedidos } from "../hooks/usePedidos";
import { minutosDesde, sonar } from "../utils/formato";

/** Desde cuándo está el pedido en cocina: cuando recepción lo confirmó (o cuando se creó). */
function entroACocina(pedido: Pedido) {
  return pedido.historial.find((c) => c.hacia === "CONFIRMADO")?.creado_en ?? pedido.creado_en;
}

function BotonPantallaCompleta() {
  const [completa, setCompleta] = useState(!!document.fullscreenElement);
  useEffect(() => {
    const alCambiar = () => setCompleta(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", alCambiar);
    return () => document.removeEventListener("fullscreenchange", alCambiar);
  }, []);
  if (!document.fullscreenEnabled) return null;
  return (
    <button
      type="button"
      onClick={() => (completa ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => undefined)}
      className="hidden min-h-9 rounded-lg px-3 font-medium text-stone-600 hover:bg-stone-900/5 hover:text-tinta sm:block dark:text-stone-300 dark:hover:bg-white/10 dark:hover:text-stone-100"
    >
      {completa ? "Salir de pantalla completa" : "Pantalla completa"}
    </button>
  );
}

export function Cocina() {
  const [, setTic] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [nuevos, setNuevos] = useState<Set<number>>(new Set());
  const [umbrales, setUmbrales] = useState<Umbrales>({ amarillo_min: 10, rojo_min: 20 });
  const [cargandoMerma, setCargandoMerma] = useState(false);
  const [moviendo, setMoviendo] = useState<number | null>(null);
  usePantallaEncendida();

  useEffect(() => {
    operacion.umbrales().then(setUmbrales).catch(() => undefined);
  }, []);

  const demora = (pedido: Pedido) => {
    const min = minutosDesde(entroACocina(pedido));
    const color: ColorDemora = min >= umbrales.rojo_min ? "rojo" : min >= umbrales.amarillo_min ? "amarillo" : "verde";
    return { minutos: min, color };
  };

  const { pedidos, cargando, conectado, actualizar } = usePedidos({
    alCambiar: (pedido, evento) => {
      if (pedido.estado === "CONFIRMADO" && evento.evento !== "pago_registrado") {
        sonar();
        setNuevos((s) => new Set(s).add(pedido.id));
      }
    },
  });

  // Refresca los minutos y el semáforo cada 30 segundos
  useEffect(() => {
    const id = window.setInterval(() => setTic((t) => t + 1), 30000);
    return () => window.clearInterval(id);
  }, []);

  const mover = async (pedido: Pedido, estado: EstadoPedido) => {
    setError(null);
    setMoviendo(pedido.id);
    try {
      actualizar(await api.cambiarEstado(pedido.id, estado));
      setNuevos((s) => {
        const copia = new Set(s);
        copia.delete(pedido.id);
        return copia;
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo actualizar el pedido");
    } finally {
      setMoviendo(null);
    }
  };

  // En cocina se atiende primero lo más viejo
  const de = (estado: EstadoPedido) => pedidos.filter((p) => p.estado === estado).sort((a, b) => a.id - b.id);
  const porHacer = de("CONFIRMADO");
  const preparando = de("EN_PREPARACION");
  const listos = de("LISTO");
  const atrasados = [...porHacer, ...preparando].filter((p) => demora(p).color === "rojo").length;

  return (
    <Layout titulo="Cocina" conectado={conectado} ancho="max-w-[1800px]" acciones={<BotonPantallaCompleta />}>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-stone-600 dark:text-stone-400">
          <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-emerald-500" />Menos de {umbrales.amarillo_min} min</span>
          <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-amber-400" />Desde {umbrales.amarillo_min} min</span>
          <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-red-500" />Desde {umbrales.rojo_min} min</span>
        </p>
        {atrasados > 0 && (
          <strong role="status" className="rounded-full bg-red-600 px-3 py-1 text-sm text-white">
            {atrasados} {atrasados === 1 ? "pedido atrasado" : "pedidos atrasados"}
          </strong>
        )}
        <button
          type="button"
          onClick={() => setCargandoMerma(true)}
          className="ml-auto min-h-10 rounded-lg px-3.5 text-sm font-semibold text-tinta ring-1 ring-inset ring-stone-300 hover:bg-stone-900/5 dark:text-stone-100 dark:ring-white/25 dark:hover:bg-white/10"
        >
          Registrar merma
        </button>
      </div>
      {error && <div className="mb-4"><Aviso alCerrar={() => setError(null)}>{error}</Aviso></div>}
      {cargando ? (
        <Cargando filas={3} texto="Cargando pedidos…" />
      ) : (
        <div className="grid items-start gap-4 md:grid-cols-3">
          <Columna titulo="Por hacer" cantidad={porHacer.length} vacio="No hay pedidos nuevos">
            {porHacer.map((p) => (
              <TarjetaPedido
                key={p.id}
                pedido={p}
                variante="cocina"
                destacado={nuevos.has(p.id)}
                demora={demora(p)}
                acciones={
                  <Boton tamano="lg" className="w-full" disabled={moviendo === p.id} onClick={() => mover(p, "EN_PREPARACION")}>
                    Empezar
                  </Boton>
                }
              />
            ))}
          </Columna>
          <Columna titulo="Preparando" cantidad={preparando.length} vacio="Nada en preparación">
            {preparando.map((p) => (
              <TarjetaPedido
                key={p.id}
                pedido={p}
                variante="cocina"
                demora={demora(p)}
                acciones={
                  <Boton tamano="lg" variante="exito" className="w-full" disabled={moviendo === p.id} onClick={() => mover(p, "LISTO")}>
                    Listo, a recepción
                  </Boton>
                }
              />
            ))}
          </Columna>
          <Columna titulo="Esperando que lo retiren" cantidad={listos.length} vacio="Nada esperando">
            {listos.map((p) => (
              <TarjetaPedido key={p.id} pedido={p} variante="cocina" />
            ))}
          </Columna>
        </div>
      )}
      {cargandoMerma && <ModalMerma alCerrar={() => setCargandoMerma(false)} />}
    </Layout>
  );
}
