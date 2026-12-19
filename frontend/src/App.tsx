import type { ReactNode } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import type { Rol } from "./api/tipos";
import { ProveedorAuth, rutaInicio, useAuth } from "./auth/AuthContext";
import { ProveedorTiempoReal } from "./hooks/useTiempoReal";
import { Cliente } from "./pages/Cliente";
import { Cocina } from "./pages/Cocina";
import { Ingreso } from "./pages/Ingreso";
import { Recepcion } from "./pages/Recepcion";
import { Admin } from "./pages/admin/Admin";

function Protegida({ rol, children }: { rol: Rol; children: ReactNode }) {
  const { usuario, cargando } = useAuth();
  if (cargando) return <p className="p-8 text-center text-stone-500">Cargando…</p>;
  if (!usuario) return <Navigate to="/login" replace />;
  if (usuario.rol !== rol) return <Navigate to={rutaInicio(usuario)} replace />;
  return <>{children}</>;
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
      <BrowserRouter>
        <Rutas />
      </BrowserRouter>
    </ProveedorAuth>
  );
}
