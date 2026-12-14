"use client";

import { useMemo, useState, type KeyboardEvent, type RefObject } from "react";
import clsx from "clsx";
import Avatar from "@/components/ui/Avatar";
import type { Miembro } from "@/types/db";

const sinAcentos = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** IDs de los miembros activos cuyo "@Nombre" aparece en el texto. */
export function idsMencionados(texto: string, miembros: Miembro[]) {
  return miembros.filter((m) => m.activo && texto.includes("@" + m.nombre)).map((m) => m.id);
}

/**
 * Autocompletado de @menciones para un <textarea> controlado.
 * Escribe "@" y parte del nombre; ↑/↓ para moverse, Enter o Tab para elegir, Esc para cerrar.
 */
export function useMencionesTextarea({
  ref,
  texto,
  setTexto,
  miembros,
}: {
  ref: RefObject<HTMLTextAreaElement | null>;
  texto: string;
  setTexto: (t: string) => void;
  miembros: Miembro[];
}) {
  const [busqueda, setBusqueda] = useState<{ q: string; ini: number; fin: number } | null>(null);
  const [indice, setIndice] = useState(0);

  const candidatos = useMemo(() => {
    if (!busqueda) return [];
    const q = sinAcentos(busqueda.q);
    return miembros.filter((m) => m.activo && sinAcentos(m.nombre).includes(q)).slice(0, 6);
  }, [busqueda, miembros]);

  /** Revisa si el cursor está justo después de "@algo". */
  function detectar(valor = ref.current?.value ?? texto) {
    const el = ref.current;
    if (!el || el.selectionStart !== el.selectionEnd) return setBusqueda(null);
    const fin = el.selectionStart;
    const m = /(?:^|\s)@([^\s@]{0,30})$/.exec(valor.slice(0, fin));
    if (!m) return setBusqueda(null);
    setBusqueda({ q: m[1]!, ini: fin - m[1]!.length - 1, fin });
    setIndice(0);
  }

  function elegir(m: Miembro) {
    if (!busqueda) return;
    const ins = `@${m.nombre} `;
    setTexto(texto.slice(0, busqueda.ini) + ins + texto.slice(busqueda.fin));
    setBusqueda(null);
    const pos = busqueda.ini + ins.length;
    requestAnimationFrame(() => {
      ref.current?.focus();
      ref.current?.setSelectionRange(pos, pos);
    });
  }

  /** Llamar al inicio del onKeyDown; devuelve true si la tecla ya se usó. */
  function teclas(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (!candidatos.length) return false;
    if (e.key === "ArrowDown") setIndice((i) => (i + 1) % candidatos.length);
    else if (e.key === "ArrowUp") setIndice((i) => (i - 1 + candidatos.length) % candidatos.length);
    else if ((e.key === "Enter" && !e.ctrlKey && !e.metaKey) || e.key === "Tab") elegir(candidatos[indice]!);
    else if (e.key === "Escape") setBusqueda(null);
    else return false;
    e.preventDefault();
    e.stopPropagation();
    return true;
  }

  const lista =
    candidatos.length > 0 ? (
      <ul className="absolute bottom-full left-0 z-30 mb-1 w-64 overflow-hidden rounded-lg border border-slate-200 bg-white py-1 shadow-lg">
        {candidatos.map((m, i) => (
          <li key={m.id}>
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                elegir(m);
              }}
              className={clsx(
                "flex w-full items-center gap-2 px-3 py-1.5 text-left text-sm",
                i === indice ? "bg-marca-50 text-marca-700" : "hover:bg-slate-50",
              )}
            >
              <Avatar nombre={m.nombre} foto={m.foto_url} tam={20} />
              {m.nombre}
            </button>
          </li>
        ))}
      </ul>
    ) : null;

  return { detectar, teclas, lista, cerrar: () => setBusqueda(null) };
}
