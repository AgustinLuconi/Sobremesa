import { useState } from "react";
import { operacion, reportes } from "../../api/cliente";
import type { ClasePlato } from "../../api/tipos";
import { ModalMerma } from "../../components/ModalMerma";
import { SelectorFechas, useFechas } from "../../components/SelectorFechas";
import { Aviso, Boton, Dato, Tabla, Tarjeta } from "../../components/ui";
import { useEnVivo } from "../../hooks/useEnVivo";
import { fecha, minutos, NOMBRE_MOTIVO_MERMA, NOMBRE_UNIDAD, numero, plata } from "../../utils/formato";

const SECCIONES = { cocina: "Tiempos de cocina", costos: "Costo real y mermas", menu: "Ingeniería de menú" } as const;
type Seccion = keyof typeof SECCIONES;

export function ReportesAdmin() {
  const [seccion, setSeccion] = useState<Seccion>("cocina");
  return (
    <div className="space-y-4">
      <nav className="flex flex-wrap gap-2">
        {(Object.keys(SECCIONES) as Seccion[]).map((s) => (
          <Boton key={s} variante={seccion === s ? "primario" : "secundario"} onClick={() => setSeccion(s)}>{SECCIONES[s]}</Boton>
        ))}
      </nav>
      {seccion === "cocina" && <TiemposCocina />}
      {seccion === "costos" && <CostoReal />}
      {seccion === "menu" && <Menu />}
    </div>
  );
}

function TiemposCocina() {
  const fechas = useFechas("semana");
  const { datos: r, error } = useEnVivo(() => reportes.cocina(fechas.desde, fechas.hasta), ["estado_cambiado"],
    [fechas.desde, fechas.hasta]);
  return (
    <div className="space-y-4">
      <SelectorFechas {...fechas} />
      {error && <Aviso>{error}</Aviso>}
      {r && r.pedidos === 0 && <p className="text-stone-500 dark:text-stone-400">No hay pedidos que hayan salido de cocina en estas fechas.</p>}
      {r && r.pedidos > 0 && (
        <>
          <p className="text-sm text-stone-600 dark:text-stone-300">
            Se mide desde que el pedido entra a cocina hasta que queda listo. Amarillo desde {r.umbrales.amarillo_min} min,
            rojo desde {r.umbrales.rojo_min} min.
          </p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Dato titulo={`Pedidos (${r.pedidos})`} valor={minutos(r.promedio_total_min)} />
            <Dato titulo="El 90% sale en menos de" valor={minutos(r.p90_total_min)}
              tono={(r.p90_total_min ?? 0) >= r.umbrales.rojo_min ? "mal" : "normal"} />
            <Dato titulo="En amarillo" valor={r.en_amarillo} tono={r.en_amarillo ? "alerta" : "normal"} />
            <Dato titulo="En rojo" valor={r.en_rojo} tono={r.en_rojo ? "mal" : "bien"} />
            <Dato titulo="Espera hasta empezar" valor={minutos(r.promedio_espera_min)} />
            <Dato titulo="Preparación" valor={minutos(r.promedio_preparacion_min)} />
            <Dato titulo="Listo hasta entregar" valor={minutos(r.promedio_retiro_min)} />
            <Dato titulo="El más lento" valor={minutos(r.maximo_total_min)} />
          </div>
          <div className="grid gap-4 lg:grid-cols-3">
            <Tarjeta titulo="Por hora del día">
              <ul className="space-y-1 text-sm">
                {r.por_hora.map((h) => (
                  <li key={h.hora} className="flex justify-between">
                    <span>{String(h.hora).padStart(2, "0")}:00 · {h.pedidos} pedidos</span>
                    <span className={h.promedio_min >= r.umbrales.rojo_min ? "font-semibold text-red-700 dark:text-red-300" : ""}>{minutos(h.promedio_min)}</span>
                  </li>
                ))}
              </ul>
            </Tarjeta>
            <Tarjeta titulo="Platos que más demoran">
              <ul className="space-y-1 text-sm">
                {r.por_producto.map((p) => (
                  <li key={p.nombre} className="flex justify-between">
                    <span>{p.nombre} ({p.pedidos})</span>
                    <span>{minutos(p.promedio_min)}</span>
                  </li>
                ))}
              </ul>
            </Tarjeta>
            <Tarjeta titulo="Pedidos más lentos">
              <ul className="space-y-1 text-sm">
                {r.mas_lentos.map((p) => (
                  <li key={p.pedido_id}>
                    <span className="font-medium">#{p.pedido_id} · {minutos(p.total_min)}</span>
                    <span className="block text-xs text-stone-500 dark:text-stone-400">{p.detalle}</span>
                  </li>
                ))}
              </ul>
            </Tarjeta>
          </div>
        </>
      )}
    </div>
  );
}

function CostoReal() {
  const fechas = useFechas("mes");
  const [cargando, setCargando] = useState(false);
  const { datos, error, recargar } = useEnVivo(
    () => Promise.all([reportes.foodCost(fechas.desde, fechas.hasta), operacion.mermas()]),
    ["stock_actualizado", "estado_cambiado"],
    [fechas.desde, fechas.hasta],
  );
  const [r, mermas] = datos ?? [null, []];
  const diferencia = r ? Number(r.diferencia) : 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-2">
        <SelectorFechas {...fechas} />
        <Boton className="ml-auto" onClick={() => setCargando(true)}>Registrar merma</Boton>
      </div>
      {error && <Aviso>{error}</Aviso>}
      {r && (
        <>
          <p className="text-sm text-stone-600 dark:text-stone-300">
            El costo teórico sale de las recetas de lo que se vendió. El real es lo que bajó el stock: pedidos, mermas y
            ajustes de inventario. La diferencia es lo que se pierde sin que nadie lo anote.
          </p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Dato titulo="Ventas entregadas" valor={plata(r.ventas)} />
            <Dato titulo="Food cost teórico" valor={r.food_cost_teorico === null ? "—" : `${r.food_cost_teorico}%`} />
            <Dato titulo="Food cost real" valor={r.food_cost_real === null ? "—" : `${r.food_cost_real}%`}
              tono={diferencia > 0 ? "alerta" : "normal"} />
            <Dato titulo="Diferencia" valor={plata(r.diferencia)} tono={diferencia > 0 ? "mal" : "bien"} />
          </div>
          {r.productos_sin_receta.length > 0 && (
            <Aviso>Estos platos no tienen receta y no suman al costo: {r.productos_sin_receta.join(", ")}.</Aviso>
          )}
          <Tabla encabezados={["Insumo", "Según recetas", "Se usó", "Diferencia", "Costo de la diferencia"]}>
            {r.insumos.map((i) => (
              <tr key={i.insumo_id}>
                <td className="p-3 font-medium">{i.nombre}</td>
                <td className="p-3">{numero(i.teorico)} {NOMBRE_UNIDAD[i.unidad]}</td>
                <td className="p-3">{numero(i.real)} {NOMBRE_UNIDAD[i.unidad]}</td>
                <td className={`p-3 ${Number(i.diferencia) > 0 ? "text-red-700 dark:text-red-300" : ""}`}>{numero(i.diferencia)} {NOMBRE_UNIDAD[i.unidad]}</td>
                <td className={`p-3 font-semibold ${Number(i.diferencia_costo) > 0 ? "text-red-700 dark:text-red-300" : ""}`}>{plata(i.diferencia_costo)}</td>
              </tr>
            ))}
          </Tabla>
          {!r.insumos.length && <p className="text-sm text-stone-500 dark:text-stone-400">No hubo movimientos de stock en estas fechas.</p>}
          <Tarjeta titulo={`Mermas en el período: ${plata(r.mermas)}`}>
            <ul className="space-y-1 text-sm">
              {r.mermas_por_motivo.map((m) => (
                <li key={m.nombre} className="flex justify-between">
                  <span>{NOMBRE_MOTIVO_MERMA[m.nombre as keyof typeof NOMBRE_MOTIVO_MERMA] ?? m.nombre}</span>
                  <span>{plata(m.monto)}</span>
                </li>
              ))}
              {!r.mermas_por_motivo.length && <li className="text-stone-500 dark:text-stone-400">No se registraron mermas.</li>}
            </ul>
          </Tarjeta>
        </>
      )}
      <section className="space-y-2">
        <h3 className="font-semibold">Últimas mermas</h3>
        <Tabla encabezados={["Fecha", "Insumo", "Cantidad", "Motivo", "Costo"]}>
          {mermas.map((m) => (
            <tr key={m.id}>
              <td className="p-3">{fecha(m.creado_en)}</td>
              <td className="p-3">{m.nombre_insumo}</td>
              <td className="p-3">{numero(m.cantidad)} {NOMBRE_UNIDAD[m.unidad]}</td>
              <td className="p-3">{NOMBRE_MOTIVO_MERMA[m.motivo]}{m.detalle ? `: ${m.detalle}` : ""}</td>
              <td className="p-3">{plata(m.costo)}</td>
            </tr>
          ))}
        </Tabla>
      </section>
      {cargando && <ModalMerma alCerrar={() => setCargando(false)} alGuardar={recargar} />}
    </div>
  );
}

const CLASE: Record<ClasePlato, { nombre: string; estilo: string }> = {
  ESTRELLA: { nombre: "⭐ Estrella", estilo: "bg-emerald-100 dark:bg-emerald-400/15 text-emerald-800 dark:text-emerald-200" },
  CABALLO: { nombre: "🐴 Caballo", estilo: "bg-sky-100 dark:bg-sky-400/15 text-sky-800 dark:text-sky-200" },
  ENIGMA: { nombre: "❓ Enigma", estilo: "bg-violet-100 dark:bg-violet-400/15 text-violet-800 dark:text-violet-200" },
  PERRO: { nombre: "🐶 Perro", estilo: "bg-red-100 dark:bg-red-400/15 text-red-700 dark:text-red-300" },
  SIN_RECETA: { nombre: "Sin receta", estilo: "bg-stone-200 dark:bg-carbon-700 text-stone-700 dark:text-stone-300" },
  SIN_VENTAS: { nombre: "Sin ventas", estilo: "bg-stone-200 dark:bg-carbon-700 text-stone-700 dark:text-stone-300" },
};

function Menu() {
  const fechas = useFechas("mes");
  const { datos: r, error } = useEnVivo(() => reportes.menu(fechas.desde, fechas.hasta), ["estado_cambiado"],
    [fechas.desde, fechas.hasta]);
  return (
    <div className="space-y-4">
      <SelectorFechas {...fechas} />
      {error && <Aviso>{error}</Aviso>}
      {r && (
        <>
          <p className="text-sm text-stone-600 dark:text-stone-300">
            Un plato es popular si se vende al menos el {r.umbral_popularidad}% del total, y rentable si deja más que el
            margen promedio ({r.margen_promedio === null ? "sin datos" : plata(r.margen_promedio)} por plato).
            Se vendieron {r.total_vendidos} platos en estas fechas.
          </p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {(["ESTRELLA", "CABALLO", "ENIGMA", "PERRO"] as ClasePlato[]).map((c) => (
              <Dato key={c} titulo={CLASE[c].nombre} valor={r.platos.filter((p) => p.clase === c).length} />
            ))}
          </div>
          <Tabla encabezados={["Plato", "Clase", "Vendidos", "% del total", "Precio", "Costo", "Deja por plato", "Deja en total", "Qué hacer"]}>
            {r.platos.map((p) => (
              <tr key={p.producto_id}>
                <td className="p-3 font-medium">{p.nombre}</td>
                <td className="p-3"><span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${CLASE[p.clase].estilo}`}>{CLASE[p.clase].nombre}</span></td>
                <td className="p-3">{p.vendidos}</td>
                <td className="p-3">{p.mix}%</td>
                <td className="p-3">{plata(p.precio_promedio)}</td>
                <td className="p-3">{p.costo === null ? "—" : plata(p.costo)}</td>
                <td className="p-3">{p.margen_unitario === null ? "—" : plata(p.margen_unitario)}</td>
                <td className="p-3">{p.margen_total === null ? "—" : plata(p.margen_total)}</td>
                <td className="min-w-64 p-3 text-xs text-stone-600 dark:text-stone-300">{p.consejo}</td>
              </tr>
            ))}
          </Tabla>
        </>
      )}
    </div>
  );
}
