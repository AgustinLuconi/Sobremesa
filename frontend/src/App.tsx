import { lazy, Suspense, type ReactNode } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import type { Rol } from "./api/tipos";
import { ProveedorAuth, rutaInicio, useAuth } from "./auth/AuthContext";
import { ProveedorDialogos } from "./components/Dialogos";
import { Logo } from "./components/ui";
import { ProveedorTiempoReal } from "./hooks/useTiempoReal";
import { Ingreso } from "./pages/Ingreso";
import { ProveedorTema } from "./tema/Tema";

// Cada rol baja solo el código de su pantalla: el cliente no descarga el panel de admin
const Cliente = lazy(() => import("./pages/Cliente").then((m) => ({ default: m.Cliente })));
const Recepcion = lazy(() => import("./pages/Recepcion").then((m) => ({ default: m.Recepcion })));
const Cocina = lazy(() => import("./pages/Cocina").then((m) => ({ default: m.Cocina })));
const Admin = lazy(() => import("./pages/admin/Admin").then((m) => ({ default: m.Admin })));

function PantallaCarga() {
  return (
    <div role="status" className="flex min-h-dvh flex-col items-center justify-center gap-3 text-stone-500 dark:text-stone-400">
      <Logo className="size-10 animate-pulse" />
      <span className="text-sm">Cargando…</span>
    </div>
  );
}

function Protegida({ rol, children }: { rol: Rol; children: ReactNode }) {
  const { usuario, cargando } = useAuth();
  if (cargando) return <PantallaCarga />;
  if (!usuario) return <Navigate to="/login" replace />;
  if (usuario.rol !== rol) return <Navigate to={rutaInicio(usuario)} replace />;
  return <Suspense fallback={<PantallaCarga />}>{children}</Suspense>;
}

function Rutas() {
  const { usuario } = useAuth();
  return (
    <ProveedorTiempoReal activo={!!usuario}>
      <Routes>
        <Route path="/login" element={<Ingreso modo="login" />} />
        <Route path="/registro" element={<Ingreso modo="registro" />} />
        <Route path="/cliente" element={<Protegida rol="CLIENTE"><Cliente /></Protegida>} />
        <Route path="/recepcion" element={<Protegida rol="RECEPCION"><Recepcion /></Protegida>} />
        <Route path="/cocina" element={<Protegida rol="COCINA"><Cocina /></Protegida>} />
        <Route path="/admin" element={<Protegida rol="ADMIN"><Admin /></Protegida>} />
        <Route path="*" element={<Navigate to={usuario ? rutaInicio(usuario) : "/login"} replace />} />
      </Routes>
    </ProveedorTiempoReal>
  );
}

export function App() {
  return (
    <ProveedorAuth>
      <ProveedorDialogos>
        <BrowserRouter>
          <ProveedorTema>
            <Rutas />
          </ProveedorTema>
        </BrowserRouter>
      </ProveedorDialogos>
    </ProveedorAuth>
  );
}
