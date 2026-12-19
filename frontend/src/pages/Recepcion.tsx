import { useState } from "react";
import { api } from "../api/cliente";
import type { EstadoPedido, Pedido, TipoPedido } from "../api/tipos";
import { AdminMenu } from "../components/AdminMenu";
import { Layout } from "../components/Layout";
import { MenuCarrito } from "../components/MenuCarrito";
import { ModalCobro } from "../components/ModalCobro";
import { PanelCaja, useCaja } from "../components/PanelCaja";
import { PanelMesas, useMesas } from "../components/PanelMesas";
import { TarjetaPedido } from "../components/TarjetaPedido";
import { Aviso, Boton, Columna } from "../components/ui";
import { usePedidos } from "../hooks/usePedidos";
import { sonar } from "../utils/formato";

type Vista = "tablero" | "nuevo" | "mesas" | "caja" | "menu" | "historial";

function Historial() {
  const { pedidos } = usePedidos({ estados: ["ENTREGADO", "CANCELADO"] });
  return (
    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
      {pedidos.map((p) => <TarjetaPedido key={p.id} pedido={p} />)}
      {pedidos.length === 0 && <p className="text-stone-500">Todavía no hay pedidos cerrados.</p>}
    </div>
  );
}

export function Recepcion() {
  const [vista, setVista] = useState<Vista>("tablero");
  const [cobrando, setCobrando] = useState<Pedido | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tipo, setTipo] = useState<TipoPedido>("MOSTRADOR");
  const [mesa, setMesa] = useState("");
  const [mesaId, setMesaId] = useState("");
  const { datos: caja } = useCaja();
  const { datos: mesas } = useMesas();
  const mesasActivas = (mesas ?? []).filter((m) => m.activa);
  const [nombre, setNombre] = useState("");
  const [notas, setNotas] = useState("");

  const { pedidos, conectado, actualizar } = usePedidos({
    activos: true,
    alCambiar: (pedido, evento) => {
      const llegoNuevo = evento.evento === "pedido_creado" && pedido.estado === "PENDIENTE";
      const salioDeCocina = evento.evento === "estado_cambiado" && pedido.estado === "LISTO";
      if (llegoNuevo || salioDeCocina) sonar();
    },
  });
  // El tablero muestra solo los activos; al entregar o cancelar, el pedido sale de la lista
  const activos = pedidos.filter((p) => !["ENTREGADO", "CANCELADO"].includes(p.estado));
  const de = (...estados: EstadoPedido[]) => activos.filter((p) => estados.includes(p.estado)).sort((a, b) => a.id - b.id);

  const mover = async (pedido: Pedido, estado: EstadoPedido, motivo?: string) => {
    setError(null);
    try {
      actualizar(await api.cambiarEstado(pedido.id, estado, motivo));
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo actualizar el pedido");
    }
  };

  const cancelar = (pedido: Pedido) => {
    const motivo = prompt(`¿Por qué se cancela el pedido #${pedido.id}?`);
    if (motivo !== null) mover(pedido, "CANCELADO", motivo || undefined);
  };

  // Los pedidos de una mesa con cuenta se cobran al final, desde la pestaña Mesas
  const debeCobrarse = (p: Pedido) => Number(p.saldo) > 0 && p.cuenta_id === null;
  const botonCobrar = (p: Pedido) =>
    debeCobrarse(p) && (
      <Boton variante="secundario" onClick={() => setCobrando(p)}>
        Cobrar
      </Boton>
    );

  const pestaña = (v: Vista, texto: string) => (
    <Boton variante={vista === v ? "primario" : "secundario"} onClick={() => setVista(v)}>
      {texto}
    </Boton>
  );
  const campo = "w-full rounded-lg border border-stone-300 px-2 py-1.5 text-sm";

  return (
    <Layout titulo="Recepción" conectado={conectado}>
      <div className="mb-4 flex flex-wrap gap-2">
        {pestaña("tablero", `Pedidos (${activos.length})`)}
        {pestaña("nuevo", "Tomar pedido")}
        {pestaña("mesas", "Mesas")}
        {pestaña("caja", caja ? "Caja" : "Caja (cerrada)")}
        {pestaña("menu", "Menú y stock")}
        {pestaña("historial", "Historial")}
      </div>
      {error && <div className="mb-4"><Aviso>{error}</Aviso></div>}
      {vista === "tablero" && caja === null && (
        <button className="mb-4 w-full text-left" onClick={() => setVista("caja")}>
          <Aviso>La caja está cerrada. Tocá acá para abrirla, así los cobros en efectivo quedan en el turno.</Aviso>
        </button>
      )}

      {vista === "tablero" && (
        <div className="grid gap-4 md:grid-cols-3">
          <Columna titulo="Por aceptar" cantidad={de("PENDIENTE").length}>
            {de("PENDIENTE").map((p) => (
              <TarjetaPedido
                key={p.id}
                pedido={p}
                destacado
                acciones={
                  <>
                    <Boton onClick={() => mover(p, "CONFIRMADO")}>Aceptar y mandar a cocina</Boton>
                    {botonCobrar(p)}
                    <Boton variante="peligro" onClick={() => cancelar(p)}>Rechazar</Boton>
                  </>
                }
              />
            ))}
          </Columna>
          <Columna titulo="En cocina" cantidad={de("CONFIRMADO", "EN_PREPARACION").length}>
            {de("CONFIRMADO", "EN_PREPARACION").map((p) => (
              <TarjetaPedido
                key={p.id}
                pedido={p}
                acciones={
                  <>
                    {botonCobrar(p)}
                    {p.estado === "CONFIRMADO" && <Boton variante="peligro" onClick={() => cancelar(p)}>Cancelar</Boton>}
                  </>
                }
              />
            ))}
          </Columna>
          <Columna titulo="Listos para entregar" cantidad={de("LISTO").length}>
            {de("LISTO").map((p) => (
              <TarjetaPedido
                key={p.id}
                pedido={p}
                destacado
                acciones={
                  <>
                    {botonCobrar(p)}
                    <Boton
                      variante="exito"
                      disabled={debeCobrarse(p)}
                      title={debeCobrarse(p) ? "Primero hay que cobrarlo" : undefined}
                      onClick={() => mover(p, "ENTREGADO")}
                    >
                      Entregar
                    </Boton>
                  </>
                }
              />
            ))}
          </Columna>
        </div>
      )}

      {vista === "nuevo" && (
        <MenuCarrito
          textoConfirmar="Mandar a cocina"
          extras={
            <div className="space-y-2 border-t pt-3">
              <input className={campo} placeholder="Nombre del cliente" value={nombre} onChange={(e) => setNombre(e.target.value)} />
              <select className={campo} value={tipo} onChange={(e) => setTipo(e.target.value as TipoPedido)}>
                <option value="MOSTRADOR">Mostrador</option>
                <option value="PARA_LLEVAR">Para llevar</option>
                <option value="MESA">Mesa</option>
              </select>
              {tipo === "MESA" && mesasActivas.length > 0 && (
                <select className={campo} value={mesaId} onChange={(e) => setMesaId(e.target.value)}>
                  <option value="">Elegí la mesa</option>
                  {mesasActivas.map((m) => (
                    <option key={m.id} value={m.id}>Mesa {m.nombre} ({m.estado === "LIBRE" ? "libre, se abre la cuenta" : "cuenta abierta"})</option>
                  ))}
                </select>
              )}
              {tipo === "MESA" && mesasActivas.length === 0 && (
                <input className={campo} placeholder="Número de mesa" value={mesa} onChange={(e) => setMesa(e.target.value)} />
              )}
              <input className={campo} placeholder="Nota (opcional)" value={notas} onChange={(e) => setNotas(e.target.value)} />
            </div>
          }
          alConfirmar={async (items) => {
            const conMesa = tipo === "MESA" && mesasActivas.length > 0;
            if (conMesa && !mesaId) throw new Error("Elegí la mesa");
            const pedido = await api.crearPedido({
              items: items.map((i) => ({ producto_id: i.producto.id, cantidad: i.cantidad, notas: i.notas })),
              tipo,
              mesa: tipo === "MESA" && !conMesa ? mesa : null,
              mesa_id: conMesa ? Number(mesaId) : null,
              notas,
              nombre_cliente: nombre,
            });
            actualizar(pedido);
            setNombre("");
            setMesa("");
            setMesaId("");
            setNotas("");
            if (pedido.cuenta_id !== null) {
              setVista("mesas"); // la mesa paga al final
            } else {
              setVista("tablero");
              setCobrando(pedido);
            }
          }}
        />
      )}

      {vista === "mesas" && (
        <PanelMesas
          alPedirParaMesa={(m) => {
            setTipo("MESA");
            setMesaId(String(m.id));
            setVista("nuevo");
          }}
        />
      )}
      {vista === "caja" && <PanelCaja />}
      {vista === "menu" && <AdminMenu />}
      {vista === "historial" && <Historial />}

      {cobrando && <ModalCobro pedido={cobrando} alCerrar={() => setCobrando(null)} alCobrar={actualizar} />}
    </Layout>
  );
}
