import { useState } from "react";
import { operacion } from "../../api/cliente";
import type { EstadoCaja } from "../../api/tipos";
import { DetalleTurno, PanelCaja } from "../../components/PanelCaja";
import { Aviso, Boton, Tabla, Tarjeta } from "../../components/ui";
import { useEnVivo } from "../../hooks/useEnVivo";
import { fecha, hora, plata } from "../../utils/formato";

export function CajaAdmin() {
  const { datos: turnos, error } = useEnVivo(() => operacion.turnos(), ["caja_actualizada"]);
  const [detalle, setDetalle] = useState<EstadoCaja | null>(null);

  return (
    <div className="space-y-6">
      <PanelCaja />
      <section className="space-y-2">
        <h2 className="text-lg font-semibold">Turnos anteriores</h2>
        {error && <Aviso>{error}</Aviso>}
        <Tabla encabezados={["Turno", "Abrió", "Cobrado", "Tenía que haber", "Se contó", "Diferencia", ""]}>
          {(turnos ?? []).map((t) => {
            const dif = t.diferencia === null ? null : Number(t.diferencia);
            return (
              <tr key={t.id}>
                <td className="p-3">
                  #{t.id} · {fecha(t.abierta_en)} {hora(t.abierta_en)}
                  {t.cerrada_en ? ` a ${hora(t.cerrada_en)}` : " (abierta)"}
                </td>
                <td className="p-3">{t.abierta_por}</td>
                <td className="p-3">{plata(t.total_cobrado)}</td>
                <td className="p-3">{plata(t.efectivo_esperado)}</td>
                <td className="p-3">{t.efectivo_contado === null ? "—" : plata(t.efectivo_contado)}</td>
                <td className={`p-3 font-semibold ${dif === null ? "" : dif === 0 ? "text-emerald-700 dark:text-emerald-300" : dif > 0 ? "text-amber-700 dark:text-amber-300" : "text-red-700 dark:text-red-300"}`}>
                  {dif === null ? "—" : dif > 0 ? `+${plata(dif)}` : plata(dif)}
                </td>
                <td className="p-3 text-right">
                  <Boton variante="secundario" onClick={() => operacion.turno(t.id).then(setDetalle)}>Ver</Boton>
                </td>
              </tr>
            );
          })}
        </Tabla>
        {turnos && !turnos.length && <p className="text-sm text-stone-500 dark:text-stone-400">Todavía no se abrió ninguna caja.</p>}
      </section>
      {detalle && (
        <Tarjeta titulo={`Turno #${detalle.id}`}>
          <DetalleTurno caja={detalle} />
          <Boton variante="secundario" className="mt-3" onClick={() => setDetalle(null)}>Cerrar</Boton>
        </Tarjeta>
      )}
    </div>
  );
}
