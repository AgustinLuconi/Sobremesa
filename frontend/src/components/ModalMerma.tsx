import { useEffect, useState } from "react";
import { operacion } from "../api/cliente";
import type { InsumoSimple, MotivoMerma } from "../api/tipos";
import { NOMBRE_MOTIVO_MERMA, NOMBRE_UNIDAD, numero } from "../utils/formato";
import { Aviso, Boton, campo } from "./ui";

/** Registrar un insumo que se tiró (vencido, roto, mal preparado). Lo usan cocina y admin. */
export function ModalMerma({ alCerrar, alGuardar }: { alCerrar: () => void; alGuardar?: () => void }) {
  const [insumos, setInsumos] = useState<InsumoSimple[]>([]);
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

  const elegido = insumos.find((i) => String(i.id) === insumoId);

  const guardar = async () => {
    setEnviando(true);
    setError(null);
    try {
      const merma = await operacion.registrarMerma({ insumo_id: Number(insumoId), cantidad, motivo, detalle });
      setListo(`Quedó registrada: ${numero(merma.cantidad)} ${NOMBRE_UNIDAD[merma.unidad]} de ${merma.nombre_insumo}.`);
      setCantidad("");
      setDetalle("");
      alGuardar?.();
      operacion.insumosMerma().then(setInsumos).catch(() => undefined);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo registrar la merma");
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className="fixed inset-0 z-20 flex items-center justify-center bg-black/40 p-4" onClick={alCerrar}>
      <div className="w-full max-w-sm space-y-3 rounded-2xl bg-white p-5" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-lg font-bold">Registrar merma</h2>
        <p className="text-sm text-stone-600">Lo que se tira se descuenta del stock y cuenta en el costo real.</p>
        <select className={campo} value={insumoId} onChange={(e) => setInsumoId(e.target.value)}>
          <option value="">Elegí el insumo</option>
          {insumos.map((i) => (
            <option key={i.id} value={i.id}>{i.nombre} (hay {numero(i.stock_actual)} {NOMBRE_UNIDAD[i.unidad]})</option>
          ))}
        </select>
        <div className="flex items-center gap-2">
          <input className={campo} type="number" min="0.001" step="0.001" placeholder="Cantidad" value={cantidad}
            onChange={(e) => setCantidad(e.target.value)} />
          <span className="text-sm text-stone-500">{elegido ? NOMBRE_UNIDAD[elegido.unidad] : ""}</span>
        </div>
        <select className={campo} value={motivo} onChange={(e) => setMotivo(e.target.value as MotivoMerma)}>
          {Object.entries(NOMBRE_MOTIVO_MERMA).map(([v, n]) => <option key={v} value={v}>{n}</option>)}
        </select>
        <input className={campo} placeholder="Detalle (opcional)" maxLength={200} value={detalle}
          onChange={(e) => setDetalle(e.target.value)} />
        {error && <Aviso>{error}</Aviso>}
        {listo && <Aviso tipo="ok">{listo}</Aviso>}
        <div className="flex gap-2">
          <Boton variante="secundario" className="flex-1" onClick={alCerrar}>Cerrar</Boton>
          <Boton className="flex-1" disabled={enviando || !insumoId || !Number(cantidad)} onClick={guardar}>Guardar</Boton>
        </div>
      </div>
    </div>
  );
}
