import { useState, type FormEvent } from "react";
import { Link, Navigate } from "react-router-dom";
import { api } from "../api/cliente";
import { rutaInicio, useAuth } from "../auth/AuthContext";
import { Aviso, Boton } from "../components/ui";

const DEMOS = [
  { rol: "Cliente", email: "cliente@demo.com" },
  { rol: "Recepción", email: "recepcion@demo.com" },
  { rol: "Cocina", email: "cocina@demo.com" },
  { rol: "Admin", email: "admin@demo.com" },
];

export function Ingreso({ modo }: { modo: "login" | "registro" }) {
  const { usuario, entrar } = useAuth();
  const [nombre, setNombre] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  if (usuario) return <Navigate to={rutaInicio(usuario)} replace />;

  const enviar = async (e: FormEvent, datos = { email, password }) => {
    e.preventDefault();
    setEnviando(true);
    setError(null);
    try {
      entrar(modo === "registro" ? await api.registro(nombre, datos.email, datos.password) : await api.login(datos.email, datos.password));
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo ingresar");
    } finally {
      setEnviando(false);
    }
  };

  const campo = "w-full rounded-lg border border-stone-300 px-3 py-2";

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-sm space-y-6 rounded-2xl bg-white p-6 shadow-sm ring-1 ring-stone-200">
        <div className="text-center">
          <p className="text-4xl">🍽️</p>
          <h1 className="text-xl font-bold">{modo === "login" ? "Ingresar" : "Crear cuenta"}</h1>
        </div>
        <form onSubmit={enviar} className="space-y-3">
          {modo === "registro" && (
            <input className={campo} placeholder="Nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} required minLength={2} />
          )}
          <input className={campo} type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          <input
            className={campo}
            type="password"
            placeholder="Contraseña"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={modo === "registro" ? 8 : 1}
          />
          {error && <Aviso>{error}</Aviso>}
          <Boton className="w-full" disabled={enviando}>
            {modo === "login" ? "Entrar" : "Registrarme"}
          </Boton>
        </form>

        <p className="text-center text-sm text-stone-600">
          {modo === "login" ? (
            <>¿No tenés cuenta? <Link className="text-orange-700 underline" to="/registro">Registrate</Link></>
          ) : (
            <>¿Ya tenés cuenta? <Link className="text-orange-700 underline" to="/login">Ingresá</Link></>
          )}
        </p>

        {modo === "login" && (
          <div className="space-y-2 border-t pt-4">
            <p className="text-center text-xs text-stone-500">Cuentas de prueba (contraseña demo1234)</p>
            <div className="grid grid-cols-2 gap-2">
              {DEMOS.map((d) => (
                <Boton
                  key={d.email}
                  type="button"
                  variante="secundario"
                  disabled={enviando}
                  onClick={(e) => enviar(e, { email: d.email, password: "demo1234" })}
                >
                  {d.rol}
                </Boton>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
