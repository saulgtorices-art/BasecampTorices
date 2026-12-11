"use client";

import { useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { Loader2, Search } from "lucide-react";
import { esUrlGif } from "@/lib/htmlSeguro";

/**
 * Buscador de GIFs de GIPHY. Necesita NEXT_PUBLIC_GIPHY_API_KEY en Vercel
 * (clave gratuita de developers.giphy.com). Solo se aceptan GIFs servidos
 * desde los dominios de GIPHY (ver esUrlGif) y con clasificación "g" (aptos para todo público).
 */
const CLAVE = process.env.NEXT_PUBLIC_GIPHY_API_KEY;

export interface Gif {
  url: string;
  alt: string;
}

interface Resultado {
  id: string;
  title: string;
  images: {
    fixed_height: { url: string };
    fixed_width_small?: { url: string };
  };
}

export default function GifPicker({
  onElegir,
  onCerrar,
  className,
}: {
  onElegir: (gif: Gif) => void;
  onCerrar: () => void;
  className?: string;
}) {
  const caja = useRef<HTMLDivElement>(null);
  const [q, setQ] = useState("");
  const [gifs, setGifs] = useState<Resultado[]>([]);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const fuera = (e: MouseEvent) => {
      if (caja.current && !caja.current.contains(e.target as Node)) onCerrar();
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onCerrar();
    document.addEventListener("mousedown", fuera);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", fuera);
      document.removeEventListener("keydown", esc);
    };
  }, [onCerrar]);

  useEffect(() => {
    if (!CLAVE) return;
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      setCargando(true);
      setError("");
      const base = q.trim() ? "https://api.giphy.com/v1/gifs/search" : "https://api.giphy.com/v1/gifs/trending";
      const params = new URLSearchParams({ api_key: CLAVE, limit: "24", rating: "g", lang: "es", bundle: "messaging_non_clips" });
      if (q.trim()) params.set("q", q.trim());
      try {
        const r = await fetch(`${base}?${params}`, { signal: ctrl.signal });
        if (!r.ok) throw new Error(`GIPHY respondió ${r.status}`);
        const j = (await r.json()) as { data: Resultado[] };
        setGifs((j.data ?? []).filter((g) => esUrlGif(g.images?.fixed_height?.url ?? "")));
      } catch (e) {
        if ((e as Error).name !== "AbortError") setError((e as Error).message || "No se pudieron cargar los GIFs");
      } finally {
        setCargando(false);
      }
    }, q ? 350 : 0);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [q]);

  return (
    <div ref={caja} className={clsx("z-40 w-80 rounded-xl border border-slate-200 bg-white p-2 shadow-xl", className)}>
      {!CLAVE ? (
        <p className="p-2 text-xs text-slate-600">
          Los GIFs aún no están activados: falta la clave de GIPHY (<code>NEXT_PUBLIC_GIPHY_API_KEY</code>) en Vercel.
        </p>
      ) : (
        <>
          <div className="mb-2 flex items-center gap-1.5 rounded-lg border border-slate-200 px-2">
            <Search size={14} className="text-slate-400" />
            <input
              autoFocus
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Buscar GIFs en GIPHY"
              className="h-8 flex-1 bg-transparent text-sm outline-none"
            />
            {cargando && <Loader2 size={14} className="animate-spin text-slate-400" />}
          </div>
          {error && <p className="mb-1 text-xs text-red-600">{error}</p>}
          <div className="grid max-h-64 grid-cols-3 gap-1 overflow-y-auto">
            {gifs.map((g) => (
              <button
                key={g.id}
                type="button"
                title={g.title}
                onClick={() => onElegir({ url: g.images.fixed_height.url, alt: g.title || "GIF" })}
                className="overflow-hidden rounded-md bg-slate-100 hover:ring-2 hover:ring-marca-500"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={g.images.fixed_width_small?.url || g.images.fixed_height.url}
                  alt={g.title}
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  className="h-20 w-full object-cover"
                />
              </button>
            ))}
            {!cargando && !error && gifs.length === 0 && <p className="col-span-3 p-2 text-xs text-slate-400">Sin resultados</p>}
          </div>
          <p className="mt-1 text-right text-[10px] text-slate-400">Powered by GIPHY</p>
        </>
      )}
    </div>
  );
}
