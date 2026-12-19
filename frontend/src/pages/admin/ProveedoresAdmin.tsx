import { useState, type FormEvent } from "react";
import { admin } from "../../api/cliente";
import type { Proveedor } from "../../api/tipos";
import { Aviso, Boton, campo, Tabla, Tarjeta } from "../../components/ui";
import { useEnVivo } from "../../hooks/useEnVivo";
import { plata } from "../../utils/formato";

const VACIO = { nombre: "", cuit: "", rubro: "", telefono: "", email: "", direccion: "", notas: "" };

export function ProveedoresAdmin() {
  const { datos: proveedores, error, recargar } = useEnVivo(() => admin.proveedores(), ["proveedores_actualizados", "compras_actualizadas"]);
  const [form, setForm] = useState(VACIO);
  const [editando, setEditando] = useState<number | null>(null);
  const [errorForm, setErrorForm] = useState<string | null>(null);

  const guardar = async (e: FormEvent) => {
    e.preventDefault();
    setErrorForm(null);
    // Los campos vacíos se mandan como null para no guardar textos vacíos
    const datos = Object.fromEntries(Object.entries(form).map(([k, v]) => [k, v.trim() || (k === "rubro" || k === "notas" ? "" : null)]));
    try {
      if (editando) await admin.editarProveedor(editando, datos as Partial<Proveedor>);
      else await admin.crearProveedor(datos as unknown as Proveedor);
      setForm(VACIO);
      setEditando(null);
      recargar();
    } catch (err) {
      setErrorForm(err instanceof Error ? err.message : "No se pudo guardar");
    }
  };

  const editar = (p: Proveedor) => {
    setEditando(p.id);
    setForm({
      nombre: p.nombre, cuit: p.cuit ?? "", rubro: p.rubro, telefono: p.telefono ?? "",
      email: p.email ?? "", direccion: p.direccion ?? "", notas: p.notas,
    });
  };

  const input = (k: keyof typeof VACIO, placeholder: string, extra = {}) => (
    <input className={campo} placeholder={placeholder} value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} {...extra} />
  );

  return (
    <div className="space-y-4">
      {error && <Aviso>{error}</Aviso>}
      <Tarjeta titulo={editando ? "Editar proveedor" : "Nuevo proveedor"}>
        <form onSubmit={guardar} className="grid gap-2 md:grid-cols-4">
          {input("nombre", "Nombre o razón social", { required: true, minLength: 2 })}
          {input("cuit", "CUIT (20-12345678-9)", { pattern: "\\d{2}-?\\d{8}-?\\d" })}
          {input("rubro", "Rubro")}
          {input("telefono", "Teléfono")}
          {input("email", "Email", { type: "email" })}
          {input("direccion", "Dirección")}
          {input("notas", "Notas (días de entrega, etc.)")}
          <div className="flex gap-2">
            <Boton type="submit" className="flex-1">{editando ? "Guardar cambios" : "Agregar"}</Boton>
            {editando && <Boton type="button" variante="secundario" onClick={() => { setEditando(null); setForm(VACIO); }}>Cancelar</Boton>}
          </div>
        </form>
        {errorForm && <div className="mt-2"><Aviso>{errorForm}</Aviso></div>}
      </Tarjeta>

      <Tabla encabezados={["Proveedor", "Rubro", "Contacto", "Deuda", ""]}>
        {(proveedores ?? []).map((p) => (
          <tr key={p.id} className={p.activo ? "" : "text-stone-400 dark:text-stone-500"}>
            <td className="p-3">
              <p className="font-medium">{p.nombre}</p>
              {p.cuit && <p className="text-xs text-stone-500 dark:text-stone-400">CUIT {p.cuit}</p>}
            </td>
            <td className="p-3">{p.rubro || "—"}</td>
            <td className="p-3 text-xs">
              {[p.telefono, p.email, p.direccion].filter(Boolean).join(" · ") || "—"}
              {p.notas && <p className="text-stone-500 dark:text-stone-400">{p.notas}</p>}
            </td>
            <td className={`p-3 font-medium ${Number(p.deuda) > 0 ? "text-orange-700 dark:text-orange-300" : ""}`}>{plata(p.deuda)}</td>
            <td className="p-3">
              <div className="flex justify-end gap-2">
                <Boton variante="secundario" tamano="sm" onClick={() => editar(p)}>Editar</Boton>
                <Boton variante="secundario" tamano="sm" onClick={() => admin.editarProveedor(p.id, { activo: !p.activo }).then(recargar)}>
                  {p.activo ? "Dar de baja" : "Reactivar"}
                </Boton>
              </div>
            </td>
          </tr>
        ))}
      </Tabla>
    </div>
  );
}
