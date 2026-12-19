import { useEffect, useRef, useState, type FormEvent } from "react";
import { api } from "../api/cliente";
import type { MetodoPago, Pedido } from "../api/tipos";
import { NOMBRE_METODO, plata } from "../utils/formato";
import { Aviso, Boton, Campo, campo, Modal } from "./ui";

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
  const botonListo = useRef<HTMLButtonElement>(null);

  // Al mostrar el vuelto, el foco pasa al botón "Listo" (el botón de cobrar ya no existe)
  useEffect(() => {
    if (vuelto) botonListo.current?.focus();
  }, [vuelto]);

  const cobrar = async (e: FormEvent) => {
    e.preventDefault();
    setEnviando(true);
    setError(null);
    try {
      const resultado = await api.cobrar(pedido.id, metodo, monto, referencia);
      alCobrar(resultado.pedido);
      if (Number(resultado.vuelto) > 0) setVuelto(resultado.vuelto);
      else alCerrar();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo registrar el cobro");
    } finally {
      setEnviando(false);
    }
  };

  return (
    <Modal titulo={`Cobrar pedido #${pedido.id}`} alCerrar={alCerrar}>
      {vuelto ? (
        <div className="space-y-4 text-center">
          <div className="cifras rounded-2xl bg-emerald-50 dark:bg-emerald-400/10 py-6 ring-1 ring-inset ring-emerald-200 dark:ring-emerald-400/25">
            <p className="text-sm font-medium text-emerald-800 dark:text-emerald-200">Vuelto</p>
            <p role="status" className="text-4xl font-black tracking-tight text-emerald-800 dark:text-emerald-200">{plata(vuelto)}</p>
          </div>
          <Boton ref={botonListo} tamano="lg" className="w-full" onClick={alCerrar}>Listo</Boton>
        </div>
      ) : (
        <form onSubmit={cobrar} className="space-y-4">
          <div className="cifras grid grid-cols-2 gap-2 text-center">
            <div className="rounded-xl bg-stone-100 dark:bg-carbon-700 p-2.5">
              <p className="text-xs text-stone-500 dark:text-stone-400">Total</p>
              <p className="font-bold">{plata(pedido.total)}</p>
            </div>
            <div className="rounded-xl bg-brasa-50 dark:bg-brasa-400/10 p-2.5 ring-1 ring-inset ring-brasa-200 dark:ring-brasa-400/30">
              <p className="text-xs text-brasa-800 dark:text-brasa-200">Falta cobrar</p>
              <p className="font-bold text-brasa-800 dark:text-brasa-200">{plata(pedido.saldo)}</p>
            </div>
          </div>
          <fieldset>
            <legend className="mb-1 text-sm font-medium text-stone-700 dark:text-stone-300">Medio de pago</legend>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {(Object.entries(NOMBRE_METODO) as [MetodoPago, string][]).map(([valor, nombre]) => (
                <label
                  key={valor}
                  className={`flex min-h-10 items-center justify-center rounded-lg px-2 text-sm font-semibold ring-1 ring-inset transition has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-brasa-500 ${
                    metodo === valor ? "bg-brasa-50 dark:bg-brasa-400/10 text-brasa-800 dark:text-brasa-200 ring-brasa-500" : "bg-white dark:bg-carbon-800 text-stone-700 dark:text-stone-300 ring-stone-300 dark:ring-carbon-600 hover:bg-stone-50 dark:hover:bg-white/[0.03]"
                  }`}
                >
                  <input type="radio" name="metodo" value={valor} checked={metodo === valor} onChange={() => setMetodo(valor)} className="sr-only" />
                  {nombre}
                </label>
              ))}
            </div>
          </fieldset>
          <Campo etiqueta={metodo === "EFECTIVO" ? "Con cuánto paga" : "Monto"}>
            <input data-autofoco className={`${campo} cifras text-lg font-semibold`} type="number" inputMode="decimal" min="0.01" step="0.01" value={monto}
              onChange={(e) => setMonto(e.target.value)} required />
          </Campo>
          {metodo !== "EFECTIVO" && (
            <Campo etiqueta="Referencia (opcional)">
              <input aria-label="Nº de operación o cupón" className={campo} placeholder="Nº de operación o cupón" value={referencia} onChange={(e) => setReferencia(e.target.value)} />
            </Campo>
          )}
          {metodo === "MERCADOPAGO" && <p className="text-xs text-stone-500 dark:text-stone-400">Se registra a mano: el cobro se hace en la app de MercadoPago.</p>}
          {error && <Aviso>{error}</Aviso>}
          <div className="flex flex-col-reverse gap-2 sm:flex-row">
            <Boton variante="secundario" className="sm:flex-1" onClick={alCerrar}>Volver</Boton>
            <Boton type="submit" className="sm:flex-1" disabled={enviando || !Number(monto)}>
              {enviando ? "Registrando…" : "Registrar cobro"}
            </Boton>
          </div>
        </form>
      )}
    </Modal>
  );
}
