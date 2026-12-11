"use client";

import { useEffect, useState } from "react";
import { enTemporadaNavidad } from "@/lib/temporada";

/**
 * Logo del menú. En temporada navideña va dentro de una esfera de nieve con gorrito de Santa:
 * los copos caen solo con transform (barato) y al darle clic la esfera se agita.
 * Fuera de temporada (o antes de montar) se ve el logo normal.
 */

// Posición horizontal (%), tamaño (px), duración (s), retraso (s) y deriva (px) de cada copo.
const COPOS: [number, number, number, number, number][] = [
  [12, 2, 4.2, 0, 3],
  [26, 3, 5.1, 1.4, -2],
  [40, 2, 3.8, 2.6, 2],
  [55, 2.5, 4.6, 0.7, -3],
  [68, 2, 5.4, 3.1, 2],
  [80, 3, 4.1, 1.9, -2],
  [33, 2, 6.0, 4.0, 4],
  [62, 2, 3.6, 2.2, -1],
  [20, 2.5, 5.7, 3.5, 1],
  [86, 2, 4.9, 0.3, -3],
];

export default function LogoNavidad() {
  const [navidad, setNavidad] = useState(false);
  const [agitar, setAgitar] = useState(0);

  useEffect(() => setNavidad(enTemporadaNavidad()), []);

  if (!navidad) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src="/logo-simbolo.png" alt="Grupo Torices" width={36} height={19} className="h-auto w-9 shrink-0" />;
  }

  return (
    <button
      type="button"
      title="¡Felices fiestas! (clic para agitar)"
      onClick={() => setAgitar((n) => n + 1)}
      className="relative h-11 w-10 shrink-0 cursor-pointer"
    >
      <span
        key={agitar}
        className={`absolute inset-x-0 top-0 block h-10 origin-bottom ${agitar ? "esfera-nieve-agitar" : ""}`}
      >
        {/* Cristal */}
        <span className="absolute inset-0 overflow-hidden rounded-full border border-sky-300 bg-gradient-to-b from-sky-200 via-sky-100 to-sky-50 shadow-inner">
          {/* Nieve acumulada abajo */}
          <span className="absolute inset-x-0 bottom-0 h-2 rounded-b-full bg-white" />
          {/* Logo */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/logo-simbolo.png"
            alt="Grupo Torices"
            width={28}
            height={15}
            className="absolute top-[16px] left-1/2 h-auto w-[28px] -translate-x-1/2"
          />
          {/* Copos */}
          {COPOS.map(([x, tam, dur, retraso, deriva], i) => (
            <span
              key={i}
              className="esfera-nieve-copo absolute top-0 rounded-full bg-white shadow-[0_0_2px_rgba(71,85,105,0.9)]"
              style={
                {
                  left: `${x}%`,
                  width: tam,
                  height: tam,
                  "--dur": `${agitar ? dur * 0.55 : dur}s`,
                  "--retraso": `${retraso}s`,
                  "--deriva": `${deriva}px`,
                } as React.CSSProperties
              }
            />
          ))}
          {/* Brillo del cristal */}
          <span className="absolute top-1 left-1.5 h-3 w-1.5 -rotate-[25deg] rounded-full bg-white/70" />
        </span>
        {/* Gorrito de Santa sobre el logo */}
        <svg viewBox="0 0 24 20" className="absolute top-[1px] left-[15px] h-[17px] w-[20px] rotate-[14deg] drop-shadow-sm" aria-hidden="true">
          <path d="M3 15 C6 6, 13 1, 20 4 C17 6, 15 9, 16 15 Z" fill="#dc2626" />
          <rect x="1.5" y="13.5" width="16" height="4.5" rx="2.2" fill="#fff" stroke="#e2e8f0" strokeWidth="0.6" />
          <circle cx="20.5" cy="4.5" r="2.6" fill="#fff" stroke="#e2e8f0" strokeWidth="0.6" />
        </svg>
      </span>
      {/* Base de la esfera */}
      <span className="absolute bottom-0 left-1/2 block h-[6px] w-8 -translate-x-1/2 rounded-b-md rounded-t-sm bg-gradient-to-b from-amber-700 to-amber-900" />
    </button>
  );
}
