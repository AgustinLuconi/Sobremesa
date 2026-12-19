import { useEffect, useMemo, useState, type ReactNode } from "react";
import { api } from "../api/cliente";
import type { Categoria, ItemCarrito, Producto } from "../api/tipos";
import { useTiempoReal } from "../hooks/useTiempoReal";
import { plata } from "../utils/formato";
import { Aviso, Boton } from "./ui";

interface Props {
  /** Campos extra que se muestran arriba del botón de confirmar (mesa, nombre, etc.) */
  extras?: ReactNode;
  textoConfirmar: string;
  alConfirmar: (items: ItemCarrito[]) => Promise<void>;
}

export function MenuCarrito({ extras, textoConfirmar, alConfirmar }: Props) {
  const [productos, setProductos] = useState<Producto[]>([]);
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [carrito, setCarrito] = useState<ItemCarrito[]>([]);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cargarMenu = () => {
    Promise.all([api.productos(true), api.categorias()])
      .then(([p, c]) => {
        setProductos(p);
        setCategorias(c);
        // Si algo se quedó sin stock, lo sacamos del carrito
        setCarrito((actual) => actual.filter((i) => p.some((prod) => prod.id === i.producto.id)));
      })
      .catch(() => setError("No se pudo cargar el menú"));
  };

  useEffect(cargarMenu, []);
  useTiempoReal((e) => e.evento === "menu_actualizado" && cargarMenu());

  const porCategoria = useMemo(() => {
    const grupos = categorias.map((c) => ({ categoria: c.nombre, productos: productos.filter((p) => p.categoria_id === c.id) }));
    const sinCategoria = productos.filter((p) => !categorias.some((c) => c.id === p.categoria_id));
    if (sinCategoria.length) grupos.push({ categoria: "Otros", productos: sinCategoria });
    return grupos.filter((g) => g.productos.length);
  }, [productos, categorias]);

  const total = carrito.reduce((suma, i) => suma + Number(i.producto.precio) * i.cantidad, 0);

  const agregar = (producto: Producto) =>
    setCarrito((actual) => {
      const existe = actual.find((i) => i.producto.id === producto.id);
      if (existe) return actual.map((i) => (i === existe ? { ...i, cantidad: i.cantidad + 1 } : i));
      return [...actual, { producto, cantidad: 1, notas: "" }];
    });

  const cambiar = (id: number, cambios: Partial<ItemCarrito>) =>
    setCarrito((actual) =>
      actual.map((i) => (i.producto.id === id ? { ...i, ...cambios } : i)).filter((i) => i.cantidad > 0),
    );

  const confirmar = async () => {
    setEnviando(true);
    setError(null);
    try {
      await alConfirmar(carrito);
      setCarrito([]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo hacer el pedido");
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
      <div className="space-y-6">
        {porCategoria.map((grupo) => (
          <section key={grupo.categoria}>
            <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-stone-500">{grupo.categoria}</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              {grupo.productos.map((p) => (
                <button
                  key={p.id}
                  onClick={() => agregar(p)}
                  className="flex flex-col rounded-xl bg-white p-4 text-left shadow-sm ring-1 ring-stone-200 transition hover:ring-orange-400"
                >
                  <span className="font-semibold">{p.nombre}</span>
                  {p.descripcion && <span className="text-sm text-stone-500">{p.descripcion}</span>}
                  <span className="mt-2 font-medium text-orange-700">{plata(p.precio)}</span>
                </button>
              ))}
            </div>
          </section>
        ))}
        {porCategoria.length === 0 && <p className="text-stone-500">No hay productos disponibles.</p>}
      </div>

      <aside className="h-fit space-y-3 rounded-xl bg-white p-4 shadow-sm ring-1 ring-stone-200 lg:sticky lg:top-20">
        <h3 className="font-semibold">Pedido</h3>
        {carrito.length === 0 && <p className="text-sm text-stone-500">Tocá un producto para agregarlo.</p>}
        <ul className="space-y-3">
          {carrito.map((i) => (
            <li key={i.producto.id} className="space-y-1">
              <div className="flex items-center justify-between gap-2 text-sm">
                <span className="font-medium">{i.producto.nombre}</span>
                <span>{plata(Number(i.producto.precio) * i.cantidad)}</span>
              </div>
              <div className="flex items-center gap-2">
                <Boton variante="secundario" className="px-2 py-0.5" onClick={() => cambiar(i.producto.id, { cantidad: i.cantidad - 1 })}>
                  −
                </Boton>
                <span className="w-6 text-center text-sm">{i.cantidad}</span>
                <Boton variante="secundario" className="px-2 py-0.5" onClick={() => cambiar(i.producto.id, { cantidad: i.cantidad + 1 })}>
                  +
                </Boton>
                <input
                  value={i.notas}
                  maxLength={200}
                  onChange={(e) => cambiar(i.producto.id, { notas: e.target.value })}
                  placeholder="Aclaración (sin cebolla…)"
                  className="min-w-0 flex-1 rounded border border-stone-300 px-2 py-1 text-xs"
                />
              </div>
            </li>
          ))}
        </ul>
        {extras}
        <div className="flex items-center justify-between border-t pt-3 font-semibold">
          <span>Total</span>
          <span>{plata(total)}</span>
        </div>
        {error && <Aviso>{error}</Aviso>}
        <Boton className="w-full" disabled={!carrito.length || enviando} onClick={confirmar}>
          {enviando ? "Enviando…" : textoConfirmar}
        </Boton>
      </aside>
    </div>
  );
}
