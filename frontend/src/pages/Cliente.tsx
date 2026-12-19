import { useState } from "react";
import { api } from "../api/cliente";
import type { EstadoPedido, Pedido, TipoPedido } from "../api/tipos";
import { Layout } from "../components/Layout";
import { MenuCarrito } from "../components/MenuCarrito";
import { TarjetaPedido } from "../components/TarjetaPedido";
import { Aviso, Boton } from "../components/ui";
import { usePedidos } from "../hooks/usePedidos";
import { NOMBRE_ESTADO, sonar } from "../utils/formato";

const PASOS: EstadoPedido[] = ["PENDIENTE", "CONFIRMADO", "EN_PREPARACION", "LISTO", "ENTREGADO"];

function Progreso({ pedido }: { pedido: Pedido }) {
  if (pedido.estado === "CANCELADO") return null;
  const actual = PASOS.indexOf(pedido.estado);
  return (
    <ol className="mt-3 grid grid-cols-5 gap-1 text-center text-[11px]">
      {PASOS.map((paso, i) => (
        <li key={paso} className={i <= actual ? "font-semibold text-orange-700" : "text-stone-400"}>
          <div className={`mb-1 h-1.5 rounded-full ${i <= actual ? "bg-orange-500" : "bg-stone-200"}`} />
          {NOMBRE_ESTADO[paso]}
        </li>
      ))}
    </ol>
  );
}

export function Cliente() {
  const [vista, setVista] = useState<"menu" | "pedidos">("menu");
  const [tipo, setTipo] = useState<TipoPedido>("PARA_LLEVAR");
  const [mesa, setMesa] = useState("");
  const [notas, setNotas] = useState("");
  const [aviso, setAviso] = useState<string | null>(null);

  const { pedidos, conectado, actualizar } = usePedidos({
    alCambiar: (pedido, evento) => {
      if (evento.evento === "estado_cambiado" && pedido.estado === "LISTO") {
        sonar();
        setAviso(`¡Tu pedido #${pedido.id} está listo!`);
      }
    },
  });
  const activos = pedidos.filter((p) => !["ENTREGADO", "CANCELADO"].includes(p.estado));

  const cancelar = async (pedido: Pedido) => {
    if (!confirm(`¿Cancelar el pedido #${pedido.id}?`)) return;
    try {
      actualizar(await api.cambiarEstado(pedido.id, "CANCELADO", "Cancelado por el cliente"));
    } catch (e) {
      alert(e instanceof Error ? e.message : "No se pudo cancelar");
    }
  };

  const campo = "w-full rounded-lg border border-stone-300 px-2 py-1.5 text-sm";

  return (
    <Layout titulo="Hacé tu pedido" conectado={conectado}>
      <div className="mb-4 flex gap-2">
        <Boton variante={vista === "menu" ? "primario" : "secundario"} onClick={() => setVista("menu")}>
          Menú
        </Boton>
        <Boton variante={vista === "pedidos" ? "primario" : "secundario"} onClick={() => setVista("pedidos")}>
          Mis pedidos {activos.length > 0 && `(${activos.length})`}
        </Boton>
      </div>

      {aviso && (
        <div className="mb-4" onClick={() => setAviso(null)}>
          <Aviso tipo="ok">{aviso} Acercate a recepción a retirarlo.</Aviso>
        </div>
      )}

      {vista === "menu" ? (
        <MenuCarrito
          textoConfirmar="Hacer pedido"
          extras={
            <div className="space-y-2 border-t pt-3">
              <select className={campo} value={tipo} onChange={(e) => setTipo(e.target.value as TipoPedido)}>
                <option value="PARA_LLEVAR">Para llevar</option>
                <option value="MESA">Estoy en una mesa</option>
              </select>
              {tipo === "MESA" && <input className={campo} placeholder="Número de mesa" value={mesa} onChange={(e) => setMesa(e.target.value)} />}
              <input className={campo} placeholder="Nota para el pedido (opcional)" value={notas} onChange={(e) => setNotas(e.target.value)} />
            </div>
          }
          alConfirmar={async (items) => {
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
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {pedidos.map((p) => (
            <div key={p.id}>
              <TarjetaPedido
                pedido={p}
                acciones={
                  p.estado === "PENDIENTE" && (
                    <Boton variante="peligro" onClick={() => cancelar(p)}>
                      Cancelar
                    </Boton>
                  )
                }
              />
              <Progreso pedido={p} />
            </div>
          ))}
          {pedidos.length === 0 && <p className="text-stone-500">Todavía no hiciste pedidos.</p>}
        </div>
      )}
    </Layout>
  );
}
