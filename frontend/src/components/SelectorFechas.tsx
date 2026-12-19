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
    <div className="flex flex-wrap items-center gap-2">
      <div role="group" aria-label="Rangos rápidos" className="flex flex-wrap gap-1.5">
        {RANGOS.map((r) => {
          const elegido = r.desde() === desde && r.hasta() === hasta;
          return (
            <Boton
              key={r.nombre}
              tamano="sm"
              variante={elegido ? "primario" : "secundario"}
              aria-pressed={elegido}
              onClick={() => { setDesde(r.desde()); setHasta(r.hasta()); }}
            >
              {r.nombre}
            </Boton>
          );
        })}
      </div>
      <div className="flex items-center gap-2">
        <input type="date" aria-label="Desde" className={`${campo} w-auto`} value={desde} max={hasta} onChange={(e) => setDesde(e.target.value)} />
        <span className="text-stone-500 dark:text-stone-400">a</span>
        <input type="date" aria-label="Hasta" className={`${campo} w-auto`} value={hasta} min={desde} onChange={(e) => setHasta(e.target.value)} />
      </div>
    </div>
  );
}
