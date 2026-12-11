"use client";

import { useEffect, useState } from "react";

/**
 * Guirnalda navideña "dev + marketing" que cuelga bajo el encabezado.
 * Ligera a propósito: un SVG para el cable y ~30 elementos con una animación de opacidad
 * (la hace la GPU, no repinta la página). Sin imágenes ni librerías.
 * - Solo se muestra del 1 de diciembre al 6 de enero (hora de CDMX).
 * - Respeta "reducir movimiento" del sistema (sin parpadeo).
 * - No bloquea clics (pointer-events: none), salvo el botón para ocultarla.
 */

const PUNTOS = 26;
const COLORES = ["#ef4444", "#f59e0b", "#22c55e", "#3b82f6", "#a855f7", "#10b981"];
// Adornos con temática de programación y marketing, intercalados entre los focos.
const ADORNOS = ["</>", "{ }", "SEO", "#", "@", "▲%", "$_", "CTR", "API", "ROI", "&&", "UX"];
const CLAVE = "guirnalda-oculta";
// Temporada = año del diciembre en curso (lo de enero cuenta para la del año anterior).
const temporada = (d = new Date()) => String(d.getMonth() === 0 ? d.getFullYear() - 1 : d.getFullYear());

function enTemporada(d = new Date()) {
  const [mes, dia] = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mexico_City", month: "numeric", day: "numeric" })
    .format(d)
    .split("-")
    .map(Number);
  return mes === 12 || (mes === 1 && (dia ?? 0) <= 6);
}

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
    setVisible(enTemporada() && !oculta);
  }, []);

  if (!visible) return null;

  function ocultar() {
    try {
      localStorage.setItem(CLAVE, temporada());
    } catch {}
    setVisible(false);
  }

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-full z-10 h-8 select-none">
      <svg viewBox="0 0 1000 16" preserveAspectRatio="none" className="absolute inset-x-0 top-0 h-4 w-full">
        <path d={CABLE} fill="none" stroke="#94a3b8" strokeWidth="1" vectorEffect="non-scaling-stroke" />
      </svg>
      {Array.from({ length: PUNTOS }, (_, i) => {
        const izq = `${((i + 0.5) / PUNTOS) * 100}%`;
        const color = COLORES[i % COLORES.length]!;
        const retraso = `${((i * 7) % 11) * 0.23}s`;
        // Cada 4 posiciones va un adorno de texto en lugar de foco (en pantallas chicas solo focos).
        if (i % 4 === 2) {
          return (
            <span
              key={i}
              className="guirnalda-foco absolute top-[9px] hidden -translate-x-1/2 rounded-[4px] px-1 font-mono text-[9px] leading-[13px] font-bold text-white shadow-sm sm:block"
              style={{ left: izq, background: color, animationDelay: retraso }}
            >
              {ADORNOS[Math.floor(i / 4) % ADORNOS.length]}
            </span>
          );
        }
        return (
          <span key={i} className="absolute top-[8px] -translate-x-1/2" style={{ left: izq }}>
            <span className="mx-auto block h-[3px] w-[6px] rounded-t-[1px] bg-slate-500" />
            <span
              className="guirnalda-foco block h-[12px] w-[9px] rounded-b-full rounded-t-[4px]"
              style={{ background: color, boxShadow: `0 0 8px 2px ${color}88`, animationDelay: retraso }}
            />
          </span>
        );
      })}
      <button
        type="button"
        onClick={ocultar}
        title="Ocultar las luces hasta el próximo año"
        className="pointer-events-auto absolute top-0.5 right-1 rounded px-1 text-[10px] leading-4 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
      >
        ✕
      </button>
    </div>
  );
}
