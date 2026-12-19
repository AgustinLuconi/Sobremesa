import { admin } from "../../api/cliente";
import { SelectorFechas, useFechas } from "../../components/SelectorFechas";
import { Aviso, Cargando, Dato, Tarjeta } from "../../components/ui";
import { useEnVivo } from "../../hooks/useEnVivo";
import { NOMBRE_CATEGORIA_GASTO, NOMBRE_METODO, plata } from "../../utils/formato";

export function ResumenAdmin({ irA }: { irA: (vista: "insumos" | "compras") => void }) {
  const fechas = useFechas("hoy");
  const { desde, hasta } = fechas;
  const { datos: r, error, cargado } = useEnVivo(
    () => admin.resumen(desde, hasta),
    ["pedido_creado", "estado_cambiado", "pago_registrado", "gastos_actualizados", "compras_actualizadas", "stock_actualizado"],
    [desde, hasta],
  );

  return (
    <div className="space-y-4">
      <SelectorFechas {...fechas} />
      {error && <Aviso>{error}</Aviso>}
      {!cargado && <Cargando filas={2} />}

      {r && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Dato titulo="Ingresos" valor={plata(r.ingresos)} tono="bien" />
            <Dato titulo="Gastos + compras" valor={plata(Number(r.gastos) + Number(r.compras))} tono="mal" />
            <Dato titulo="Resultado" valor={plata(r.resultado)} tono={Number(r.resultado) >= 0 ? "bien" : "mal"} />
            <Dato titulo="Ticket promedio" valor={plata(r.ticket_promedio)} />
            <Dato titulo="Pedidos entregados" valor={r.pedidos_entregados} />
            <Dato titulo="En curso" valor={r.pedidos_en_curso} />
            <Dato titulo="Cancelados" valor={r.pedidos_cancelados} tono={r.pedidos_cancelados ? "alerta" : "normal"} />
            <Dato titulo="Deuda con proveedores" valor={plata(r.deuda_proveedores)} tono={Number(r.deuda_proveedores) ? "alerta" : "normal"} />
          </div>

          {r.insumos_bajo_stock > 0 && (
            <Aviso tipo="alerta">
              <span className="flex flex-wrap items-center justify-between gap-2">
                {r.insumos_bajo_stock === 1 ? "Hay 1 insumo con stock bajo." : `Hay ${r.insumos_bajo_stock} insumos con stock bajo.`}
                <button type="button" onClick={() => irA("insumos")} className="font-semibold underline underline-offset-2">Ver stock</button>
              </span>
            </Aviso>
          )}

          <div className="grid gap-4 lg:grid-cols-3">
            <Tarjeta titulo="Más vendidos">
              <ol className="space-y-1 text-sm">
                {r.mas_vendidos.map((p) => (
                  <li key={p.nombre} className="flex justify-between">
                    <span>{p.cantidad}× {p.nombre}</span>
                    <span className="text-stone-600 dark:text-stone-300">{plata(p.total)}</span>
                  </li>
                ))}
                {!r.mas_vendidos.length && <li className="text-stone-500 dark:text-stone-400">Sin ventas entregadas en el período</li>}
              </ol>
            </Tarjeta>
            <Tarjeta titulo="Ingresos por medio de pago">
              <ul className="space-y-1 text-sm">
                {r.ingresos_por_metodo.map((m) => (
                  <li key={m.nombre} className="flex justify-between">
                    <span>{NOMBRE_METODO[m.nombre as keyof typeof NOMBRE_METODO] ?? m.nombre}</span>
                    <span>{plata(m.monto)}</span>
                  </li>
                ))}
                {!r.ingresos_por_metodo.length && <li className="text-stone-500 dark:text-stone-400">Sin cobros en el período</li>}
              </ul>
            </Tarjeta>
            <Tarjeta titulo="Gastos por categoría">
              <ul className="space-y-1 text-sm">
                {r.gastos_por_categoria.map((g) => (
                  <li key={g.nombre} className="flex justify-between">
                    <span>{NOMBRE_CATEGORIA_GASTO[g.nombre as keyof typeof NOMBRE_CATEGORIA_GASTO] ?? g.nombre}</span>
                    <span>{plata(g.monto)}</span>
                  </li>
                ))}
                {!r.gastos_por_categoria.length && <li className="text-stone-500 dark:text-stone-400">Sin gastos en el período</li>}
                <li className="flex justify-between border-t border-stone-200 dark:border-white/10 pt-1">
                  <button type="button" className="font-medium text-brasa-700 dark:text-brasa-300 underline underline-offset-2" onClick={() => irA("compras")}>Compras recibidas</button>
                  <span>{plata(r.compras)}</span>
                </li>
              </ul>
            </Tarjeta>
          </div>
        </>
      )}
    </div>
  );
}
