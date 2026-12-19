import { useState, type FormEvent } from "react";
import { admin } from "../../api/cliente";
import type { Compra, EstadoCompra } from "../../api/tipos";
import { Aviso, Boton, campo, Tarjeta } from "../../components/ui";
import { useEnVivo } from "../../hooks/useEnVivo";
import { useDialogos } from "../../components/Dialogos";
import { fecha, NOMBRE_UNIDAD, numero, plata } from "../../utils/formato";

type Fila = { insumo_id: string; cantidad: string; costo_unitario: string };
const FILA_VACIA: Fila = { insumo_id: "", cantidad: "", costo_unitario: "" };

const ESTILO_ESTADO: Record<EstadoCompra, string> = {
  PEDIDA: "bg-amber-100 dark:bg-amber-400/15 text-amber-800 dark:text-amber-200",
  RECIBIDA: "bg-emerald-100 dark:bg-emerald-400/15 text-emerald-800 dark:text-emerald-200",
  ANULADA: "bg-stone-200 dark:bg-carbon-700 text-stone-600 dark:text-stone-300",
};

export function ComprasAdmin() {
  const [filtro, setFiltro] = useState<"todas" | "pendientes" | "a_pagar">("todas");
  const { datos, error, recargar } = useEnVivo(
    () => Promise.all([admin.compras(), admin.proveedores(), admin.insumos()]),
    ["compras_actualizadas", "proveedores_actualizados", "stock_actualizado"],
  );
  const [compras, proveedores, insumos] = datos ?? [[], [], []];

  const [proveedorId, setProveedorId] = useState("");
  const [factura, setFactura] = useState("");
  const [recibida, setRecibida] = useState(true);
  const [filas, setFilas] = useState<Fila[]>([{ ...FILA_VACIA }]);
  const [errorForm, setErrorForm] = useState<string | null>(null);

  const totalNueva = filas.reduce((s, f) => s + Number(f.cantidad || 0) * Number(f.costo_unitario || 0), 0);
  const nombreProveedor = (id: number) => proveedores.find((p) => p.id === id)?.nombre ?? `#${id}`;
  const visibles = compras.filter((c) =>
    filtro === "pendientes" ? c.estado === "PEDIDA" : filtro === "a_pagar" ? c.estado === "RECIBIDA" && !c.pagada : true,
  );

  const cambiarFila = (i: number, cambios: Partial<Fila>) => {
    setFilas((actual) => actual.map((f, j) => (j === i ? { ...f, ...cambios } : f)));
    // Al elegir un insumo, se propone su último costo
    if (cambios.insumo_id) {
      const insumo = insumos.find((x) => x.id === Number(cambios.insumo_id));
      if (insumo) setFilas((actual) => actual.map((f, j) => (j === i && !f.costo_unitario ? { ...f, costo_unitario: insumo.costo_unitario } : f)));
    }
  };

  const crear = async (e: FormEvent) => {
    e.preventDefault();
    setErrorForm(null);
    const items = filas.filter((f) => f.insumo_id && f.cantidad);
    if (!items.length) return setErrorForm("Agregá al menos un insumo");
    try {
      await admin.crearCompra({
        proveedor_id: Number(proveedorId),
        numero_factura: factura || undefined,
        recibida,
        items: items.map((f) => ({ insumo_id: Number(f.insumo_id), cantidad: f.cantidad, costo_unitario: f.costo_unitario || "0" })),
      });
      setFilas([{ ...FILA_VACIA }]);
      setFactura("");
      recargar();
    } catch (err) {
      setErrorForm(err instanceof Error ? err.message : "No se pudo guardar la compra");
    }
  };

  const dialogos = useDialogos();

  const accion = async (fn: () => Promise<Compra>, pregunta?: { titulo: string; confirmar: string; peligro?: boolean }) => {
    if (pregunta && !(await dialogos.confirmar(pregunta))) return;
    try {
      await fn();
      recargar();
    } catch (err) {
      await dialogos.avisar("No se pudo actualizar la compra", err instanceof Error ? err.message : undefined);
    }
  };

  return (
    <div className="space-y-4">
      {error && <Aviso>{error}</Aviso>}
      <Tarjeta titulo="Nueva compra a proveedor">
        <form onSubmit={crear} className="space-y-3">
          <div className="grid gap-2 md:grid-cols-3">
            <select className={campo} value={proveedorId} onChange={(e) => setProveedorId(e.target.value)} required>
              <option value="">Elegí el proveedor</option>
              {proveedores.filter((p) => p.activo).map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
            </select>
            <input aria-label="Nº de factura (opcional)" className={campo} placeholder="Nº de factura (opcional)" value={factura} onChange={(e) => setFactura(e.target.value)} />
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={recibida} onChange={(e) => setRecibida(e.target.checked)} />
              Ya llegó la mercadería (suma al stock ahora)
            </label>
          </div>
          {filas.map((f, i) => {
            const insumo = insumos.find((x) => x.id === Number(f.insumo_id));
            return (
              <div key={i} className="grid grid-cols-[1fr_110px_130px_auto] items-center gap-2">
                <select className={campo} value={f.insumo_id} onChange={(e) => cambiarFila(i, { insumo_id: e.target.value })}>
                  <option value="">Insumo</option>
                  {insumos.filter((x) => x.activo).map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}
                </select>
                <input className={campo} type="number" min="0.001" step="0.001" placeholder={`Cant. ${insumo ? NOMBRE_UNIDAD[insumo.unidad] : ""}`} value={f.cantidad} onChange={(e) => cambiarFila(i, { cantidad: e.target.value })} />
                <input aria-label="Costo unitario" className={campo} type="number" min="0" step="0.01" placeholder="Costo unitario" value={f.costo_unitario} onChange={(e) => cambiarFila(i, { costo_unitario: e.target.value })} />
                <button type="button" className="px-2 text-stone-400 dark:text-stone-400 hover:text-red-600 dark:hover:text-red-400" onClick={() => setFilas(filas.length > 1 ? filas.filter((_, j) => j !== i) : [{ ...FILA_VACIA }])}>✕</button>
              </div>
            );
          })}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Boton type="button" variante="secundario" onClick={() => setFilas([...filas, { ...FILA_VACIA }])}>+ Otro insumo</Boton>
            <div className="flex items-center gap-3">
              <span className="font-semibold">Total {plata(totalNueva)}</span>
              <Boton type="submit">Guardar compra</Boton>
            </div>
          </div>
          {errorForm && <Aviso>{errorForm}</Aviso>}
        </form>
      </Tarjeta>

      <div className="flex gap-2">
        {([["todas", "Todas"], ["pendientes", "Por recibir"], ["a_pagar", "Por pagar"]] as const).map(([v, n]) => (
          <Boton key={v} variante={filtro === v ? "primario" : "secundario"} onClick={() => setFiltro(v)}>{n}</Boton>
        ))}
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        {visibles.map((c) => (
          <article key={c.id} className="rounded-2xl bg-white dark:bg-carbon-800 p-4 shadow-tarjeta ring-1 ring-stone-900/[0.07] dark:ring-white/[0.08]">
            <header className="mb-2 flex items-start justify-between gap-2">
              <div>
                <p className="font-bold">Compra #{c.id} · {nombreProveedor(c.proveedor_id)}</p>
                <p className="text-xs text-stone-500 dark:text-stone-400">
                  {fecha(c.creado_en)}{c.numero_factura && ` · Factura ${c.numero_factura}`}
                </p>
              </div>
              <div className="flex flex-col items-end gap-1">
                <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${ESTILO_ESTADO[c.estado]}`}>{c.estado.toLowerCase()}</span>
                {c.estado !== "ANULADA" && (
                  <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${c.pagada ? "bg-emerald-100 dark:bg-emerald-400/15 text-emerald-800 dark:text-emerald-200" : "bg-orange-100 dark:bg-orange-400/15 text-orange-800 dark:text-orange-200"}`}>
                    {c.pagada ? `pagada ${c.fecha_pago ? fecha(c.fecha_pago) : ""}` : "sin pagar"}
                  </span>
                )}
              </div>
            </header>
            <ul className="text-sm">
              {c.items.map((i) => (
                <li key={i.id} className="flex justify-between">
                  <span>{numero(i.cantidad)} × {i.nombre_insumo}</span>
                  <span className="text-stone-600 dark:text-stone-300">{plata(Number(i.cantidad) * Number(i.costo_unitario))}</span>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-right font-semibold">{plata(c.total)}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {c.estado === "PEDIDA" && <Boton variante="exito" onClick={() => accion(() => admin.recibirCompra(c.id))}>Llegó, sumar al stock</Boton>}
              {c.estado !== "ANULADA" && !c.pagada && (
                <Boton variante="secundario" onClick={() => accion(() => admin.pagarCompra(c.id), { titulo: `¿Marcar como pagada la compra #${c.id} por ${plata(c.total)}?`, confirmar: "Marcar pagada" })}>
                  Marcar pagada
                </Boton>
              )}
              {c.estado === "PEDIDA" && !c.pagada && (
                <Boton variante="peligro" onClick={() => accion(() => admin.anularCompra(c.id), { titulo: `¿Anular la compra #${c.id}?`, confirmar: "Anular compra", peligro: true })}>Anular</Boton>
              )}
            </div>
          </article>
        ))}
      </div>
      {!visibles.length && <p className="text-sm text-stone-500 dark:text-stone-400">No hay compras para mostrar.</p>}
    </div>
  );
}
