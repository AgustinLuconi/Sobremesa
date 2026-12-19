import { useState, type FormEvent } from "react";
import { operacion } from "../../api/cliente";
import { PanelMesas, useMesas } from "../../components/PanelMesas";
import { Aviso, Boton, campo, Tabla, Tarjeta } from "../../components/ui";

export function MesasAdmin() {
  const { datos: mesas, recargar } = useMesas();
  const [form, setForm] = useState({ nombre: "", capacidad: "4", zona: "Salón" });
  const [error, setError] = useState<string | null>(null);

  const accion = async (hacer: () => Promise<unknown>) => {
    setError(null);
    try {
      await hacer();
      recargar();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo guardar");
    }
  };

  const crear = (e: FormEvent) => {
    e.preventDefault();
    accion(async () => {
      await operacion.crearMesa({ nombre: form.nombre, capacidad: Number(form.capacidad), zona: form.zona });
      setForm({ ...form, nombre: "" });
    });
  };

  return (
    <div className="space-y-6">
      <PanelMesas />
      <Tarjeta titulo="Agregar mesa">
        <form onSubmit={crear} className="grid gap-2 sm:grid-cols-4">
          <input aria-label="Nombre o número" className={campo} placeholder="Nombre o número" value={form.nombre} required maxLength={20}
            onChange={(e) => setForm({ ...form, nombre: e.target.value })} />
          <input aria-label="Lugares" className={campo} type="number" min="1" max="50" placeholder="Lugares" value={form.capacidad}
            onChange={(e) => setForm({ ...form, capacidad: e.target.value })} />
          <input aria-label="Zona (Salón, Terraza…)" className={campo} placeholder="Zona (Salón, Terraza…)" value={form.zona} maxLength={40}
            onChange={(e) => setForm({ ...form, zona: e.target.value })} />
          <Boton type="submit">Agregar</Boton>
        </form>
        {error && <div className="mt-2"><Aviso>{error}</Aviso></div>}
      </Tarjeta>
      <Tabla encabezados={["Mesa", "Zona", "Lugares", "Estado", ""]}>
        {(mesas ?? []).map((m) => (
          <tr key={m.id}>
            <td className="p-3 font-medium">{m.nombre}</td>
            <td className="p-3">{m.zona}</td>
            <td className="p-3">{m.capacidad}</td>
            <td className="p-3">{m.activa ? "En uso" : "Fuera de servicio"}</td>
            <td className="p-3 text-right">
              <Boton variante="secundario" onClick={() => accion(() => operacion.editarMesa(m.id, { activa: !m.activa }))}>
                {m.activa ? "Sacar de servicio" : "Volver a usar"}
              </Boton>
            </td>
          </tr>
        ))}
      </Tabla>
    </div>
  );
}
