import { useState } from "react";
import { api } from "../api/cliente";
import type { EstadoPedido, Pedido, TipoPedido } from "../api/tipos";
import { useDialogos } from "../components/Dialogos";
import { Layout } from "../components/Layout";
import { MenuCarrito } from "../components/MenuCarrito";
import { TarjetaPedido } from "../components/TarjetaPedido";
import { Aviso, Boton, Campo, campo, Cargando, Pestanas, Vacio } from "../components/ui";
import { usePedidos } from "../hooks/usePedidos";
import { NOMBRE_ESTADO, sonar } from "../utils/formato";

const PASOS: EstadoPedido[] = ["PENDIENTE", "CONFIRMADO", "EN_PREPARACION", "LISTO", "ENTREGADO"];

function Progreso({ pedido }: { pedido: Pedido }) {
  if (pedido.estado === "CANCELADO") return null;
  const actual = PASOS.indexOf(pedido.estado);
  return (
    <ol aria-label="Avance del pedido" className="mt-3 grid grid-cols-5 gap-1 px-1 text-center text-[11px] leading-tight">
      {PASOS.map((paso, i) => (
        <li key={paso} aria-current={i === actual ? "step" : undefined} className={i <= actual ? "font-semibold text-brasa-700 dark:text-brasa-300" : "text-stone-400 dark:text-stone-500"}>
          <div className={`mb-1 h-1.5 rounded-full ${i < actual ? "bg-brasa-500" : i === actual ? "bg-brasa-600" : "bg-stone-200 dark:bg-carbon-700"}`} />
          {NOMBRE_ESTADO[paso]}
        </li>
      ))}
    </ol>
  );
}

const TERMINADOS: EstadoPedido[] = ["ENTREGADO", "CANCELADO"];

export function Cliente() {
  const [vista, setVista] = useState<"menu" | "pedidos">("menu");
  const [tipo, setTipo] = useState<TipoPedido>("PARA_LLEVAR");
  const [mesa, setMesa] = useState("");
  const [notas, setNotas] = useState("");
  const [aviso, setAviso] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { confirmar } = useDialogos();

  const { pedidos, cargando, conectado, actualizar } = usePedidos({
    alCambiar: (pedido, evento) => {
      if (evento.evento === "estado_cambiado" && pedido.estado === "LISTO") {
        sonar();
        setAviso(`¡Tu pedido #${pedido.id} está listo! Acercate a recepción a retirarlo.`);
      }
    },
  });
  const activos = pedidos.filter((p) => !TERMINADOS.includes(p.estado));
  const anteriores = pedidos.filter((p) => TERMINADOS.includes(p.estado));

  const cancelar = async (pedido: Pedido) => {
    const ok = await confirmar({
      titulo: `¿Cancelar el pedido #${pedido.id}?`,
      mensaje: "Todavía no lo aceptaron, así que no se cobra nada.",
      confirmar: "Sí, cancelar",
      cancelar: "No, dejarlo",
      peligro: true,
    });
    if (!ok) return;
    setError(null);
    try {
      actualizar(await api.cambiarEstado(pedido.id, "CANCELADO", "Cancelado por el cliente"));
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo cancelar");
    }
  };

  const tarjeta = (p: Pedido) => (
    <li key={p.id}>
      <TarjetaPedido
        pedido={p}
        acciones={
          p.estado === "PENDIENTE" && (
            <Boton variante="peligro" tamano="sm" onClick={() => cancelar(p)}>
              Cancelar pedido
            </Boton>
          )
        }
      />
      <Progreso pedido={p} />
    </li>
  );

  return (
    <Layout titulo="Hacé tu pedido" conectado={conectado}>
      <Pestanas
        etiqueta="Secciones"
        activa={vista}
        alCambiar={setVista}
        pestanas={[
          { valor: "menu", texto: "Menú" },
          { valor: "pedidos", texto: "Mis pedidos", contador: activos.length },
        ]}
      />

      <div aria-live="polite">
        {aviso && (
          <div className="mb-4">
            <Aviso tipo="ok" alCerrar={() => setAviso(null)}>{aviso}</Aviso>
          </div>
        )}
      </div>
      {error && <div className="mb-4"><Aviso alCerrar={() => setError(null)}>{error}</Aviso></div>}

      {vista === "menu" ? (
        <MenuCarrito
          textoConfirmar="Hacer pedido"
          extras={
            <div className="space-y-3 border-t border-stone-200 dark:border-white/10 pt-4">
              <Campo etiqueta="¿Dónde lo comés?">
                <select className={campo} value={tipo} onChange={(e) => setTipo(e.target.value as TipoPedido)}>
                  <option value="PARA_LLEVAR">Para llevar</option>
                  <option value="MESA">Estoy en una mesa</option>
                </select>
              </Campo>
              {tipo === "MESA" && (
                <Campo etiqueta="Número de mesa">
                  <input className={campo} inputMode="numeric" value={mesa} onChange={(e) => setMesa(e.target.value)} required />
                </Campo>
              )}
              <Campo etiqueta="Nota para el pedido (opcional)">
                <input className={campo} value={notas} onChange={(e) => setNotas(e.target.value)} />
              </Campo>
            </div>
          }
          alConfirmar={async (items) => {
            if (tipo === "MESA" && !mesa.trim()) throw new Error("Escribí el número de mesa");
            const pedido = await api.crearPedido({
              items: items.map((i) => ({ producto_id: i.producto.id, cantidad: i.cantidad, notas: i.notas })),
              tipo,
              mesa: tipo === "MESA" ? mesa : null,
              notas,
            });
            actualizar(pedido);
            setNotas("");
            setVista("pedidos");
          }}
        />
      ) : cargando ? (
        <Cargando texto="Cargando tus pedidos…" />
      ) : pedidos.length === 0 ? (
        <Vacio titulo="Todavía no hiciste pedidos">
          <Boton className="mt-3" onClick={() => setVista("menu")}>Ver el menú</Boton>
        </Vacio>
      ) : (
        <div className="space-y-8">
          {activos.length > 0 && (
            <section>
              <h2 className="mb-3 text-xs font-bold uppercase tracking-wider text-stone-500 dark:text-stone-400">En curso</h2>
              <ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">{activos.map(tarjeta)}</ul>
            </section>
          )}
          {anteriores.length > 0 && (
            <section>
              <h2 className="mb-3 text-xs font-bold uppercase tracking-wider text-stone-500 dark:text-stone-400">Anteriores</h2>
              <ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">{anteriores.map(tarjeta)}</ul>
            </section>
          )}
        </div>
      )}
    </Layout>
  );
}
