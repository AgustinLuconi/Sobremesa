import { useState } from "react";
import { Layout } from "../../components/Layout";
import { Boton } from "../../components/ui";
import { useTiempoReal } from "../../hooks/useTiempoReal";
import { CajaAdmin } from "./CajaAdmin";
import { ComprasAdmin } from "./ComprasAdmin";
import { GastosAdmin } from "./GastosAdmin";
import { InsumosAdmin } from "./InsumosAdmin";
import { MenuAdmin } from "./MenuAdmin";
import { MesasAdmin } from "./MesasAdmin";
import { ProveedoresAdmin } from "./ProveedoresAdmin";
import { ReportesAdmin } from "./ReportesAdmin";
import { ResumenAdmin } from "./ResumenAdmin";
import { UsuariosAdmin } from "./UsuariosAdmin";

const VISTAS = {
  resumen: "Resumen",
  reportes: "Reportes",
  caja: "Caja",
  mesas: "Mesas",
  insumos: "Stock",
  compras: "Compras",
  proveedores: "Proveedores",
  gastos: "Gastos",
  menu: "Menú y recetas",
  usuarios: "Usuarios",
} as const;

type Vista = keyof typeof VISTAS;

export function Admin() {
  const [vista, setVista] = useState<Vista>("resumen");
  // El indicador "En vivo" refleja el WebSocket compartido de toda la app
  const conectado = useTiempoReal(() => {});

  return (
    <Layout titulo="Administración" conectado={conectado}>
      <nav className="mb-4 flex flex-wrap gap-2">
        {(Object.keys(VISTAS) as Vista[]).map((v) => (
          <Boton key={v} variante={vista === v ? "primario" : "secundario"} onClick={() => setVista(v)}>
            {VISTAS[v]}
          </Boton>
        ))}
      </nav>
      {vista === "resumen" && <ResumenAdmin irA={setVista} />}
      {vista === "reportes" && <ReportesAdmin />}
      {vista === "caja" && <CajaAdmin />}
      {vista === "mesas" && <MesasAdmin />}
      {vista === "insumos" && <InsumosAdmin />}
      {vista === "compras" && <ComprasAdmin />}
      {vista === "proveedores" && <ProveedoresAdmin />}
      {vista === "gastos" && <GastosAdmin />}
      {vista === "menu" && <MenuAdmin />}
      {vista === "usuarios" && <UsuariosAdmin />}
    </Layout>
  );
}
