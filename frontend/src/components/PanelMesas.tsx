import { useEffect, useState, type ReactNode } from "react";
import { api, operacion } from "../api/cliente";
import type { Cuenta, EstadoMesa, MetodoPago, Mesa } from "../api/tipos";
import { useEnVivo } from "../hooks/useEnVivo";
import { useTiempoReal } from "../hooks/useTiempoReal";
import { hace, NOMBRE_METODO, plata } from "../utils/formato";
import { TarjetaPedido } from "./TarjetaPedido";
import { Aviso, Boton, campo } from "./ui";

const EVENTOS_MESAS = ["mesas_actualizadas", "pedido_creado", "estado_cambiado", "pago_registrado"] as const;

export function useMesas() {
  return useEnVivo(() => operacion.mesas(), [...EVENTOS_MESAS]);
}

const ESTILO_MESA: Record<EstadoMesa, { caja: string; texto: string }> = {
  LIBRE: { caja: "bg-white ring-stone-200", texto: "Libre" },
  OCUPADA: { caja: "bg-sky-50 ring-sky-300", texto: "Ocupada" },
  POR_COBRAR: { caja: "bg-amber-50 ring-amber-400", texto: "Pidió la cuenta" },
  FUERA_DE_SERVICIO: { caja: "bg-stone-100 ring-stone-200 opacity-60", texto: "Fuera de servicio" },
};

/** Plano de mesas: abrir una mesa, ver su cuenta, dividirla y cobrarla. */
export function PanelMesas({ alPedirParaMesa }: { alPedirParaMesa?: (mesa: Mesa) => void }) {
  const { datos: mesas, error, recargar } = useMesas();
  const [abierta, setAbierta] = useState<number | null>(null);
  const [errorAccion, setErrorAccion] = useState<string | null>(null);

  const abrirMesa = async (mesa: Mesa) => {
    const respuesta = prompt(`¿Cuántas personas se sientan en la mesa ${mesa.nombre}?`, "2");
    if (respuesta === null) return;
    setErrorAccion(null);
    try {
      const cuenta = await operacion.abrirMesa(mesa.id, Math.max(1, Number(respuesta) || 1));
      recargar();
      setAbierta(cuenta.id);
    } catch (e) {
      setErrorAccion(e instanceof Error ? e.message : "No se pudo abrir la mesa");
    }
  };

  if (error) return <Aviso>{error}</Aviso>;
  if (!mesas) return <p className="text-stone-500">Cargando mesas…</p>;
  if (!mesas.length) return <p className="text-stone-500">Todavía no hay mesas. El admin las carga en la pestaña Mesas.</p>;

  const zonas = [...new Set(mesas.map((m) => m.zona))];

  return (
    <div className="space-y-4">
      {errorAccion && <Aviso>{errorAccion}</Aviso>}
      {zonas.map((zona) => (
        <section key={zona}>
          <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-stone-500">{zona}</h3>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {mesas.filter((m) => m.zona === zona).map((m) => (
              <div key={m.id} className={`rounded-xl p-3 shadow-sm ring-1 ${ESTILO_MESA[m.estado].caja}`}>
                <p className="text-lg font-bold">Mesa {m.nombre}</p>
                <p className="text-xs text-stone-600">
                  {ESTILO_MESA[m.estado].texto}
                  {m.comensales ? ` · ${m.comensales} pers.` : ` · ${m.capacidad} lugares`}
                </p>
                {m.cuenta_id && (
                  <p className="mt-1 text-sm">
                    {plata(m.total)}
                    {Number(m.saldo) > 0 && Number(m.saldo) !== Number(m.total) && (
                      <span className="text-orange-700"> (falta {plata(m.saldo)})</span>
                    )}
                    {m.abierta_en && <span className="block text-xs text-stone-500">Abierta {hace(m.abierta_en)}</span>}
                    {m.pedidos_en_curso > 0 && <span className="block text-xs text-sky-700">{m.pedidos_en_curso} pedido(s) en curso</span>}
                  </p>
                )}
                <div className="mt-2 flex flex-wrap gap-1">
                  {m.estado === "LIBRE" && <Boton className="w-full" onClick={() => abrirMesa(m)}>Abrir</Boton>}
                  {m.cuenta_id && <Boton variante="secundario" className="w-full" onClick={() => setAbierta(m.cuenta_id)}>Ver cuenta</Boton>}
                  {m.cuenta_id && alPedirParaMesa && (
                    <Boton variante="secundario" className="w-full" onClick={() => alPedirParaMesa(m)}>Agregar pedido</Boton>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      ))}
      {abierta !== null && <ModalCuenta cuentaId={abierta} alCerrar={() => { setAbierta(null); recargar(); }} />}
    </div>
  );
}

function ModalCuenta({ cuentaId, alCerrar }: { cuentaId: number; alCerrar: () => void }) {
  const [cuenta, setCuenta] = useState<Cuenta | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [partes, setPartes] = useState("2");
  const [montosDivision, setMontosDivision] = useState<string[]>([]);
  const [items, setItems] = useState<Set<number>>(new Set());
  const [metodo, setMetodo] = useState<MetodoPago>("EFECTIVO");
  const [monto, setMonto] = useState("");
  const [vuelto, setVuelto] = useState<string | null>(null);

  const cargar = () =>
    operacion.cuenta(cuentaId).then((c) => {
      setCuenta(c);
      setMonto((m) => m || c.saldo);
    }).catch((e) => setError(e instanceof Error ? e.message : "No se pudo cargar la cuenta"));

  useEffect(() => {
    cargar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cuentaId]);
  useTiempoReal((e) => {
    if (e.evento === "conectado" || e.evento === "mesas_actualizadas" || ("pedido" in e)) cargar();
  });

  const accion = async (hacer: () => Promise<unknown>) => {
    setError(null);
    try {
      await hacer();
      await cargar();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo completar la acción");
    }
  };

  if (!cuenta) {
    return <Fondo alCerrar={alCerrar}>{error ? <Aviso>{error}</Aviso> : <p>Cargando…</p>}</Fondo>;
  }

  const vigentes = cuenta.pedidos.filter((p) => p.estado !== "CANCELADO");
  const todosLosItems = vigentes.flatMap((p) => p.items);
  const enCurso = vigentes.filter((p) => !["ENTREGADO", "CANCELADO"].includes(p.estado));
  const cerrada = cuenta.estado === "CERRADA";

  const dividirEnPartes = () =>
    accion(async () => {
      const r = await operacion.dividir(cuenta.id, { partes: Number(partes) });
      setMontosDivision(r.montos);
      setMonto(r.montos[0]);
    });
  const dividirPorItems = () =>
    accion(async () => {
      const r = await operacion.dividir(cuenta.id, { item_ids: [...items] });
      setMontosDivision([]);
      setMonto(r.montos[0]);
    });
  const cobrar = () =>
    accion(async () => {
      const r = await operacion.cobrarCuenta(cuenta.id, metodo, monto);
      setVuelto(Number(r.vuelto) > 0 ? r.vuelto : null);
      setItems(new Set());
      setMonto(montosDivision.length ? montosDivision[0] : r.cuenta.saldo);
    });

  return (
    <Fondo alCerrar={alCerrar}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold">Mesa {cuenta.mesa}</h2>
          <p className="text-sm text-stone-600">{cuenta.comensales} persona(s) · abierta {hace(cuenta.abierta_en)}</p>
        </div>
        <button className="text-stone-400 hover:text-stone-700" onClick={alCerrar} title="Cerrar">✕</button>
      </div>

      <div className="grid grid-cols-3 gap-2 text-center text-sm">
        <div className="rounded-lg bg-stone-100 p-2">Total<br /><strong>{plata(cuenta.total)}</strong></div>
        <div className="rounded-lg bg-stone-100 p-2">Pagado<br /><strong>{plata(cuenta.pagado)}</strong></div>
        <div className="rounded-lg bg-orange-50 p-2">Falta<br /><strong>{plata(cuenta.saldo)}</strong></div>
      </div>

      {error && <Aviso>{error}</Aviso>}
      {vuelto && <Aviso tipo="ok">Vuelto: {plata(vuelto)}</Aviso>}

      <div className="max-h-64 space-y-2 overflow-y-auto">
        {cuenta.pedidos.map((p) => <TarjetaPedido key={p.id} pedido={p} mostrarPago={false} />)}
        {!cuenta.pedidos.length && <p className="text-sm text-stone-500">Todavía no pidieron nada.</p>}
      </div>

      {!cerrada && Number(cuenta.saldo) > 0 && (
        <section className="space-y-2 rounded-xl bg-stone-50 p-3">
          <h3 className="font-semibold">Dividir la cuenta</h3>
          <div className="flex flex-wrap items-center gap-2">
            <input className={`${campo} w-20`} type="number" min="2" max="50" value={partes} onChange={(e) => setPartes(e.target.value)} />
            <Boton variante="secundario" onClick={dividirEnPartes} disabled={Number(partes) < 2}>En partes iguales</Boton>
          </div>
          {montosDivision.length > 0 && (
            <p className="text-sm">Cada uno paga: {montosDivision.map((m, i) => (
              <button key={i} className="mr-1 rounded bg-white px-1 underline" onClick={() => setMonto(m)}>{plata(m)}</button>
            ))}</p>
          )}
          <details>
            <summary className="cursor-pointer text-sm text-stone-600">Por lo que consumió cada uno</summary>
            <ul className="mt-1 space-y-1 text-sm">
              {todosLosItems.map((i) => (
                <li key={i.id}>
                  <label className="flex items-center gap-2">
                    <input type="checkbox" checked={items.has(i.id)} onChange={(e) => {
                      const copia = new Set(items);
                      if (e.target.checked) copia.add(i.id);
                      else copia.delete(i.id);
                      setItems(copia);
                    }} />
                    {i.cantidad}× {i.nombre_producto} · {plata(Number(i.precio_unitario) * i.cantidad)}
                  </label>
                </li>
              ))}
            </ul>
            <Boton variante="secundario" className="mt-1" disabled={!items.size} onClick={dividirPorItems}>Calcular lo marcado</Boton>
          </details>
        </section>
      )}

      {!cerrada && Number(cuenta.saldo) > 0 && (
        <section className="space-y-2">
          <h3 className="font-semibold">Cobrar</h3>
          <div className="grid grid-cols-2 gap-2">
            <select className={campo} value={metodo} onChange={(e) => setMetodo(e.target.value as MetodoPago)}>
              {Object.entries(NOMBRE_METODO).map(([v, n]) => <option key={v} value={v}>{n}</option>)}
            </select>
            <input className={campo} type="number" min="0.01" step="0.01" value={monto} onChange={(e) => setMonto(e.target.value)} />
          </div>
          <Boton className="w-full" disabled={!Number(monto)} onClick={cobrar}>Registrar cobro de {plata(monto || 0)}</Boton>
        </section>
      )}

      {!cerrada && (
        <div className="flex flex-wrap gap-2 border-t pt-3">
          {cuenta.estado === "ABIERTA" && (
            <Boton variante="secundario" onClick={() => accion(() => operacion.pedirCuenta(cuenta.id))}>Pidió la cuenta</Boton>
          )}
          <Boton variante="exito" disabled={Number(cuenta.saldo) > 0 || enCurso.length > 0}
            title={enCurso.length ? "Hay pedidos sin entregar" : Number(cuenta.saldo) > 0 ? "Falta cobrar" : undefined}
            onClick={() => accion(async () => { await operacion.cerrarCuenta(cuenta.id); alCerrar(); })}>
            Cerrar mesa
          </Boton>
          {enCurso.some((p) => p.estado === "LISTO") && (
            <Boton variante="secundario" onClick={() => accion(async () => {
              for (const p of enCurso.filter((x) => x.estado === "LISTO")) await api.cambiarEstado(p.id, "ENTREGADO");
            })}>Marcar listos como entregados</Boton>
          )}
        </div>
      )}
      {cerrada && <Aviso tipo="ok">La mesa quedó libre.</Aviso>}
    </Fondo>
  );
}

function Fondo({ alCerrar, children }: { alCerrar: () => void; children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-20 flex items-center justify-center bg-black/40 p-4" onClick={alCerrar}>
      <div className="max-h-[90vh] w-full max-w-lg space-y-3 overflow-y-auto rounded-2xl bg-white p-5" onClick={(e) => e.stopPropagation()}>
        {children}
      </div>
    </div>
  );
}
