import { useState, type FormEvent } from "react";
import { admin } from "../../api/cliente";
import type { Rol } from "../../api/tipos";
import { useAuth } from "../../auth/AuthContext";
import { Aviso, Boton, campo, Tabla, Tarjeta } from "../../components/ui";
import { useEnVivo } from "../../hooks/useEnVivo";
import { fecha } from "../../utils/formato";

const ROLES: Record<Rol, string> = { CLIENTE: "Cliente", RECEPCION: "Recepción", COCINA: "Cocina", ADMIN: "Admin" };

export function UsuariosAdmin() {
  const { usuario: yo } = useAuth();
  const { datos: usuarios, error, recargar } = useEnVivo(() => admin.usuarios(), ["usuarios_actualizados"]);
  const [form, setForm] = useState({ nombre: "", email: "", password: "", rol: "RECEPCION" as Rol });
  const [errorForm, setErrorForm] = useState<string | null>(null);
  const [soloEmpleados, setSoloEmpleados] = useState(true);
  const visibles = (usuarios ?? []).filter((u) => !soloEmpleados || u.rol !== "CLIENTE");

  const crear = async (e: FormEvent) => {
    e.preventDefault();
    setErrorForm(null);
    try {
      await admin.crearUsuario(form);
      setForm({ nombre: "", email: "", password: "", rol: form.rol });
      recargar();
    } catch (err) {
      setErrorForm(err instanceof Error ? err.message : "No se pudo crear el usuario");
    }
  };

  const editar = async (id: number, cambios: Parameters<typeof admin.editarUsuario>[1]) => {
    try {
      await admin.editarUsuario(id, cambios);
      recargar();
    } catch (err) {
      alert(err instanceof Error ? err.message : "No se pudo guardar");
    }
  };

  const nuevaClave = (id: number) => {
    const password = prompt("Nueva contraseña (mínimo 8 caracteres)");
    if (password) editar(id, { password });
  };

  return (
    <div className="space-y-4">
      {error && <Aviso>{error}</Aviso>}
      <Tarjeta titulo="Nuevo empleado">
        <form onSubmit={crear} className="grid gap-2 md:grid-cols-5">
          <input className={campo} placeholder="Nombre" value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} required minLength={2} />
          <input className={campo} type="email" placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
          <input className={campo} type="password" placeholder="Contraseña inicial" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required minLength={8} autoComplete="new-password" />
          <select className={campo} value={form.rol} onChange={(e) => setForm({ ...form, rol: e.target.value as Rol })}>
            {Object.entries(ROLES).filter(([r]) => r !== "CLIENTE").map(([r, n]) => <option key={r} value={r}>{n}</option>)}
          </select>
          <Boton>Crear</Boton>
        </form>
        {errorForm && <div className="mt-2"><Aviso>{errorForm}</Aviso></div>}
      </Tarjeta>

      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={soloEmpleados} onChange={(e) => setSoloEmpleados(e.target.checked)} />
        Ocultar clientes
      </label>

      <Tabla encabezados={["Nombre", "Email", "Rol", "Alta", ""]}>
        {visibles.map((u) => (
          <tr key={u.id} className={u.activo ? "" : "text-stone-400"}>
            <td className="p-3 font-medium">{u.nombre}{u.id === yo?.id && " (vos)"}</td>
            <td className="p-3">{u.email}</td>
            <td className="p-3">
              <select className="rounded border border-stone-300 px-2 py-1" value={u.rol} disabled={u.id === yo?.id} onChange={(e) => editar(u.id, { rol: e.target.value as Rol })}>
                {Object.entries(ROLES).map(([r, n]) => <option key={r} value={r}>{n}</option>)}
              </select>
            </td>
            <td className="p-3">{fecha(u.creado_en)}</td>
            <td className="p-3">
              <div className="flex justify-end gap-2">
                <Boton variante="secundario" className="px-2 py-1" onClick={() => nuevaClave(u.id)}>Cambiar clave</Boton>
                {u.id !== yo?.id && (
                  <Boton variante={u.activo ? "peligro" : "secundario"} className="px-2 py-1" onClick={() => editar(u.id, { activo: !u.activo })}>
                    {u.activo ? "Desactivar" : "Activar"}
                  </Boton>
                )}
              </div>
            </td>
          </tr>
        ))}
      </Tabla>
    </div>
  );
}
