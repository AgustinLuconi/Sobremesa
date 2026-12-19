import { useEffect, useState } from "react";
import { api } from "../api/cliente";
import type { Producto } from "../api/tipos";
import { plata } from "../utils/formato";
import { Aviso, Boton, Cargando, campoChico, Interruptor, Tabla } from "./ui";

/** Precio y disponibilidad de cada producto. Lo usa recepción para marcar lo que se terminó. */
export function AdminMenu() {
  const [productos, setProductos] = useState<Producto[] | null>(null);
  const [precios, setPrecios] = useState<Record<number, string>>({});
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.productos().then(setProductos).catch(() => setError("No se pudo cargar el menú"));
  }, []);

  const guardar = async (id: number, cambios: Partial<Producto>) => {
    setError(null);
    try {
      const actualizado = await api.editarProducto(id, cambios);
      setProductos((lista) => lista && lista.map((p) => (p.id === id ? actualizado : p)));
      setPrecios(({ [id]: _, ...resto }) => resto);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo guardar");
    }
  };

  if (!productos) return error ? <Aviso>{error}</Aviso> : <Cargando />;

  return (
    <div className="space-y-3">
      {error && <Aviso alCerrar={() => setError(null)}>{error}</Aviso>}
      <Tabla encabezados={["Producto", "Precio", "Disponible"]}>
        {productos.map((p) => {
          const cambiado = precios[p.id] !== undefined && precios[p.id] !== p.precio;
          return (
            <tr key={p.id}>
              <td className="px-3 py-2.5 font-medium">{p.nombre}</td>
              <td className="px-3 py-2.5">
                <form
                  className="flex items-center gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (cambiado) void guardar(p.id, { precio: precios[p.id] });
                  }}
                >
                  <input
                    aria-label={`Precio de ${p.nombre}`}
                    type="number"
                    inputMode="decimal"
                    min="0.01"
                    step="0.01"
                    className={`${campoChico} w-28`}
                    value={precios[p.id] ?? p.precio}
                    onChange={(e) => setPrecios({ ...precios, [p.id]: e.target.value })}
                  />
                  {cambiado && <Boton type="submit" tamano="sm">Guardar</Boton>}
                  {!cambiado && <span className="hidden text-stone-400 dark:text-stone-500 md:inline">{plata(p.precio)}</span>}
                </form>
              </td>
              <td className="px-3 py-2.5">
                <Interruptor
                  activo={p.disponible}
                  etiqueta={`${p.nombre} disponible`}
                  textoSi="Hay"
                  textoNo="Sin stock"
                  alCambiar={(valor) => guardar(p.id, { disponible: valor })}
                />
              </td>
            </tr>
          );
        })}
      </Tabla>
    </div>
  );
}
