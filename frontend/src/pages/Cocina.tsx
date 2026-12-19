import { useEffect, useState } from "react";
import { api } from "../api/cliente";
import type { EstadoPedido, Pedido } from "../api/tipos";
import { Layout } from "../components/Layout";
import { TarjetaPedido } from "../components/TarjetaPedido";
import { Aviso, Boton, Columna } from "../components/ui";
import { usePedidos } from "../hooks/usePedidos";
import { sonar } from "../utils/formato";

export function Cocina() {
  const [, setTic] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [nuevos, setNuevos] = useState<Set<number>>(new Set());

  const { pedidos, conectado, actualizar } = usePedidos({
    alCambiar: (pedido, evento) => {
      if (pedido.estado === "CONFIRMADO" && evento.evento !== "pago_registrado") {
        sonar();
        setNuevos((s) => new Set(s).add(pedido.id));
      }
    },
  });

  // Refresca los "hace X min" cada 30 segundos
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

  return (
    <Layout titulo="Cocina" conectado={conectado}>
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
    </Layout>
  );
}
