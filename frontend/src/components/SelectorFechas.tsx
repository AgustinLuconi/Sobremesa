import { useState } from "react";
import { hoyIso, primerDiaDelMes } from "../utils/formato";
import { Boton, campo } from "./ui";

const RANGOS = [
  { nombre: "Hoy", desde: () => hoyIso(), hasta: () => hoyIso() },
  { nombre: "Últimos 7 días", desde: () => hoyIso(-6), hasta: () => hoyIso() },
  { nombre: "Este mes", desde: primerDiaDelMes, hasta: () => hoyIso() },
  { nombre: "Últimos 30 días", desde: () => hoyIso(-29), hasta: () => hoyIso() },
];

export function useFechas(inicial: "hoy" | "semana" | "mes" = "hoy") {
  const desdeInicial = { hoy: hoyIso(), semana: hoyIso(-6), mes: primerDiaDelMes() }[inicial];
  const [desde, setDesde] = useState(desdeInicial);
  const [hasta, setHasta] = useState(hoyIso());
  return { desde, hasta, setDesde, setHasta };
}

export function SelectorFechas({ desde, hasta, setDesde, setHasta }: ReturnType<typeof useFechas>) {
  return (
    <div className="flex flex-wrap items-end gap-2">
      {RANGOS.map((r) => (
        <Boton key={r.nombre} variante="secundario" onClick={() => { setDesde(r.desde()); setHasta(r.hasta()); }}>
          {r.nombre}
        </Boton>
      ))}
      <input type="date" className={`${campo} w-auto`} value={desde} onChange={(e) => setDesde(e.target.value)} />
      <span className="pb-2 text-stone-500">a</span>
      <input type="date" className={`${campo} w-auto`} value={hasta} onChange={(e) => setHasta(e.target.value)} />
    </div>
  );
}
