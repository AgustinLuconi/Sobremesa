import { useEffect, useState } from "react";
import { api, operacion } from "../api/cliente";
import type { EstadoPedido, Pedido, Umbrales } from "../api/tipos";
import { Layout } from "../components/Layout";
import { ModalMerma } from "../components/ModalMerma";
import { TarjetaPedido } from "../components/TarjetaPedido";
import { Aviso, Boton, Columna } from "../components/ui";
import { usePedidos } from "../hooks/usePedidos";
import { minutosDesde, sonar } from "../utils/formato";

/** Desde cuándo está el pedido en cocina: cuando recepción lo confirmó (o cuando se creó). */
function entroACocina(pedido: Pedido) {
  return pedido.historial.find((c) => c.hacia === "CONFIRMADO")?.creado_en ?? pedido.creado_en;
}

export function Cocina() {
  const [, setTic] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [nuevos, setNuevos] = useState<Set<number>>(new Set());
  const [umbrales, setUmbrales] = useState<Umbrales>({ amarillo_min: 10, rojo_min: 20 });
  const [cargandoMerma, setCargandoMerma] = useState(false);

  useEffect(() => {
    operacion.umbrales().then(setUmbrales).catch(() => undefined);
  }, []);

  const demora = (pedido: Pedido) => {
    const min = minutosDesde(entroACocina(pedido));
    const color = min >= umbrales.rojo_min ? "rojo" : min >= umbrales.amarillo_min ? "amarillo" : "verde";
    return { minutos: min, color } as const;
  };

  const { pedidos, conectado, actualizar } = usePedidos({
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
    try {
      actualizar(await api.cambiarEstado(pedido.id, estado));
      setNuevos((s) => {
        const copia = new Set(s);
        copia.delete(pedido.id);
        return copia;
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo actualizar el pedido");
    }
  };

  // En cocina se atiende primero lo más viejo
  const de = (estado: EstadoPedido) => pedidos.filter((p) => p.estado === estado).sort((a, b) => a.id - b.id);
  const porHacer = de("CONFIRMADO");
  const preparando = de("EN_PREPARACION");
  const listos = de("LISTO");
  const atrasados = [...porHacer, ...preparando].filter((p) => demora(p).color === "rojo").length;

  return (
    <Layout titulo="Cocina" conectado={conectado}>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <p className="text-sm text-stone-600">
          Amarillo desde los {umbrales.amarillo_min} min y rojo desde los {umbrales.rojo_min} min en cocina.
          {atrasados > 0 && <strong className="ml-1 text-red-700">{atrasados} atrasado(s).</strong>}
        </p>
        <Boton variante="secundario" className="ml-auto" onClick={() => setCargandoMerma(true)}>Registrar merma</Boton>
      </div>
      {error && <div className="mb-4"><Aviso>{error}</Aviso></div>}
      <div className="grid gap-4 md:grid-cols-3">
        <Columna titulo="Por hacer" cantidad={porHacer.length}>
          {porHacer.map((p) => (
            <TarjetaPedido
              key={p.id}
              pedido={p}
              mostrarPrecios={false}
              mostrarPago={false}
              destacado={nuevos.has(p.id)}
              demora={demora(p)}
              acciones={<Boton className="w-full" onClick={() => mover(p, "EN_PREPARACION")}>Empezar</Boton>}
            />
          ))}
        </Columna>
        <Columna titulo="Preparando" cantidad={preparando.length}>
          {preparando.map((p) => (
            <TarjetaPedido
              key={p.id}
              pedido={p}
              mostrarPrecios={false}
              mostrarPago={false}
              demora={demora(p)}
              acciones={
                <Boton variante="exito" className="w-full" onClick={() => mover(p, "LISTO")}>
                  Listo, mandar a recepción
                </Boton>
              }
            />
          ))}
        </Columna>
        <Columna titulo="Esperando que lo retiren" cantidad={listos.length}>
          {listos.map((p) => (
            <TarjetaPedido key={p.id} pedido={p} mostrarPrecios={false} mostrarPago={false} />
          ))}
        </Columna>
      </div>
      {cargandoMerma && <ModalMerma alCerrar={() => setCargandoMerma(false)} />}
    </Layout>
  );
}
