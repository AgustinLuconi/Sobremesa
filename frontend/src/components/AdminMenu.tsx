import { useEffect, useState } from "react";
import { api } from "../api/cliente";
import type { Producto } from "../api/tipos";
import { plata } from "../utils/formato";
import { Aviso, Boton } from "./ui";

export function AdminMenu() {
  const [productos, setProductos] = useState<Producto[]>([]);
  const [precios, setPrecios] = useState<Record<number, string>>({});
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.productos().then(setProductos).catch(() => setError("No se pudo cargar el menú"));
  }, []);

  const guardar = async (id: number, cambios: Partial<Producto>) => {
    setError(null);
    try {
      const actualizado = await api.editarProducto(id, cambios);
      setProductos((lista) => lista.map((p) => (p.id === id ? actualizado : p)));
      setPrecios(({ [id]: _, ...resto }) => resto);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo guardar");
    }
  };

  return (
    <div className="space-y-3">
      {error && <Aviso>{error}</Aviso>}
      <div className="overflow-hidden rounded-xl bg-white ring-1 ring-stone-200">
        <table className="w-full text-sm">
          <thead className="bg-stone-50 text-left text-stone-500">
            <tr>
              <th className="p-3">Producto</th>
              <th className="p-3">Precio</th>
              <th className="p-3">Disponible</th>
            </tr>
          </thead>
          <tbody>
            {productos.map((p) => (
              <tr key={p.id} className="border-t">
                <td className="p-3 font-medium">{p.nombre}</td>
                <td className="p-3">
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min="0.01"
                      step="0.01"
                      className="w-28 rounded border border-stone-300 px-2 py-1"
                      value={precios[p.id] ?? p.precio}
                      onChange={(e) => setPrecios({ ...precios, [p.id]: e.target.value })}
                    />
                    {precios[p.id] !== undefined && precios[p.id] !== p.precio && (
                      <Boton className="px-2 py-1" onClick={() => guardar(p.id, { precio: precios[p.id] })}>
                        Guardar
                      </Boton>
                    )}
                    <span className="hidden text-stone-400 md:inline">{plata(p.precio)}</span>
                  </div>
                </td>
                <td className="p-3">
                  <Boton variante={p.disponible ? "exito" : "secundario"} className="px-2 py-1" onClick={() => guardar(p.id, { disponible: !p.disponible })}>
                    {p.disponible ? "Hay" : "Sin stock"}
                  </Boton>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
