import { createContext, useCallback, useContext, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { Boton, campo, Modal } from "./ui";

interface OpcionesConfirmar {
  titulo: string;
  mensaje?: ReactNode;
  confirmar?: string;
  cancelar?: string;
  peligro?: boolean;
}

interface OpcionesTexto {
  titulo: string;
  mensaje?: ReactNode;
  etiqueta: string;
  inicial?: string;
  tipo?: "text" | "number" | "password";
  confirmar?: string;
  /** Mínimo de caracteres para habilitar el botón (0 permite dejarlo vacío) */
  minimo?: number;
}

interface ValorDialogos {
  /** Reemplaza a window.confirm: devuelve true si la persona aceptó. */
  confirmar: (opciones: OpcionesConfirmar) => Promise<boolean>;
  /** Reemplaza a window.prompt: devuelve el texto o null si canceló. */
  pedirTexto: (opciones: OpcionesTexto) => Promise<string | null>;
  /** Reemplaza a window.alert. */
  avisar: (titulo: string, mensaje?: ReactNode) => Promise<void>;
}

type Abierto =
  | { tipo: "confirmar"; opciones: OpcionesConfirmar; resolver: (ok: boolean) => void }
  | { tipo: "texto"; opciones: OpcionesTexto; resolver: (texto: string | null) => void }
  | { tipo: "avisar"; titulo: string; mensaje?: ReactNode; resolver: () => void };

const Contexto = createContext<ValorDialogos | null>(null);

/**
 * Diálogos propios en lugar de confirm/prompt/alert del navegador: se ven igual que el resto de la app,
 * funcionan bien en tablets y celulares y se manejan con teclado.
 */
export function ProveedorDialogos({ children }: { children: ReactNode }) {
  const [abierto, setAbierto] = useState<Abierto | null>(null);

  const confirmar = useCallback(
    (opciones: OpcionesConfirmar) => new Promise<boolean>((resolver) => setAbierto({ tipo: "confirmar", opciones, resolver })),
    [],
  );
  const pedirTexto = useCallback(
    (opciones: OpcionesTexto) => new Promise<string | null>((resolver) => setAbierto({ tipo: "texto", opciones, resolver })),
    [],
  );
  const avisar = useCallback(
    (titulo: string, mensaje?: ReactNode) => new Promise<void>((resolver) => setAbierto({ tipo: "avisar", titulo, mensaje, resolver })),
    [],
  );
  const valor = useMemo(() => ({ confirmar, pedirTexto, avisar }), [confirmar, pedirTexto, avisar]);

  const cerrar = () => setAbierto(null);

  return (
    <Contexto.Provider value={valor}>
      {children}
      {abierto?.tipo === "confirmar" && (
        <Modal titulo={abierto.opciones.titulo} descripcion={abierto.opciones.mensaje} alCerrar={() => { abierto.resolver(false); cerrar(); }}>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Boton variante="secundario" onClick={() => { abierto.resolver(false); cerrar(); }}>
              {abierto.opciones.cancelar ?? "Volver"}
            </Boton>
            <Boton data-autofoco variante={abierto.opciones.peligro ? "peligro" : "primario"} onClick={() => { abierto.resolver(true); cerrar(); }}>
              {abierto.opciones.confirmar ?? "Aceptar"}
            </Boton>
          </div>
        </Modal>
      )}
      {abierto?.tipo === "texto" && (
        <DialogoTexto
          opciones={abierto.opciones}
          alTerminar={(texto) => {
            abierto.resolver(texto);
            cerrar();
          }}
        />
      )}
      {abierto?.tipo === "avisar" && (
        <Modal titulo={abierto.titulo} descripcion={abierto.mensaje} alCerrar={() => { abierto.resolver(); cerrar(); }}>
          <div className="flex justify-end">
            <Boton data-autofoco onClick={() => { abierto.resolver(); cerrar(); }}>Entendido</Boton>
          </div>
        </Modal>
      )}
    </Contexto.Provider>
  );
}

function DialogoTexto({ opciones, alTerminar }: { opciones: OpcionesTexto; alTerminar: (texto: string | null) => void }) {
  const [texto, setTexto] = useState(opciones.inicial ?? "");
  const minimo = opciones.minimo ?? 0;
  const enviar = (e: FormEvent) => {
    e.preventDefault();
    if (texto.trim().length >= minimo) alTerminar(texto.trim());
  };
  return (
    <Modal titulo={opciones.titulo} descripcion={opciones.mensaje} alCerrar={() => alTerminar(null)}>
      <form onSubmit={enviar} className="space-y-4">
        <label className="block space-y-1">
          <span className="text-sm font-medium text-stone-700 dark:text-stone-300">{opciones.etiqueta}</span>
          <input
            data-autofoco
            className={campo}
            type={opciones.tipo ?? "text"}
            inputMode={opciones.tipo === "number" ? "numeric" : undefined}
            autoComplete={opciones.tipo === "password" ? "new-password" : "off"}
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
          />
          {minimo > 0 && <span className="block text-xs text-stone-500 dark:text-stone-400">Mínimo {minimo} caracteres.</span>}
        </label>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Boton variante="secundario" onClick={() => alTerminar(null)}>Volver</Boton>
          <Boton type="submit" disabled={texto.trim().length < minimo}>{opciones.confirmar ?? "Aceptar"}</Boton>
        </div>
      </form>
    </Modal>
  );
}

export function useDialogos() {
  const valor = useContext(Contexto);
  if (!valor) throw new Error("useDialogos tiene que usarse dentro de ProveedorDialogos");
  return valor;
}
