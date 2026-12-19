import { useState } from "react";
import { api } from "../api/cliente";
import type { MetodoPago, Pedido } from "../api/tipos";
import { NOMBRE_METODO, plata } from "../utils/formato";
import { Aviso, Boton } from "./ui";

interface Props {
  pedido: Pedido;
  alCerrar: () => void;
  alCobrar: (pedido: Pedido) => void;
}

export function ModalCobro({ pedido, alCerrar, alCobrar }: Props) {
  const [metodo, setMetodo] = useState<MetodoPago>("EFECTIVO");
  const [monto, setMonto] = useState(pedido.saldo);
  const [referencia, setReferencia] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [vuelto, setVuelto] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const cobrar = async () => {
    setEnviando(true);
    setError(null);
    try {
      const resultado = await api.cobrar(pedido.id, metodo, monto, referencia);
      alCobrar(resultado.pedido);
      if (Number(resultado.vuelto) > 0) setVuelto(resultado.vuelto);
      else alCerrar();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo registrar el cobro");
    } finally {
      setEnviando(false);
    }
  };

  const campo = "w-full rounded-lg border border-stone-300 px-3 py-2";

  return (
    <div className="fixed inset-0 z-20 flex items-center justify-center bg-black/40 p-4" onClick={alCerrar}>
      <div className="w-full max-w-sm space-y-4 rounded-2xl bg-white p-5" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-lg font-bold">Cobrar pedido #{pedido.id}</h2>
        {vuelto ? (
          <>
            <p className="text-center text-2xl font-bold text-emerald-700">Vuelto: {plata(vuelto)}</p>
            <Boton className="w-full" onClick={alCerrar}>Listo</Boton>
          </>
        ) : (
          <>
            <p className="text-sm text-stone-600">
              Total {plata(pedido.total)} · Falta <strong>{plata(pedido.saldo)}</strong>
            </p>
            <label className="block space-y-1 text-sm">
              <span>Medio de pago</span>
              <select className={campo} value={metodo} onChange={(e) => setMetodo(e.target.value as MetodoPago)}>
                {Object.entries(NOMBRE_METODO).map(([valor, nombre]) => (
                  <option key={valor} value={valor}>{nombre}</option>
                ))}
              </select>
            </label>
            <label className="block space-y-1 text-sm">
              <span>{metodo === "EFECTIVO" ? "Con cuánto paga" : "Monto"}</span>
              <input className={campo} type="number" min="0.01" step="0.01" value={monto} onChange={(e) => setMonto(e.target.value)} />
            </label>
            {metodo !== "EFECTIVO" && (
              <label className="block space-y-1 text-sm">
                <span>Referencia (opcional)</span>
                <input className={campo} placeholder="Nº de operación o cupón" value={referencia} onChange={(e) => setReferencia(e.target.value)} />
              </label>
            )}
            {metodo === "MERCADOPAGO" && (
              <p className="text-xs text-stone-500">Se registra a mano: el cobro se hace en la app de MercadoPago.</p>
            )}
            {error && <Aviso>{error}</Aviso>}
            <div className="flex gap-2">
              <Boton variante="secundario" className="flex-1" onClick={alCerrar}>Cancelar</Boton>
              <Boton className="flex-1" disabled={enviando || !Number(monto)} onClick={cobrar}>Registrar cobro</Boton>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
