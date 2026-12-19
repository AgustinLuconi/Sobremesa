import { useState, type ReactNode } from "react";
import { operacion } from "../api/cliente";
import type { EstadoCaja, TipoMovimientoCaja } from "../api/tipos";
import { useEnVivo } from "../hooks/useEnVivo";
import { hora, NOMBRE_METODO, plata } from "../utils/formato";
import { useDialogos } from "./Dialogos";
import { Aviso, Boton, campo, Cargando, Dato, Tarjeta } from "./ui";

const EVENTOS_CAJA = ["caja_actualizada", "pago_registrado", "estado_cambiado"] as const;

/** Estado de la caja abierta. Lo usan la pestaña Caja y el aviso de caja cerrada. */
export function useCaja() {
  return useEnVivo(() => operacion.cajaActual(), [...EVENTOS_CAJA]);
}

function Linea({ texto, valor, fuerte }: { texto: ReactNode; valor: string; fuerte?: boolean }) {
  return (
    <li className={`flex justify-between ${fuerte ? "border-t pt-1 font-semibold" : ""}`}>
      <span>{texto}</span>
      <span>{plata(valor)}</span>
    </li>
  );
}

/** Detalle de un turno: lo cobrado y el cálculo del efectivo que tiene que haber. */
export function DetalleTurno({ caja }: { caja: EstadoCaja }) {
  const diferencia = caja.diferencia === null ? null : Number(caja.diferencia);
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Tarjeta titulo={`Cobrado en el turno (${caja.cantidad_cobros} cobros)`}>
        <ul className="space-y-1 text-sm">
          {caja.cobros_por_metodo.map((m) => (
            <Linea key={m.nombre} texto={NOMBRE_METODO[m.nombre as keyof typeof NOMBRE_METODO] ?? m.nombre} valor={m.monto} />
          ))}
          {!caja.cobros_por_metodo.length && <li className="text-stone-500 dark:text-stone-400">Todavía no hay cobros.</li>}
          <Linea texto="Total" valor={caja.total_cobrado} fuerte />
        </ul>
      </Tarjeta>
      <Tarjeta titulo="Efectivo en el cajón">
        <ul className="space-y-1 text-sm">
          <Linea texto="Fondo inicial" valor={caja.fondo_inicial} />
          <Linea texto="+ Cobros en efectivo" valor={caja.efectivo_cobrado} />
          <Linea texto="+ Ingresos" valor={caja.ingresos} />
          <Linea texto="− Retiros" valor={caja.retiros} />
          <Linea texto="Tiene que haber" valor={caja.efectivo_esperado} fuerte />
          {caja.efectivo_contado !== null && <Linea texto="Se contó" valor={caja.efectivo_contado} />}
        </ul>
        {diferencia !== null && (
          <p className={`mt-2 rounded px-2 py-1 text-sm font-semibold ${diferencia === 0 ? "bg-emerald-50 dark:bg-emerald-400/10 text-emerald-800 dark:text-emerald-200" : diferencia > 0 ? "bg-amber-50 dark:bg-amber-400/10 text-amber-900 dark:text-amber-200" : "bg-red-50 dark:bg-red-400/10 text-red-800 dark:text-red-200"}`}>
            {diferencia === 0 ? "La caja cerró justa." : diferencia > 0 ? `Sobran ${plata(diferencia)}.` : `Faltan ${plata(-diferencia)}.`}
          </p>
        )}
        {caja.notas && <p className="mt-2 text-sm text-stone-600 dark:text-stone-300">Nota: {caja.notas}</p>}
      </Tarjeta>
      {caja.movimientos.length > 0 && (
        <Tarjeta titulo="Retiros e ingresos" className="lg:col-span-2">
          <ul className="space-y-1 text-sm">
            {caja.movimientos.map((m) => (
              <li key={m.id} className="flex justify-between gap-2">
                <span>{hora(m.creado_en)} · {m.tipo === "RETIRO" ? "Retiro" : "Ingreso"}: {m.motivo}</span>
                <span className={m.tipo === "RETIRO" ? "text-red-700 dark:text-red-300" : "text-emerald-700 dark:text-emerald-300"}>
                  {m.tipo === "RETIRO" ? "−" : "+"}{plata(m.monto)}
                </span>
              </li>
            ))}
          </ul>
        </Tarjeta>
      )}
    </div>
  );
}

/** Abrir la caja, cargar retiros o ingresos y cerrarla con el arqueo. */
export function PanelCaja() {
  const { datos: caja, error, cargado, recargar, setDatos } = useCaja();
  const [fondo, setFondo] = useState("");
  const [mov, setMov] = useState({ tipo: "RETIRO" as TipoMovimientoCaja, monto: "", motivo: "" });
  const [contado, setContado] = useState("");
  const [notas, setNotas] = useState("");
  const [cierre, setCierre] = useState<EstadoCaja | null>(null);
  const [errorAccion, setErrorAccion] = useState<string | null>(null);
  const { confirmar } = useDialogos();

  const hacer = async (accion: () => Promise<EstadoCaja>, despues?: (c: EstadoCaja) => void) => {
    setErrorAccion(null);
    try {
      const resultado = await accion();
      despues?.(resultado);
      recargar();
    } catch (e) {
      setErrorAccion(e instanceof Error ? e.message : "No se pudo completar la acción");
    }
  };

  if (error) return <Aviso>{error}</Aviso>;
  if (!cargado) return <Cargando filas={2} />;

  return (
    <div className="space-y-4">
      {errorAccion && <Aviso alCerrar={() => setErrorAccion(null)}>{errorAccion}</Aviso>}
      {cierre && (
        <Tarjeta titulo={`Cierre del turno #${cierre.id}`}>
          <DetalleTurno caja={cierre} />
          <Boton variante="secundario" className="mt-3" onClick={() => setCierre(null)}>Listo</Boton>
        </Tarjeta>
      )}

      {caja === null && !cierre && (
        <Tarjeta titulo="La caja está cerrada">
          <p className="mb-3 text-sm text-stone-600 dark:text-stone-300">Abrila con el cambio que hay en el cajón para empezar el turno.</p>
          <div className="flex flex-wrap gap-2">
            <input aria-label="Fondo de cambio" className={`${campo} w-48`} type="number" min="0" step="0.01" placeholder="Fondo de cambio"
              value={fondo} onChange={(e) => setFondo(e.target.value)} />
            <Boton disabled={fondo === ""} onClick={() => hacer(() => operacion.abrirCaja(fondo), () => setFondo(""))}>
              Abrir caja
            </Boton>
          </div>
        </Tarjeta>
      )}

      {caja && (
        <>
          <p className="text-sm text-stone-600 dark:text-stone-300">
            Caja abierta por {caja.abierta_por} a las {hora(caja.abierta_en)}.
          </p>
          <div className="grid gap-3 sm:grid-cols-3">
            <Dato titulo="Cobrado en el turno" valor={plata(caja.total_cobrado)} tono="bien" />
            <Dato titulo="Efectivo que tiene que haber" valor={plata(caja.efectivo_esperado)} />
            <Dato titulo="Retiros" valor={plata(caja.retiros)} tono={Number(caja.retiros) ? "alerta" : "normal"} />
          </div>
          <DetalleTurno caja={caja} />
          <div className="grid gap-4 lg:grid-cols-2">
            <Tarjeta titulo="Retiro o ingreso de efectivo">
              <div className="grid gap-2 sm:grid-cols-3">
                <select className={campo} value={mov.tipo} onChange={(e) => setMov({ ...mov, tipo: e.target.value as TipoMovimientoCaja })}>
                  <option value="RETIRO">Retiro</option>
                  <option value="INGRESO">Ingreso</option>
                </select>
                <input aria-label="Monto" className={campo} type="number" min="0.01" step="0.01" placeholder="Monto" value={mov.monto}
                  onChange={(e) => setMov({ ...mov, monto: e.target.value })} />
                <input aria-label="Motivo" className={campo} placeholder="Motivo" value={mov.motivo} onChange={(e) => setMov({ ...mov, motivo: e.target.value })} />
              </div>
              <Boton className="mt-2" disabled={!Number(mov.monto) || mov.motivo.trim().length < 3}
                onClick={() => hacer(() => operacion.movimientoCaja(mov.tipo, mov.monto, mov.motivo), () => setMov({ ...mov, monto: "", motivo: "" }))}>
                Registrar
              </Boton>
            </Tarjeta>
            <Tarjeta titulo="Cerrar caja">
              <p className="mb-2 text-sm text-stone-600 dark:text-stone-300">Contá el efectivo del cajón y cargalo. El sistema calcula si sobra o falta.</p>
              <div className="grid gap-2 sm:grid-cols-2">
                <input aria-label="Efectivo contado" className={campo} type="number" min="0" step="0.01" placeholder="Efectivo contado" value={contado}
                  onChange={(e) => setContado(e.target.value)} />
                <input aria-label="Nota (opcional)" className={campo} placeholder="Nota (opcional)" value={notas} onChange={(e) => setNotas(e.target.value)} />
              </div>
              <Boton variante="peligro" className="mt-2" disabled={contado === ""}
                onClick={async () => {
                  const ok = await confirmar({
                    titulo: "¿Cerrar la caja?",
                    mensaje: "Después no se puede reabrir este turno.",
                    confirmar: "Cerrar caja",
                    peligro: true,
                  });
                  if (!ok) return;
                  hacer(() => operacion.cerrarCaja(contado, notas), (c) => {
                    setCierre(c);
                    setDatos(null);
                    setContado("");
                    setNotas("");
                  });
                }}>
                Cerrar caja
              </Boton>
            </Tarjeta>
          </div>
        </>
      )}
    </div>
  );
}
