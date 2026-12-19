import { useEffect, useState, type FormEvent } from "react";
import { admin, api } from "../../api/cliente";
import type { Categoria, Insumo, Producto, RecetaItem } from "../../api/tipos";
import { AdminMenu } from "../../components/AdminMenu";
import { Aviso, Boton, campo, Tarjeta } from "../../components/ui";
import { NOMBRE_UNIDAD, plata } from "../../utils/formato";

function EditorReceta({ producto, insumos }: { producto: Producto; insumos: Insumo[] }) {
  const [items, setItems] = useState<{ insumo_id: string; cantidad: string }[]>([]);
  const [estado, setEstado] = useState<string | null>(null);

  useEffect(() => {
    admin.receta(producto.id).then((r: RecetaItem[]) => setItems(r.map((i) => ({ insumo_id: String(i.insumo_id), cantidad: i.cantidad }))));
  }, [producto.id]);

  // Costo aproximado del plato según el último costo de cada insumo
  const costo = items.reduce((s, i) => {
    const insumo = insumos.find((x) => x.id === Number(i.insumo_id));
    return s + (insumo ? Number(insumo.costo_unitario) * Number(i.cantidad || 0) : 0);
  }, 0);
  const margen = Number(producto.precio) > 0 ? ((Number(producto.precio) - costo) / Number(producto.precio)) * 100 : 0;

  const guardar = async () => {
    try {
      const validos = items.filter((i) => i.insumo_id && Number(i.cantidad) > 0);
      await admin.guardarReceta(producto.id, validos.map((i) => ({ insumo_id: Number(i.insumo_id), cantidad: i.cantidad })));
      setEstado("Receta guardada");
    } catch (e) {
      setEstado(e instanceof Error ? e.message : "No se pudo guardar");
    }
  };

  return (
    <div className="space-y-2">
      {items.map((item, i) => {
        const insumo = insumos.find((x) => x.id === Number(item.insumo_id));
        return (
          <div key={i} className="grid grid-cols-[1fr_120px_auto] items-center gap-2">
            <select className={campo} value={item.insumo_id} onChange={(e) => setItems(items.map((x, j) => (j === i ? { ...x, insumo_id: e.target.value } : x)))}>
              <option value="">Insumo</option>
              {insumos.map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}
            </select>
            <input className={campo} type="number" min="0.001" step="0.001" placeholder={insumo ? NOMBRE_UNIDAD[insumo.unidad] : "Cantidad"} value={item.cantidad} onChange={(e) => setItems(items.map((x, j) => (j === i ? { ...x, cantidad: e.target.value } : x)))} />
            <button className="px-2 text-stone-400 dark:text-stone-400 hover:text-red-600 dark:hover:text-red-400" onClick={() => setItems(items.filter((_, j) => j !== i))}>✕</button>
          </div>
        );
      })}
      <div className="flex flex-wrap items-center gap-2">
        <Boton variante="secundario" onClick={() => setItems([...items, { insumo_id: "", cantidad: "" }])}>+ Insumo</Boton>
        <Boton onClick={guardar}>Guardar receta</Boton>
        <span className="text-sm text-stone-600 dark:text-stone-300">
          Costo aprox. {plata(costo)} · margen {margen.toFixed(0)}%
        </span>
      </div>
      {estado && <p className="text-sm text-stone-600 dark:text-stone-300">{estado}</p>}
    </div>
  );
}

export function MenuAdmin() {
  const [productos, setProductos] = useState<Producto[]>([]);
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [insumos, setInsumos] = useState<Insumo[]>([]);
  const [productoReceta, setProductoReceta] = useState<number | null>(null);
  const [form, setForm] = useState({ nombre: "", descripcion: "", precio: "", categoria_id: "" });
  const [nuevaCategoria, setNuevaCategoria] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);

  const cargar = () => {
    Promise.all([api.productos(), api.categorias(), admin.insumos()]).then(([p, c, i]) => {
      setProductos(p);
      setCategorias(c);
      setInsumos(i);
    });
  };
  useEffect(cargar, []);

  const crearProducto = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await api.crearProducto({ ...form, disponible: true, categoria_id: form.categoria_id ? Number(form.categoria_id) : null });
      setForm({ nombre: "", descripcion: "", precio: "", categoria_id: form.categoria_id });
      setVersion((v) => v + 1);
      cargar();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo crear el producto");
    }
  };

  const crearCategoria = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await api.crearCategoria(nuevaCategoria, categorias.length);
      setNuevaCategoria("");
      cargar();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo crear la categoría");
    }
  };

  const seleccionado = productos.find((p) => p.id === productoReceta);

  return (
    <div className="space-y-4">
      {error && <Aviso>{error}</Aviso>}
      <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
        <Tarjeta titulo="Nuevo producto">
          <form onSubmit={crearProducto} className="grid gap-2 md:grid-cols-5">
            <input aria-label="Nombre" className={campo} placeholder="Nombre" value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} required minLength={2} />
            <input aria-label="Descripción" className={`${campo} md:col-span-2`} placeholder="Descripción" value={form.descripcion} onChange={(e) => setForm({ ...form, descripcion: e.target.value })} />
            <input aria-label="Precio" className={campo} type="number" min="0.01" step="0.01" placeholder="Precio" value={form.precio} onChange={(e) => setForm({ ...form, precio: e.target.value })} required />
            <select className={campo} value={form.categoria_id} onChange={(e) => setForm({ ...form, categoria_id: e.target.value })}>
              <option value="">Sin categoría</option>
              {categorias.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
            </select>
            <Boton type="submit" className="md:col-span-5">Agregar al menú</Boton>
          </form>
        </Tarjeta>
        <Tarjeta titulo="Nueva categoría">
          <form onSubmit={crearCategoria} className="flex gap-2">
            <input aria-label="Ej: Postres" className={campo} placeholder="Ej: Postres" value={nuevaCategoria} onChange={(e) => setNuevaCategoria(e.target.value)} required minLength={2} />
            <Boton type="submit">Crear</Boton>
          </form>
        </Tarjeta>
      </div>

      <Tarjeta titulo="Recetas: qué insumos usa cada producto">
        <p className="mb-3 text-sm text-stone-600 dark:text-stone-300">
          Cuando cocina empieza un pedido, se descuentan estos insumos del stock.
        </p>
        <select className={`${campo} mb-3 max-w-sm`} value={productoReceta ?? ""} onChange={(e) => setProductoReceta(e.target.value ? Number(e.target.value) : null)}>
          <option value="">Elegí un producto</option>
          {productos.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
        </select>
        {seleccionado && <EditorReceta key={seleccionado.id} producto={seleccionado} insumos={insumos} />}
      </Tarjeta>

      <AdminMenu key={version} />
    </div>
  );
}
