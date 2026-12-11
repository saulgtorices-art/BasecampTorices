"use client";

import { useEffect, useState } from "react";
import { enTemporadaNavidad } from "@/lib/temporada";

/**
 * Guirnalda navideña "dev + marketing" al pie del encabezado.
 * - Ocupa su propio espacio (no tapa filtros ni contenido).
 * - Ligera: sin imágenes ni librerías, sin sombras animadas; solo algunos focos
 *   parpadean y lo hacen a saltos (2 cambios por ciclo), cada uno en su propia capa.
 * - Solo del 1 de diciembre al 6 de enero (hora de CDMX) y respeta "reducir movimiento".
 */

const PUNTOS = 26;
const COLORES = ["#ef4444", "#f59e0b", "#22c55e", "#3b82f6", "#a855f7", "#10b981"];
// Adornos con temática de programación y marketing, intercalados entre los focos.
const ADORNOS = ["</>", "{ }", "SEO", "#", "@", "▲%", "$_", "CTR", "API", "ROI", "&&", "UX"];
const CLAVE = "guirnalda-oculta";
// Temporada = año del diciembre en curso (lo de enero cuenta para la del año anterior).
const temporada = (d = new Date()) => String(d.getMonth() === 0 ? d.getFullYear() - 1 : d.getFullYear());

// Cable con "columpios": un arco por cada foco.
const CABLE = (() => {
  const ancho = 1000 / PUNTOS;
  let d = "M0 2";
  for (let i = 0; i < PUNTOS; i++) {
    const x0 = i * ancho;
    d += ` Q${(x0 + ancho / 2).toFixed(1)} 14 ${(x0 + ancho).toFixed(1)} 2`;
  }
  return d;
})();

export default function Guirnalda() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    let oculta = false;
    try {
      oculta = localStorage.getItem(CLAVE) === temporada();
    } catch {}
    setVisible(enTemporadaNavidad() && !oculta);
  }, []);

  if (!visible) return null;

  function ocultar() {
    try {
      localStorage.setItem(CLAVE, temporada());
    } catch {}
    setVisible(false);
  }

  return (
    <div aria-hidden="true" className="relative -mx-4 -mb-3 mt-1 h-7 select-none [contain:strict] md:-mx-6">
      <svg viewBox="0 0 1000 16" preserveAspectRatio="none" className="absolute inset-x-0 top-0 h-4 w-full">
        <path d={CABLE} fill="none" stroke="#94a3b8" strokeWidth="1" vectorEffect="non-scaling-stroke" />
      </svg>
      {Array.from({ length: PUNTOS }, (_, i) => {
        const izq = `${((i + 0.5) / PUNTOS) * 100}%`;
        const color = COLORES[i % COLORES.length]!;
        const retraso = `${((i * 7) % 11) * 0.37}s`;
        // Solo 1 de cada 3 parpadea; los demás quedan encendidos fijos.
        const parpadea = i % 3 === 0 ? "guirnalda-foco" : "";
        // Cada 4 posiciones va un adorno de texto en lugar de foco (en pantallas chicas solo focos).
        if (i % 4 === 2) {
          return (
            <span
              key={i}
              className="absolute top-[9px] hidden -translate-x-1/2 rounded-[4px] px-1 font-mono text-[9px] leading-[13px] font-bold text-white sm:block"
              style={{ left: izq, background: color }}
            >
              {ADORNOS[Math.floor(i / 4) % ADORNOS.length]}
            </span>
          );
        }
        return (
          <span key={i} className="absolute top-[8px] -translate-x-1/2" style={{ left: izq }}>
            <span className="mx-auto block h-[3px] w-[6px] rounded-t-[1px] bg-slate-500" />
            <span
              className={`${parpadea} block h-[12px] w-[9px] rounded-b-full rounded-t-[4px]`}
              style={{ background: `radial-gradient(circle at 35% 30%, #fff9 0 18%, ${color} 45%)`, animationDelay: retraso }}
            />
          </span>
        );
      })}
      <button
        type="button"
        onClick={ocultar}
        title="Ocultar las luces hasta el próximo año"
        className="absolute top-0.5 right-1 rounded px-1 text-[10px] leading-4 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
      >
        ✕
      </button>
    </div>
  );
}
