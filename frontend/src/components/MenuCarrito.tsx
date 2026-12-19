import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { api } from "../api/cliente";
import type { Categoria, ItemCarrito, Producto } from "../api/tipos";
import { useTiempoReal } from "../hooks/useTiempoReal";
import { plata } from "../utils/formato";
import { Aviso, Boton, Cargando, Vacio } from "./ui";

interface Props {
  /** Campos extra que se muestran arriba del botón de confirmar (mesa, nombre, etc.) */
  extras?: ReactNode;
  textoConfirmar: string;
  alConfirmar: (items: ItemCarrito[]) => Promise<void>;
}

const anclaCategoria = (nombre: string) => `cat-${nombre.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;

export function MenuCarrito({ extras, textoConfirmar, alConfirmar }: Props) {
  const [productos, setProductos] = useState<Producto[] | null>(null);
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [carrito, setCarrito] = useState<ItemCarrito[]>([]);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [quitados, setQuitados] = useState<string[]>([]);
  const resumen = useRef<HTMLElement>(null);
  const idResumen = useId();

  const cargarMenu = () => {
    Promise.all([api.productos(true), api.categorias()])
      .then(([p, c]) => {
        setProductos(p);
        setCategorias(c);
        // Si algo se quedó sin stock, lo sacamos del carrito y avisamos qué fue
        setCarrito((actual) => {
          const siguen = actual.filter((i) => p.some((prod) => prod.id === i.producto.id));
          const fuera = actual.filter((i) => !siguen.includes(i)).map((i) => i.producto.nombre);
          if (fuera.length) setQuitados(fuera);
          return siguen;
        });
      })
      .catch(() => setError("No se pudo cargar el menú"));
  };

  useEffect(cargarMenu, []);
  useTiempoReal((e) => e.evento === "menu_actualizado" && cargarMenu());

  const porCategoria = useMemo(() => {
    const lista = productos ?? [];
    const grupos = categorias.map((c) => ({ categoria: c.nombre, productos: lista.filter((p) => p.categoria_id === c.id) }));
    const sinCategoria = lista.filter((p) => !categorias.some((c) => c.id === p.categoria_id));
    if (sinCategoria.length) grupos.push({ categoria: "Otros", productos: sinCategoria });
    return grupos.filter((g) => g.productos.length);
  }, [productos, categorias]);

  const total = carrito.reduce((suma, i) => suma + Number(i.producto.precio) * i.cantidad, 0);
  const unidades = carrito.reduce((suma, i) => suma + i.cantidad, 0);
  const cantidadDe = (id: number) => carrito.find((i) => i.producto.id === id)?.cantidad ?? 0;

  const agregar = (producto: Producto) =>
    setCarrito((actual) => {
      const existe = actual.find((i) => i.producto.id === producto.id);
      if (existe) return actual.map((i) => (i === existe ? { ...i, cantidad: i.cantidad + 1 } : i));
      return [...actual, { producto, cantidad: 1, notas: "" }];
    });

  const cambiar = (id: number, cambios: Partial<ItemCarrito>) =>
    setCarrito((actual) => actual.map((i) => (i.producto.id === id ? { ...i, ...cambios } : i)).filter((i) => i.cantidad > 0));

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

  if (!productos) return error ? <Aviso>{error}</Aviso> : <Cargando filas={4} texto="Cargando el menú…" />;

  return (
    <div className={`grid gap-6 lg:grid-cols-[1fr_380px] ${carrito.length ? "pb-20 lg:pb-0" : ""}`}>
      <div className="min-w-0 space-y-6">
        {porCategoria.length > 1 && (
          <nav aria-label="Categorías" className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none]">
            <ul className="flex min-w-max gap-2">
              {porCategoria.map((g) => (
                <li key={g.categoria}>
                  <a href={`#${anclaCategoria(g.categoria)}`} className="inline-flex min-h-9 items-center rounded-full bg-white dark:bg-carbon-800 px-3.5 text-sm font-medium shadow-tarjeta ring-1 ring-stone-900/[0.07] dark:ring-white/[0.08] hover:ring-brasa-400">
                    {g.categoria}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        )}

        {porCategoria.map((grupo) => (
          <section key={grupo.categoria} id={anclaCategoria(grupo.categoria)} className="scroll-mt-20">
            <h3 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-stone-500 dark:text-stone-400">{grupo.categoria}</h3>
            <ul className="grid gap-3 sm:grid-cols-2">
              {grupo.productos.map((p) => {
                const enCarrito = cantidadDe(p.id);
                return (
                  <li key={p.id}>
                    <button
                      type="button"
                      onClick={() => agregar(p)}
                      aria-label={`Agregar ${p.nombre}, ${plata(p.precio)}${enCarrito ? `. Ya hay ${enCarrito} en el pedido` : ""}`}
                      className={`group flex h-full w-full items-start gap-3 rounded-2xl bg-white dark:bg-carbon-800 p-4 text-left shadow-tarjeta ring-1 transition hover:ring-brasa-400 active:scale-[0.99] ${
                        enCarrito ? "ring-brasa-400" : "ring-stone-900/[0.07] dark:ring-white/[0.08]"
                      }`}
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold">{p.nombre}</span>
                        {p.descripcion && <span className="mt-0.5 block text-sm text-stone-500 dark:text-stone-400">{p.descripcion}</span>}
                        <span className="cifras mt-2 block font-bold text-brasa-700 dark:text-brasa-300">{plata(p.precio)}</span>
                      </span>
                      <span
                        aria-hidden
                        className={`cifras flex size-9 shrink-0 items-center justify-center rounded-full text-sm font-bold transition ${
                          enCarrito ? "bg-brasa-600 text-white" : "bg-stone-100 dark:bg-carbon-700 text-stone-600 dark:text-stone-300 group-hover:bg-brasa-50 dark:group-hover:bg-brasa-400/10 group-hover:text-brasa-700 dark:group-hover:text-brasa-300"
                        }`}
                      >
                        {enCarrito || "+"}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
        {porCategoria.length === 0 && <Vacio titulo="No hay productos disponibles">Probá de nuevo en un rato.</Vacio>}
      </div>

      <aside
        ref={resumen}
        aria-labelledby={idResumen}
        className="h-fit scroll-mt-20 space-y-4 rounded-2xl bg-white dark:bg-carbon-800 p-4 shadow-tarjeta ring-1 ring-stone-900/[0.07] dark:ring-white/[0.08] sm:p-5 lg:sticky lg:top-20"
      >
        <h3 id={idResumen} className="flex items-baseline justify-between font-semibold">
          Tu pedido
          {unidades > 0 && <span className="cifras text-sm font-normal text-stone-500 dark:text-stone-400">{unidades} {unidades === 1 ? "producto" : "productos"}</span>}
        </h3>
        {quitados.length > 0 && (
          <Aviso tipo="alerta" alCerrar={() => setQuitados([])}>
            Se quedó sin stock y lo sacamos: {quitados.join(", ")}.
          </Aviso>
        )}
        {carrito.length === 0 && <p className="rounded-xl bg-stone-50 dark:bg-white/[0.03] px-3 py-6 text-center text-sm text-stone-500 dark:text-stone-400">Tocá un producto para agregarlo.</p>}
        <ul className="divide-y divide-stone-100 dark:divide-white/[0.07]">
          {carrito.map((i) => (
            <li key={i.producto.id} className="space-y-2 py-3 first:pt-0">
              <div className="cifras flex items-start justify-between gap-2 text-sm">
                <span className="font-medium">{i.producto.nombre}</span>
                <span className="whitespace-nowrap font-semibold">{plata(Number(i.producto.precio) * i.cantidad)}</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="inline-flex items-center rounded-lg ring-1 ring-inset ring-stone-300 dark:ring-carbon-600">
                  <button type="button" aria-label={`Sacar uno de ${i.producto.nombre}`} className="flex size-9 items-center justify-center rounded-l-lg text-lg hover:bg-stone-100 dark:hover:bg-carbon-700"
                    onClick={() => cambiar(i.producto.id, { cantidad: i.cantidad - 1 })}>
                    −
                  </button>
                  <span className="cifras w-7 text-center text-sm font-semibold" aria-live="polite">{i.cantidad}</span>
                  <button type="button" aria-label={`Sumar uno de ${i.producto.nombre}`} className="flex size-9 items-center justify-center rounded-r-lg text-lg hover:bg-stone-100 dark:hover:bg-carbon-700"
                    onClick={() => cambiar(i.producto.id, { cantidad: i.cantidad + 1 })}>
                    +
                  </button>
                </div>
                <input
                  value={i.notas}
                  maxLength={200}
                  onChange={(e) => cambiar(i.producto.id, { notas: e.target.value })}
                  placeholder="Aclaración (sin cebolla…)"
                  aria-label={`Aclaración para ${i.producto.nombre}`}
                  className="min-h-9 min-w-0 flex-1 rounded-lg border-0 px-2.5 text-sm ring-1 ring-inset ring-stone-300 dark:ring-carbon-600 placeholder:text-stone-400 dark:placeholder:text-stone-500 focus:ring-2 focus:ring-brasa-500 focus:outline-none"
                />
              </div>
            </li>
          ))}
        </ul>
        {extras}
        <div className="cifras flex items-center justify-between border-t border-stone-200 dark:border-white/10 pt-3 text-lg font-bold">
          <span>Total</span>
          <span>{plata(total)}</span>
        </div>
        {error && <Aviso>{error}</Aviso>}
        <Boton tamano="lg" className="w-full" disabled={!carrito.length || enviando} onClick={confirmar}>
          {enviando ? "Enviando…" : textoConfirmar}
        </Boton>
      </aside>

      {/* En celular el resumen queda abajo de todo el menú: esta barra lo deja siempre a mano */}
      {carrito.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-stone-900/10 dark:border-white/10 bg-white/95 dark:bg-carbon-800/95 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur lg:hidden">
          <Boton tamano="lg" className="w-full justify-between" onClick={() => resumen.current?.scrollIntoView({ behavior: "smooth", block: "start" })}>
            <span>Ver pedido · {unidades}</span>
            <span className="cifras">{plata(total)}</span>
          </Boton>
        </div>
      )}
    </div>
  );
}
