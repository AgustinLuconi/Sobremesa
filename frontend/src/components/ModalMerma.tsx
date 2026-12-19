import { useEffect, useState, type FormEvent } from "react";
import { operacion } from "../api/cliente";
import type { InsumoSimple, MotivoMerma } from "../api/tipos";
import { NOMBRE_MOTIVO_MERMA, NOMBRE_UNIDAD, numero } from "../utils/formato";
import { Aviso, Boton, Campo, campo, Modal } from "./ui";

/** Registrar un insumo que se tiró (vencido, roto, mal preparado). Lo usan cocina y admin. */
export function ModalMerma({ alCerrar, alGuardar }: { alCerrar: () => void; alGuardar?: () => void }) {
  const [insumos, setInsumos] = useState<InsumoSimple[] | null>(null);
  const [insumoId, setInsumoId] = useState("");
  const [cantidad, setCantidad] = useState("");
  const [motivo, setMotivo] = useState<MotivoMerma>("VENCIMIENTO");
  const [detalle, setDetalle] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [listo, setListo] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    operacion.insumosMerma().then(setInsumos).catch(() => setError("No se pudieron cargar los insumos"));
  }, []);

  const elegido = insumos?.find((i) => String(i.id) === insumoId);

  const guardar = async (e: FormEvent) => {
    e.preventDefault();
    setEnviando(true);
    setError(null);
    setListo(null);
    try {
      const merma = await operacion.registrarMerma({ insumo_id: Number(insumoId), cantidad, motivo, detalle });
      setListo(`Quedó registrada: ${numero(merma.cantidad)} ${NOMBRE_UNIDAD[merma.unidad]} de ${merma.nombre_insumo}.`);
      setCantidad("");
      setDetalle("");
      alGuardar?.();
      operacion.insumosMerma().then(setInsumos).catch(() => undefined);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo registrar la merma");
    } finally {
      setEnviando(false);
    }
  };

  return (
    <Modal titulo="Registrar merma" descripcion="Lo que se tira se descuenta del stock y cuenta en el costo real." alCerrar={alCerrar}>
      <form onSubmit={guardar} className="space-y-3">
        <Campo etiqueta="Insumo">
          <select className={campo} value={insumoId} onChange={(e) => setInsumoId(e.target.value)} required disabled={!insumos}>
            <option value="">{insumos ? "Elegí el insumo" : "Cargando…"}</option>
            {insumos?.map((i) => (
              <option key={i.id} value={i.id}>
                {i.nombre} (hay {numero(i.stock_actual)} {NOMBRE_UNIDAD[i.unidad]})
              </option>
            ))}
          </select>
        </Campo>
        <div className="grid grid-cols-2 gap-3">
          <Campo etiqueta={`Cantidad${elegido ? ` (${NOMBRE_UNIDAD[elegido.unidad]})` : ""}`}>
            <input className={campo} type="number" inputMode="decimal" min="0.001" step="0.001" value={cantidad}
              onChange={(e) => setCantidad(e.target.value)} required />
          </Campo>
          <Campo etiqueta="Motivo">
            <select className={campo} value={motivo} onChange={(e) => setMotivo(e.target.value as MotivoMerma)}>
              {Object.entries(NOMBRE_MOTIVO_MERMA).map(([v, n]) => <option key={v} value={v}>{n}</option>)}
            </select>
          </Campo>
        </div>
        <Campo etiqueta="Detalle (opcional)">
          <input className={campo} maxLength={200} value={detalle} onChange={(e) => setDetalle(e.target.value)} />
        </Campo>
        {error && <Aviso>{error}</Aviso>}
        {listo && <Aviso tipo="ok">{listo}</Aviso>}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Boton variante="secundario" onClick={alCerrar}>Cerrar</Boton>
          <Boton type="submit" disabled={enviando || !insumoId || !Number(cantidad)}>{enviando ? "Guardando…" : "Guardar"}</Boton>
        </div>
      </form>
    </Modal>
  );
}
