import { useState } from "react";
import { Layout } from "../../components/Layout";
import { Pestanas } from "../../components/ui";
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
      <Pestanas
        etiqueta="Secciones de administración"
        activa={vista}
        alCambiar={setVista}
        pestanas={(Object.keys(VISTAS) as Vista[]).map((v) => ({ valor: v, texto: VISTAS[v] }))}
      />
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
