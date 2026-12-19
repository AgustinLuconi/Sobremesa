import { useState, type FormEvent } from "react";
import { admin } from "../../api/cliente";
import type { Rol } from "../../api/tipos";
import { useAuth } from "../../auth/AuthContext";
import { Aviso, Boton, campo, campoChico, Tabla, Tarjeta } from "../../components/ui";
import { useEnVivo } from "../../hooks/useEnVivo";
import { useDialogos } from "../../components/Dialogos";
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

  const { avisar, pedirTexto } = useDialogos();

  const editar = async (id: number, cambios: Parameters<typeof admin.editarUsuario>[1]) => {
    try {
      await admin.editarUsuario(id, cambios);
      recargar();
      return true;
    } catch (err) {
      await avisar("No se pudo guardar", err instanceof Error ? err.message : undefined);
      return false;
    }
  };

  const nuevaClave = async (id: number, nombre: string) => {
    const password = await pedirTexto({
      titulo: `Nueva contraseña para ${nombre}`,
      etiqueta: "Contraseña",
      tipo: "password",
      minimo: 8,
      confirmar: "Cambiar contraseña",
    });
    if (password && (await editar(id, { password }))) await avisar("Contraseña cambiada", `${nombre} ya puede entrar con la nueva.`);
  };

  return (
    <div className="space-y-4">
      {error && <Aviso>{error}</Aviso>}
      <Tarjeta titulo="Nuevo empleado">
        <form onSubmit={crear} className="grid gap-2 md:grid-cols-5">
          <input aria-label="Nombre" className={campo} placeholder="Nombre" value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} required minLength={2} />
          <input aria-label="Email" className={campo} type="email" placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
          <input aria-label="Contraseña inicial" className={campo} type="password" placeholder="Contraseña inicial" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required minLength={8} autoComplete="new-password" />
          <select className={campo} value={form.rol} onChange={(e) => setForm({ ...form, rol: e.target.value as Rol })}>
            {Object.entries(ROLES).filter(([r]) => r !== "CLIENTE").map(([r, n]) => <option key={r} value={r}>{n}</option>)}
          </select>
          <Boton type="submit">Crear</Boton>
        </form>
        {errorForm && <div className="mt-2"><Aviso>{errorForm}</Aviso></div>}
      </Tarjeta>

      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={soloEmpleados} onChange={(e) => setSoloEmpleados(e.target.checked)} />
        Ocultar clientes
      </label>

      <Tabla encabezados={["Nombre", "Email", "Rol", "Alta", ""]}>
        {visibles.map((u) => (
          <tr key={u.id} className={u.activo ? "" : "text-stone-400 dark:text-stone-500"}>
            <td className="p-3 font-medium">{u.nombre}{u.id === yo?.id && " (vos)"}</td>
            <td className="p-3">{u.email}</td>
            <td className="p-3">
              <select aria-label={`Rol de ${u.nombre}`} className={campoChico} value={u.rol} disabled={u.id === yo?.id} onChange={(e) => editar(u.id, { rol: e.target.value as Rol })}>
                {Object.entries(ROLES).map(([r, n]) => <option key={r} value={r}>{n}</option>)}
              </select>
            </td>
            <td className="p-3">{fecha(u.creado_en)}</td>
            <td className="p-3">
              <div className="flex justify-end gap-2">
                <Boton variante="secundario" tamano="sm" onClick={() => nuevaClave(u.id, u.nombre)}>Cambiar clave</Boton>
                {u.id !== yo?.id && (
                  <Boton variante={u.activo ? "peligro" : "secundario"} tamano="sm" onClick={() => editar(u.id, { activo: !u.activo })}>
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
