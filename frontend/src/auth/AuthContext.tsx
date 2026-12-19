import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api, EVENTO_SESION_VENCIDA, tokenGuardado } from "../api/cliente";
import type { Token, Usuario } from "../api/tipos";

interface ValorAuth {
  usuario: Usuario | null;
  cargando: boolean;
  entrar: (token: Token) => void;
  salir: () => void;
}

const Contexto = createContext<ValorAuth | null>(null);

export function ProveedorAuth({ children }: { children: ReactNode }) {
  const [usuario, setUsuario] = useState<Usuario | null>(null);
  const [cargando, setCargando] = useState(true);

  useEffect(() => {
    if (!tokenGuardado.leer()) {
      setCargando(false);
      return;
    }
    api
      .yo()
      .then(setUsuario)
      .catch(() => tokenGuardado.borrar())
      .finally(() => setCargando(false));
  }, []);

  const entrar = useCallback((token: Token) => {
    tokenGuardado.guardar(token.access_token);
    setUsuario(token.usuario);
  }, []);

  const salir = useCallback(() => {
    tokenGuardado.borrar();
    setUsuario(null);
  }, []);

  // Si el backend rechaza el token (venció o desactivaron al usuario), se vuelve al login
  useEffect(() => {
    const alVencer = () => setUsuario(null);
    window.addEventListener(EVENTO_SESION_VENCIDA, alVencer);
    return () => window.removeEventListener(EVENTO_SESION_VENCIDA, alVencer);
  }, []);

  const valor = useMemo(() => ({ usuario, cargando, entrar, salir }), [usuario, cargando, entrar, salir]);
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useAuth() {
  const valor = useContext(Contexto);
  if (!valor) throw new Error("useAuth tiene que usarse dentro de ProveedorAuth");
  return valor;
}

export function rutaInicio(usuario: Usuario) {
  return { CLIENTE: "/cliente", RECEPCION: "/recepcion", COCINA: "/cocina", ADMIN: "/admin" }[usuario.rol];
}
