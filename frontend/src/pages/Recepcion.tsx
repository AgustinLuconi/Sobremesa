import { useState } from "react";
import { api } from "../api/cliente";
import type { EstadoPedido, Pedido, TipoPedido } from "../api/tipos";
import { AdminMenu } from "../components/AdminMenu";
import { useDialogos } from "../components/Dialogos";
import { Layout } from "../components/Layout";
import { MenuCarrito } from "../components/MenuCarrito";
import { ModalCobro } from "../components/ModalCobro";
import { PanelCaja, useCaja } from "../components/PanelCaja";
import { PanelMesas, useMesas } from "../components/PanelMesas";
import { TarjetaPedido } from "../components/TarjetaPedido";
import { Aviso, Boton, Campo, campo, Cargando, Columna, Pestanas, Vacio } from "../components/ui";
import { usePedidos } from "../hooks/usePedidos";
import { sonar } from "../utils/formato";

type Vista = "tablero" | "nuevo" | "mesas" | "caja" | "menu" | "historial";

function Historial() {
  const { pedidos, cargando } = usePedidos({ estados: ["ENTREGADO", "CANCELADO"] });
  if (cargando) return <Cargando />;
  if (!pedidos.length) return <Vacio titulo="Todavía no hay pedidos cerrados">Acá aparecen los entregados y los cancelados.</Vacio>;
  return (
    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
      {pedidos.map((p) => <TarjetaPedido key={p.id} pedido={p} />)}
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
  const { datos: caja, cargado: cajaCargada } = useCaja();
  const { datos: mesas } = useMesas();
  const mesasActivas = (mesas ?? []).filter((m) => m.activa);
  const [nombre, setNombre] = useState("");
  const [notas, setNotas] = useState("");
  const [moviendo, setMoviendo] = useState<number | null>(null);
  const { pedirTexto } = useDialogos();

  const { pedidos, cargando, conectado, actualizar } = usePedidos({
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
    setMoviendo(pedido.id);
    try {
      actualizar(await api.cambiarEstado(pedido.id, estado, motivo));
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo actualizar el pedido");
    } finally {
      setMoviendo(null);
    }
  };

  const cancelar = async (pedido: Pedido) => {
    const motivo = await pedirTexto({
      titulo: pedido.estado === "PENDIENTE" ? `Rechazar el pedido #${pedido.id}` : `Cancelar el pedido #${pedido.id}`,
      mensaje: Number(pedido.pagado) > 0 ? "Ya tiene cobros: se registra la devolución." : undefined,
      etiqueta: "Motivo (opcional)",
      confirmar: pedido.estado === "PENDIENTE" ? "Rechazar pedido" : "Cancelar pedido",
    });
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

  // Hasta que no responde el backend no se sabe si la caja está cerrada
  const cajaCerrada = cajaCargada && caja === null;

  return (
    <Layout titulo="Recepción" conectado={conectado}>
      <Pestanas
        etiqueta="Secciones de recepción"
        activa={vista}
        alCambiar={setVista}
        pestanas={[
          { valor: "tablero", texto: "Pedidos", contador: activos.length },
          { valor: "nuevo", texto: "Tomar pedido" },
          { valor: "mesas", texto: "Mesas" },
          { valor: "caja", texto: cajaCerrada ? "Caja cerrada" : "Caja", alerta: cajaCerrada },
          { valor: "menu", texto: "Menú y stock" },
          { valor: "historial", texto: "Historial" },
        ]}
      />
      {error && <div className="mb-4"><Aviso alCerrar={() => setError(null)}>{error}</Aviso></div>}
      {vista === "tablero" && cajaCerrada && (
        <div className="mb-4">
          <Aviso tipo="alerta">
            <span className="flex flex-wrap items-center justify-between gap-2">
              La caja está cerrada. Abrila para que los cobros en efectivo queden en el turno.
              <Boton tamano="sm" variante="secundario" onClick={() => setVista("caja")}>Abrir caja</Boton>
            </span>
          </Aviso>
        </div>
      )}

      {vista === "tablero" && cargando && <Cargando />}
      {vista === "tablero" && !cargando && (
        <div className="grid items-start gap-4 md:grid-cols-3">
          <Columna titulo="Por aceptar" cantidad={de("PENDIENTE").length} vacio="No hay pedidos nuevos">
            {de("PENDIENTE").map((p) => (
              <TarjetaPedido
                key={p.id}
                pedido={p}
                destacado
                mostrarEstado={false}
                acciones={
                  <>
                    <Boton className="flex-1" title="Aceptar y mandar a cocina" disabled={moviendo === p.id} onClick={() => mover(p, "CONFIRMADO")}>Aceptar</Boton>
                    {botonCobrar(p)}
                    <Boton variante="peligro" onClick={() => cancelar(p)}>Rechazar</Boton>
                  </>
                }
              />
            ))}
          </Columna>
          <Columna titulo="En cocina" cantidad={de("CONFIRMADO", "EN_PREPARACION").length} vacio="Cocina sin pedidos" className="order-3 md:order-none">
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
          <Columna titulo="Listos para entregar" cantidad={de("LISTO").length} vacio="Nada para entregar" className="order-2 md:order-none">
            {de("LISTO").map((p) => (
              <TarjetaPedido
                key={p.id}
                pedido={p}
                destacado
                mostrarEstado={false}
                acciones={
                  <>
                    {botonCobrar(p)}
                    <Boton
                      variante="exito"
                      className="flex-1"
                      disabled={debeCobrarse(p) || moviendo === p.id}
                      title={debeCobrarse(p) ? "Primero hay que cobrarlo" : undefined}
                      onClick={() => mover(p, "ENTREGADO")}
                    >
                      Entregar
                    </Boton>
                    {debeCobrarse(p) && <p className="w-full text-xs text-stone-500 dark:text-stone-400">Para entregarlo, primero hay que cobrarlo.</p>}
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
            <div className="space-y-3 border-t border-stone-200 dark:border-white/10 pt-4">
              <Campo etiqueta="Nombre del cliente">
                <input className={campo} autoComplete="off" value={nombre} onChange={(e) => setNombre(e.target.value)} />
              </Campo>
              <Campo etiqueta="Tipo de pedido">
                <select className={campo} value={tipo} onChange={(e) => setTipo(e.target.value as TipoPedido)}>
                  <option value="MOSTRADOR">Mostrador</option>
                  <option value="PARA_LLEVAR">Para llevar</option>
                  <option value="MESA">Mesa</option>
                </select>
              </Campo>
              {tipo === "MESA" && mesasActivas.length > 0 && (
                <Campo etiqueta="Mesa">
                  <select className={campo} value={mesaId} onChange={(e) => setMesaId(e.target.value)}>
                    <option value="">Elegí la mesa</option>
                    {mesasActivas.map((m) => (
                      <option key={m.id} value={m.id}>Mesa {m.nombre} ({m.estado === "LIBRE" ? "libre, se abre la cuenta" : "cuenta abierta"})</option>
                    ))}
                  </select>
                </Campo>
              )}
              {tipo === "MESA" && mesasActivas.length === 0 && (
                <Campo etiqueta="Número de mesa">
                  <input className={campo} inputMode="numeric" value={mesa} onChange={(e) => setMesa(e.target.value)} />
                </Campo>
              )}
              <Campo etiqueta="Nota (opcional)">
                <input className={campo} value={notas} onChange={(e) => setNotas(e.target.value)} />
              </Campo>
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
