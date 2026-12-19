import { useState } from "react";
import { admin } from "../../api/cliente";
import { Aviso, Boton, campo, Dato, Tarjeta } from "../../components/ui";
import { useEnVivo } from "../../hooks/useEnVivo";
import { hoyIso, NOMBRE_CATEGORIA_GASTO, NOMBRE_METODO, plata, primerDiaDelMes } from "../../utils/formato";

const RANGOS = [
  { nombre: "Hoy", desde: () => hoyIso(), hasta: () => hoyIso() },
  { nombre: "Últimos 7 días", desde: () => hoyIso(-6), hasta: () => hoyIso() },
  { nombre: "Este mes", desde: primerDiaDelMes, hasta: () => hoyIso() },
];

export function ResumenAdmin({ irA }: { irA: (vista: "insumos" | "compras") => void }) {
  const [desde, setDesde] = useState(hoyIso());
  const [hasta, setHasta] = useState(hoyIso());
  const { datos: r, error } = useEnVivo(
    () => admin.resumen(desde, hasta),
    ["pedido_creado", "estado_cambiado", "pago_registrado", "gastos_actualizados", "compras_actualizadas", "stock_actualizado"],
    [desde, hasta],
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-2">
        {RANGOS.map((rango) => (
          <Boton key={rango.nombre} variante="secundario" onClick={() => { setDesde(rango.desde()); setHasta(rango.hasta()); }}>
            {rango.nombre}
          </Boton>
        ))}
        <input type="date" className={`${campo} w-auto`} value={desde} onChange={(e) => setDesde(e.target.value)} />
        <span className="pb-2 text-stone-500">a</span>
        <input type="date" className={`${campo} w-auto`} value={hasta} onChange={(e) => setHasta(e.target.value)} />
      </div>
      {error && <Aviso>{error}</Aviso>}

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
            <button onClick={() => irA("insumos")} className="w-full text-left">
              <Aviso>Hay {r.insumos_bajo_stock} insumo(s) con stock bajo. Tocá acá para verlos.</Aviso>
            </button>
          )}

          <div className="grid gap-4 lg:grid-cols-3">
            <Tarjeta titulo="Más vendidos">
              <ol className="space-y-1 text-sm">
                {r.mas_vendidos.map((p) => (
                  <li key={p.nombre} className="flex justify-between">
                    <span>{p.cantidad}× {p.nombre}</span>
                    <span className="text-stone-600">{plata(p.total)}</span>
                  </li>
                ))}
                {!r.mas_vendidos.length && <li className="text-stone-500">Sin ventas entregadas en el período</li>}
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
                {!r.ingresos_por_metodo.length && <li className="text-stone-500">Sin cobros en el período</li>}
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
                <li className="flex justify-between border-t pt-1">
                  <button className="text-orange-700 underline" onClick={() => irA("compras")}>Compras recibidas</button>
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
