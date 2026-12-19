import { useState, type FormEvent } from "react";
import { admin } from "../../api/cliente";
import type { CategoriaGasto } from "../../api/tipos";
import { Aviso, Boton, campo, Tabla, Tarjeta } from "../../components/ui";
import { useEnVivo } from "../../hooks/useEnVivo";
import { useDialogos } from "../../components/Dialogos";
import { fecha, hoyIso, NOMBRE_CATEGORIA_GASTO, plata, primerDiaDelMes } from "../../utils/formato";

export function GastosAdmin() {
  const [desde, setDesde] = useState(primerDiaDelMes());
  const [hasta, setHasta] = useState(hoyIso());
  const { datos, error, recargar } = useEnVivo(
    () => Promise.all([admin.gastos(desde, hasta), admin.proveedores()]),
    ["gastos_actualizados"],
    [desde, hasta],
  );
  const [gastos, proveedores] = datos ?? [[], []];
  const [form, setForm] = useState({ categoria: "SERVICIOS" as CategoriaGasto, descripcion: "", monto: "", fecha: hoyIso(), proveedor_id: "" });
  const [errorForm, setErrorForm] = useState<string | null>(null);
  const total = gastos.reduce((s, g) => s + Number(g.monto), 0);

  const crear = async (e: FormEvent) => {
    e.preventDefault();
    setErrorForm(null);
    try {
      await admin.crearGasto({ ...form, proveedor_id: form.proveedor_id ? Number(form.proveedor_id) : null });
      setForm({ ...form, descripcion: "", monto: "" });
      recargar();
    } catch (err) {
      setErrorForm(err instanceof Error ? err.message : "No se pudo guardar el gasto");
    }
  };

  const { confirmar, avisar } = useDialogos();

  const borrar = async (id: number) => {
    if (!(await confirmar({ titulo: "¿Borrar este gasto?", mensaje: "No se puede deshacer.", confirmar: "Borrar", peligro: true }))) return;
    try {
      await admin.borrarGasto(id);
      recargar();
    } catch (err) {
      await avisar("No se pudo borrar el gasto", err instanceof Error ? err.message : undefined);
    }
  };

  return (
    <div className="space-y-4">
      {error && <Aviso>{error}</Aviso>}
      <Tarjeta titulo="Registrar gasto">
        <form onSubmit={crear} className="grid gap-2 md:grid-cols-6">
          <select className={campo} value={form.categoria} onChange={(e) => setForm({ ...form, categoria: e.target.value as CategoriaGasto })}>
            {Object.entries(NOMBRE_CATEGORIA_GASTO).map(([v, n]) => <option key={v} value={v}>{n}</option>)}
          </select>
          <input aria-label="Descripción (ej: factura de luz)" className={`${campo} md:col-span-2`} placeholder="Descripción (ej: factura de luz)" value={form.descripcion} onChange={(e) => setForm({ ...form, descripcion: e.target.value })} required minLength={2} />
          <input aria-label="Monto" className={campo} type="number" min="0.01" step="0.01" placeholder="Monto" value={form.monto} onChange={(e) => setForm({ ...form, monto: e.target.value })} required />
          <input aria-label="Fecha del gasto" className={campo} type="date" value={form.fecha} onChange={(e) => setForm({ ...form, fecha: e.target.value })} />
          <Boton type="submit">Guardar</Boton>
          <select className={`${campo} md:col-span-2`} value={form.proveedor_id} onChange={(e) => setForm({ ...form, proveedor_id: e.target.value })}>
            <option value="">Sin proveedor asociado</option>
            {proveedores.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
          </select>
        </form>
        {errorForm && <div className="mt-2"><Aviso>{errorForm}</Aviso></div>}
      </Tarjeta>

      <div className="flex flex-wrap items-center gap-2">
        <input aria-label="Desde" type="date" className={`${campo} w-auto`} value={desde} onChange={(e) => setDesde(e.target.value)} />
        <span className="text-stone-500 dark:text-stone-400">a</span>
        <input aria-label="Hasta" type="date" className={`${campo} w-auto`} value={hasta} onChange={(e) => setHasta(e.target.value)} />
        <span className="ml-auto font-semibold">Total {plata(total)}</span>
      </div>

      <Tabla encabezados={["Fecha", "Categoría", "Descripción", "Monto", ""]}>
        {gastos.map((g) => (
          <tr key={g.id}>
            <td className="p-3">{fecha(g.fecha)}</td>
            <td className="p-3">{NOMBRE_CATEGORIA_GASTO[g.categoria]}</td>
            <td className="p-3">{g.descripcion}</td>
            <td className="p-3 font-medium">{plata(g.monto)}</td>
            <td className="p-3 text-right">
              <button className="text-stone-400 dark:text-stone-400 hover:text-red-600 dark:hover:text-red-400" onClick={() => borrar(g.id)} title="Borrar">✕</button>
            </td>
          </tr>
        ))}
      </Tabla>
      {!gastos.length && <p className="text-sm text-stone-500 dark:text-stone-400">No hay gastos en estas fechas.</p>}
    </div>
  );
}
