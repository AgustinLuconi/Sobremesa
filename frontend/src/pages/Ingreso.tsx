import { useState, type FormEvent } from "react";
import { Link, Navigate } from "react-router-dom";
import { api } from "../api/cliente";
import { rutaInicio, useAuth } from "../auth/AuthContext";
import { Aviso, Boton, Campo, campo, Logo } from "../components/ui";
import { BotonTema } from "../tema/Tema";

const DEMOS = [
  { rol: "Cliente", detalle: "Pide desde el menú", email: "cliente@demo.com" },
  { rol: "Recepción", detalle: "Acepta y cobra", email: "recepcion@demo.com" },
  { rol: "Cocina", detalle: "Prepara pedidos", email: "cocina@demo.com" },
  { rol: "Admin", detalle: "Stock, caja y reportes", email: "admin@demo.com" },
];

export function Ingreso({ modo }: { modo: "login" | "registro" }) {
  const { usuario, entrar } = useAuth();
  const [nombre, setNombre] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  if (usuario) return <Navigate to={rutaInicio(usuario)} replace />;

  const ingresar = async (datos = { email, password }) => {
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

  const enviar = (e: FormEvent) => {
    e.preventDefault();
    void ingresar();
  };

  const esLogin = modo === "login";

  return (
    <main className="relative flex min-h-dvh items-center justify-center p-4">
      <BotonTema className="absolute right-3 top-[max(0.75rem,env(safe-area-inset-top))]" />
      <div className="w-full max-w-sm space-y-6">
        <div className="flex flex-col items-center gap-3 text-center">
          <Logo className="size-12" />
          <div>
            <h1 className="text-2xl font-bold tracking-tight">{esLogin ? "Ingresar" : "Crear cuenta"}</h1>
            <p className="text-sm text-stone-500 dark:text-stone-400">{esLogin ? "Pedidos, cocina y caja del restaurante" : "Para hacer y seguir tus pedidos"}</p>
          </div>
        </div>

        <div className="space-y-5 rounded-2xl bg-white dark:bg-carbon-800 p-6 shadow-tarjeta ring-1 ring-stone-900/[0.07] dark:ring-white/[0.08]">
          <form onSubmit={enviar} className="space-y-4">
            {!esLogin && (
              <Campo etiqueta="Nombre">
                <input className={campo} autoComplete="name" value={nombre} onChange={(e) => setNombre(e.target.value)} required minLength={2} />
              </Campo>
            )}
            <Campo etiqueta="Email">
              <input className={campo} type="email" autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </Campo>
            <Campo etiqueta="Contraseña" ayuda={esLogin ? undefined : "Mínimo 8 caracteres."}>
              <input
                className={campo}
                type="password"
                autoComplete={esLogin ? "current-password" : "new-password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={esLogin ? 1 : 8}
              />
            </Campo>
            {error && <Aviso>{error}</Aviso>}
            <Boton type="submit" tamano="lg" className="w-full" disabled={enviando}>
              {enviando ? "Ingresando…" : esLogin ? "Entrar" : "Registrarme"}
            </Boton>
          </form>

          <p className="text-center text-sm text-stone-600 dark:text-stone-300">
            {esLogin ? "¿No tenés cuenta? " : "¿Ya tenés cuenta? "}
            <Link className="font-semibold text-brasa-700 dark:text-brasa-300 underline-offset-2 hover:underline" to={esLogin ? "/registro" : "/login"}>
              {esLogin ? "Registrate" : "Ingresá"}
            </Link>
          </p>
        </div>

        {esLogin && (
          <section aria-labelledby="titulo-demos" className="space-y-2">
            <h2 id="titulo-demos" className="text-center text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
              Cuentas de prueba · contraseña demo1234
            </h2>
            <div className="grid grid-cols-2 gap-2">
              {DEMOS.map((d) => (
                <button
                  key={d.email}
                  type="button"
                  disabled={enviando}
                  onClick={() => ingresar({ email: d.email, password: "demo1234" })}
                  className="rounded-xl bg-white dark:bg-carbon-800 px-3 py-2.5 text-left shadow-tarjeta ring-1 ring-stone-900/[0.07] dark:ring-white/[0.08] transition hover:ring-brasa-400 disabled:opacity-50"
                >
                  <span className="block text-sm font-semibold">{d.rol}</span>
                  <span className="block text-xs text-stone-500 dark:text-stone-400">{d.detalle}</span>
                </button>
              ))}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
