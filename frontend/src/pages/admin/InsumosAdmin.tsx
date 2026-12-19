import { Fragment, useState, type FormEvent } from "react";
import { admin } from "../../api/cliente";
import type { Insumo, Movimiento, UnidadMedida } from "../../api/tipos";
import { Aviso, Boton, Campo, campo, campoChico, Tabla, Tarjeta } from "../../components/ui";
import { useEnVivo } from "../../hooks/useEnVivo";
import { useDialogos } from "../../components/Dialogos";
import { fecha, hora, NOMBRE_UNIDAD, numero, plata } from "../../utils/formato";

const VACIO = { nombre: "", unidad: "UNIDAD" as UnidadMedida, stock_actual: "0", stock_minimo: "0", costo_unitario: "0", proveedor_id: "" };

function Ajuste({ insumo, alTerminar }: { insumo: Insumo; alTerminar: () => void }) {
  const [cantidad, setCantidad] = useState("");
  const [motivo, setMotivo] = useState("Conteo de inventario");
  const [error, setError] = useState<string | null>(null);
  const [movimientos, setMovimientos] = useState<Movimiento[] | null>(null);

  const guardar = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await admin.ajustarStock(insumo.id, cantidad, motivo);
      alTerminar();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo ajustar");
    }
  };

  return (
    <div className="space-y-2 bg-stone-50 dark:bg-white/[0.03] p-3">
      <form onSubmit={guardar} className="flex flex-wrap items-center gap-2">
        <input aria-label="+5 o -2" className={`${campo} w-32`} type="number" step="0.001" placeholder="+5 o -2" value={cantidad} onChange={(e) => setCantidad(e.target.value)} required />
        <input className={`${campo} w-64`} value={motivo} onChange={(e) => setMotivo(e.target.value)} minLength={3} required />
        <Boton type="submit">Ajustar</Boton>
        <Boton type="button" variante="secundario" onClick={() => admin.movimientos(insumo.id).then(setMovimientos)}>Ver movimientos</Boton>
        <Boton type="button" variante="secundario" onClick={alTerminar}>Cerrar</Boton>
      </form>
      {error && <Aviso>{error}</Aviso>}
      {movimientos && (
        <ul className="max-h-48 space-y-1 overflow-y-auto text-xs">
          {movimientos.map((m) => (
            <li key={m.id} className="flex gap-3">
              <span className="w-28 text-stone-500 dark:text-stone-400">{fecha(m.creado_en)} {hora(m.creado_en)}</span>
              <span className={`w-16 text-right font-medium ${Number(m.cantidad) < 0 ? "text-red-700 dark:text-red-300" : "text-emerald-700 dark:text-emerald-300"}`}>
                {Number(m.cantidad) > 0 ? "+" : ""}{numero(m.cantidad)}
              </span>
              <span>{m.motivo}</span>
            </li>
          ))}
          {!movimientos.length && <li className="text-stone-500 dark:text-stone-400">Sin movimientos</li>}
        </ul>
      )}
    </div>
  );
}

export function InsumosAdmin() {
  const { datos, error, recargar } = useEnVivo(
    () => Promise.all([admin.insumos(), admin.proveedores()]),
    ["stock_actualizado", "proveedores_actualizados"],
  );
  const [form, setForm] = useState(VACIO);
  const [errorForm, setErrorForm] = useState<string | null>(null);
  const [abierto, setAbierto] = useState<number | null>(null);
  const [soloBajo, setSoloBajo] = useState(false);
  const [insumos, proveedores] = datos ?? [[], []];
  const nombreProveedor = (id: number | null) => proveedores.find((p) => p.id === id)?.nombre ?? "—";
  const visibles = soloBajo ? insumos.filter((i) => i.bajo_stock) : insumos;

  const crear = async (e: FormEvent) => {
    e.preventDefault();
    setErrorForm(null);
    try {
      await admin.crearInsumo({ ...form, proveedor_id: form.proveedor_id ? Number(form.proveedor_id) : null });
      setForm(VACIO);
      recargar();
    } catch (err) {
      setErrorForm(err instanceof Error ? err.message : "No se pudo crear");
    }
  };

  const { avisar } = useDialogos();

  const editar = async (insumo: Insumo, cambios: Partial<Insumo>) => {
    try {
      await admin.editarInsumo(insumo.id, cambios);
      recargar();
    } catch (err) {
      await avisar("No se pudo guardar", err instanceof Error ? err.message : undefined);
    }
  };

  return (
    <div className="space-y-4">
      {error && <Aviso>{error}</Aviso>}
      <Tarjeta titulo="Nuevo insumo">
        <form onSubmit={crear} className="grid items-end gap-3 sm:grid-cols-2 md:grid-cols-7">
          <Campo etiqueta="Nombre" className="sm:col-span-2">
            <input className={campo} value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} required minLength={2} />
          </Campo>
          <Campo etiqueta="Unidad">
            <select className={campo} value={form.unidad} onChange={(e) => setForm({ ...form, unidad: e.target.value as UnidadMedida })}>
              {Object.entries(NOMBRE_UNIDAD).map(([v, n]) => <option key={v} value={v}>{n}</option>)}
            </select>
          </Campo>
          <Campo etiqueta="Stock actual">
            <input className={campo} type="number" inputMode="decimal" min="0" step="0.001" value={form.stock_actual} onChange={(e) => setForm({ ...form, stock_actual: e.target.value })} />
          </Campo>
          <Campo etiqueta="Stock mínimo">
            <input className={campo} type="number" inputMode="decimal" min="0" step="0.001" value={form.stock_minimo} onChange={(e) => setForm({ ...form, stock_minimo: e.target.value })} />
          </Campo>
          <Campo etiqueta="Proveedor">
            <select className={campo} value={form.proveedor_id} onChange={(e) => setForm({ ...form, proveedor_id: e.target.value })}>
              <option value="">Sin proveedor</option>
              {proveedores.filter((p) => p.activo).map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
            </select>
          </Campo>
          <Boton type="submit">Agregar</Boton>
        </form>
        {errorForm && <div className="mt-2"><Aviso>{errorForm}</Aviso></div>}
      </Tarjeta>

      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={soloBajo} onChange={(e) => setSoloBajo(e.target.checked)} />
        Ver solo los que están por debajo del mínimo
      </label>

      <Tabla encabezados={["Insumo", "Stock", "Mínimo", "Último costo", "Proveedor", ""]}>
        {visibles.map((i) => (
          <Fragment key={i.id}>
            <tr className={i.bajo_stock ? "bg-red-50 dark:bg-red-400/10" : ""}>
              <td className="p-3 font-medium">
                {i.nombre}
                {!i.activo && <span className="ml-2 text-xs text-stone-500 dark:text-stone-400">(dado de baja)</span>}
              </td>
              <td className={`p-3 ${i.bajo_stock ? "font-semibold text-red-700 dark:text-red-300" : ""}`}>
                {numero(i.stock_actual)} {NOMBRE_UNIDAD[i.unidad]}
              </td>
              <td className="p-3">
                <input
                  aria-label={`Stock mínimo de ${i.nombre}`}
                  className={`${campoChico} w-24`}
                  type="number"
                  min="0"
                  step="0.001"
                  defaultValue={Number(i.stock_minimo)}
                  onBlur={(e) => Number(e.target.value) !== Number(i.stock_minimo) && editar(i, { stock_minimo: e.target.value })}
                />
              </td>
              <td className="p-3">{plata(i.costo_unitario)}</td>
              <td className="p-3">{nombreProveedor(i.proveedor_id)}</td>
              <td className="p-3 text-right">
                <div className="flex justify-end gap-2">
                  <Boton variante="secundario" tamano="sm" onClick={() => setAbierto(abierto === i.id ? null : i.id)}>Ajustar</Boton>
                  <Boton variante="secundario" tamano="sm" onClick={() => editar(i, { activo: !i.activo })}>
                    {i.activo ? "Dar de baja" : "Reactivar"}
                  </Boton>
                </div>
              </td>
            </tr>
            {abierto === i.id && (
              <tr>
                <td colSpan={6}><Ajuste insumo={i} alTerminar={() => { setAbierto(null); recargar(); }} /></td>
              </tr>
            )}
          </Fragment>
        ))}
      </Tabla>
      {!visibles.length && <p className="text-sm text-stone-500 dark:text-stone-400">No hay insumos para mostrar.</p>}
    </div>
  );
}
