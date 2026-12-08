"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Calendar,
  CheckCircle2,
  Clapperboard,
  Clock,
  Download,
  ExternalLink,
  FileText,
  FileVideo,
  ListChecks,
  Pencil,
  PlaySquare,
  Plus,
  Video,
  X,
} from "lucide-react";
import clsx from "clsx";
import { supabaseNavegador } from "@/lib/supabase/client";

// Planificador de YouTube del equipo de multimedia (diciembre 2026).
// Tabla: public.videos_youtube (ver supabase/migrations/20261208000001_videos_youtube.sql).

const ANIO = 2026;
const MES = 12; // diciembre (1-12)

type Estatus = "Publicado" | "Listo para publicar" | "Programado" | "En producción";
type Origen = "Recuperación Nov" | "Cuota Dic";

interface VideoYT {
  id: number;
  anio: number;
  mes: number;
  dia: number;
  canal: string;
  titulo: string;
  estatus: Estatus;
  origen: Origen | string;
  guion_url: string | null;
  archivo_url: string | null;
  video_url: string | null;
}

// Las 10 cuentas y sus colores identificadores
const CANALES: Record<string, { total: number; color: string; dot: string }> = {
  "Inoxidables Victoria": { total: 8, color: "bg-cyan-100 text-cyan-800 border-cyan-200", dot: "bg-cyan-600" },
  "Aceros Crea": { total: 6, color: "bg-blue-100 text-blue-800 border-blue-200", dot: "bg-blue-600" },
  "Aceros Torices": { total: 6, color: "bg-red-100 text-red-800 border-red-200", dot: "bg-red-600" },
  "Aceros Electroforjados": { total: 6, color: "bg-indigo-100 text-indigo-800 border-indigo-200", dot: "bg-indigo-600" },
  "Max Acero": { total: 5, color: "bg-amber-100 text-amber-800 border-amber-200", dot: "bg-amber-600" },
  "Panel y Acanalados": { total: 5, color: "bg-emerald-100 text-emerald-800 border-emerald-200", dot: "bg-emerald-600" },
  "Torices Guard": { total: 2, color: "bg-slate-200 text-slate-800 border-slate-300", dot: "bg-slate-700" },
  "Torices Shoes": { total: 2, color: "bg-orange-100 text-orange-800 border-orange-200", dot: "bg-orange-600" },
  Voltiak: { total: 2, color: "bg-yellow-100 text-yellow-800 border-yellow-200", dot: "bg-yellow-500" },
  Aceropedia: { total: 1, color: "bg-purple-100 text-purple-800 border-purple-200", dot: "bg-purple-600" },
};
const NOMBRES_CANALES = Object.keys(CANALES);

const ORDEN_ESTATUS: Estatus[] = ["En producción", "Listo para publicar", "Programado", "Publicado"];
const FESTIVOS: Record<number, string> = { 24: "Nochebuena", 25: "Navidad", 31: "Fin de Año" };
const DIAS_SEMANA = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];

function estiloEstatus(estatus: string) {
  switch (estatus) {
    case "Publicado":
      return { badge: "bg-emerald-100 text-emerald-800 border-emerald-200", dot: "bg-emerald-500" };
    case "Listo para publicar":
      return { badge: "bg-amber-100 text-amber-800 border-amber-200", dot: "bg-amber-500" };
    case "En producción":
      return { badge: "bg-rose-100 text-rose-800 border-rose-200", dot: "bg-rose-500" };
    default:
      return { badge: "bg-blue-100 text-blue-800 border-blue-200", dot: "bg-blue-500" };
  }
}

/** Solo enlaces https (los escribe cualquiera del equipo). */
function urlSegura(u: string | null | undefined) {
  return u && /^https:\/\//i.test(u) ? u : null;
}

/** Día de hoy en CDMX si estamos en el mes del planificador. */
function diaHoy(): number | null {
  const [a, m, d] = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mexico_City" })
    .format(new Date())
    .split("-")
    .map(Number);
  return a === ANIO && m === MES ? d : null;
}

interface Formulario {
  id: number | null;
  canal: string;
  titulo: string;
  dia: number;
  origen: string;
  estatus: Estatus;
  guion_url: string;
  archivo_url: string;
  video_url: string;
}

export default function YoutubePage() {
  const supabase = supabaseNavegador();
  const [videos, setVideos] = useState<VideoYT[]>([]);
  const [cargando, setCargando] = useState(true);
  const [canalSel, setCanalSel] = useState<string>("ALL");
  const [filtroEstatus, setFiltroEstatus] = useState<string>("ALL");
  const [vista, setVista] = useState<"calendar" | "list">("calendar");
  const [form, setForm] = useState<Formulario | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const hoy = useMemo(diaHoy, []);

  const avisar = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2500);
  }, []);

  const cargar = useCallback(async () => {
    const { data, error } = await supabase
      .from("videos_youtube")
      .select("*")
      .eq("anio", ANIO)
      .eq("mes", MES)
      .order("dia")
      .order("id");
    if (error) avisar(error.message);
    setVideos((data as VideoYT[]) ?? []);
    setCargando(false);
  }, [supabase, avisar]);

  useEffect(() => {
    cargar();
    const canal = supabase
      .channel("videos-youtube")
      .on("postgres_changes", { event: "*", schema: "public", table: "videos_youtube" }, (p) => {
        if (p.eventType === "DELETE") {
          const id = (p.old as { id: number }).id;
          setVideos((vs) => vs.filter((v) => v.id !== id));
          return;
        }
        const nuevo = p.new as VideoYT;
        if (nuevo.anio !== ANIO || nuevo.mes !== MES) return;
        setVideos((vs) => {
          const i = vs.findIndex((v) => v.id === nuevo.id);
          if (i === -1) return [...vs, nuevo];
          const copia = vs.slice();
          copia[i] = nuevo;
          return copia;
        });
      })
      .subscribe();
    return () => {
      supabase.removeChannel(canal);
    };
  }, [supabase, cargar]);

  const filtrados = useMemo(
    () =>
      videos.filter(
        (v) =>
          (canalSel === "ALL" || v.canal === canalSel) && (filtroEstatus === "ALL" || v.estatus === filtroEstatus),
      ),
    [videos, canalSel, filtroEstatus],
  );

  // ---------- KPIs ----------
  const total = videos.length;
  const publicados = videos.filter((v) => v.estatus === "Publicado").length;
  const listos = videos.filter((v) => v.estatus === "Listo para publicar").length;
  const produccion = videos.filter((v) => v.estatus === "En producción").length;
  const pct = total > 0 ? Math.round((publicados / total) * 100) : 0;
  const kpis = [
    { label: "Meta Total Diciembre", value: String(total), sub: "Noviembre + Diciembre", Icono: Video, color: "text-slate-700 bg-slate-100" },
    { label: "Ya Publicados", value: `${publicados} / ${total}`, sub: `${pct}% completado`, Icono: CheckCircle2, color: "text-emerald-600 bg-emerald-100" },
    { label: "Por Publicar (Restantes)", value: String(total - publicados), sub: `${listos} listo(s) para subir ya`, Icono: Clock, color: "text-blue-600 bg-blue-100" },
    { label: "Por Producir / Grabar", value: String(produccion), sub: produccion > 0 ? "Requiere producción" : "Todo producido", Icono: Clapperboard, color: "text-rose-600 bg-rose-100" },
  ];

  // ---------- Acciones ----------
  const elegirCanal = (c: string) => setCanalSel((actual) => (actual === c ? "ALL" : c));

  async function cambiarEstatusRapido(v: VideoYT) {
    const siguiente = ORDEN_ESTATUS[(ORDEN_ESTATUS.indexOf(v.estatus) + 1) % ORDEN_ESTATUS.length];
    setVideos((vs) => vs.map((x) => (x.id === v.id ? { ...x, estatus: siguiente } : x)));
    const { error } = await supabase.from("videos_youtube").update({ estatus: siguiente }).eq("id", v.id);
    if (error) {
      avisar(error.message);
      cargar();
    } else avisar(`Estatus actualizado a: ${siguiente}`);
  }

  function abrirNuevo() {
    setForm({
      id: null,
      canal: canalSel !== "ALL" ? canalSel : "Aceros Crea",
      titulo: "",
      dia: hoy ?? 10,
      origen: "Cuota Dic",
      estatus: "Programado",
      guion_url: "",
      archivo_url: "",
      video_url: "",
    });
  }

  function abrirEditar(v: VideoYT) {
    setForm({
      id: v.id,
      canal: v.canal,
      titulo: v.titulo,
      dia: v.dia,
      origen: v.origen,
      estatus: v.estatus,
      guion_url: v.guion_url ?? "",
      archivo_url: v.archivo_url ?? "",
      video_url: v.video_url ?? "",
    });
  }

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    if (!form) return;
    const fila = {
      anio: ANIO,
      mes: MES,
      canal: form.canal,
      titulo: form.titulo.trim(),
      dia: Math.min(31, Math.max(1, Math.round(form.dia))),
      origen: form.origen,
      estatus: form.estatus,
      guion_url: form.guion_url.trim() || null,
      archivo_url: form.archivo_url.trim() || null,
      video_url: form.video_url.trim() || null,
    };
    if (form.id) {
      const { data, error } = await supabase.from("videos_youtube").update(fila).eq("id", form.id).select().single();
      if (error) return avisar(error.message);
      setVideos((vs) => vs.map((x) => (x.id === form.id ? (data as VideoYT) : x)));
      avisar("Publicación actualizada");
    } else {
      const { data, error } = await supabase.from("videos_youtube").insert(fila).select().single();
      if (error) return avisar(error.message);
      setVideos((vs) => (vs.some((x) => x.id === (data as VideoYT).id) ? vs : [...vs, data as VideoYT]));
      avisar("Video agregado al calendario");
    }
    setForm(null);
  }

  async function eliminar() {
    if (!form?.id) return;
    const id = form.id;
    const { error } = await supabase.from("videos_youtube").delete().eq("id", id);
    if (error) return avisar(error.message);
    setVideos((vs) => vs.filter((x) => x.id !== id));
    setForm(null);
    avisar("Video eliminado");
  }

  function exportarCSV() {
    const q = (x: unknown) => `"${String(x ?? "").replace(/"/g, '""')}"`;
    const encabezados = ["Fecha", "Canal", "Titulo", "Origen", "Estatus", "Enlace_Guion", "Enlace_Archivo", "Enlace_Video"];
    const filas = [...videos]
      .sort((a, b) => a.dia - b.dia)
      .map((v) => [`${v.dia}/${MES}/${ANIO}`, q(v.canal), q(v.titulo), q(v.origen), q(v.estatus), q(v.guion_url), q(v.archivo_url), q(v.video_url)]);
    const csv = "﻿" + [encabezados.join(","), ...filas.map((f) => f.join(","))].join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "Calendario_YouTube_Diciembre_2026.csv";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    avisar("Calendario exportado a CSV");
  }

  // ---------- Calendario ----------
  const primerDia = new Date(ANIO, MES - 1, 1).getDay(); // 0 = Dom
  const huecosInicio = (primerDia + 6) % 7; // semana empieza en lunes
  const diasMes = new Date(ANIO, MES, 0).getDate();
  const huecosFin = (7 - ((huecosInicio + diasMes) % 7)) % 7;

  const enlacesMini = (v: VideoYT) => {
    const g = urlSegura(v.guion_url);
    const arc = urlSegura(v.archivo_url);
    const vid = urlSegura(v.video_url);
    if (!g && !arc && !vid) return null;
    return (
      <span className="flex shrink-0 items-center gap-1">
        {g && (
          <a href={g} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} title="Abrir Guión" className="hover:opacity-75">
            <FileText className="h-3 w-3" />
          </a>
        )}
        {arc && (
          <a href={arc} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} title="Abrir Archivo de Video" className="hover:opacity-75">
            <FileVideo className="h-3 w-3" />
          </a>
        )}
        {vid && (
          <a href={vid} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} title="Abrir Video Final" className="hover:opacity-75">
            <PlaySquare className="h-3 w-3" />
          </a>
        )}
      </span>
    );
  };

  return (
    <div className="min-h-full bg-slate-50 text-slate-800">
      {/* Barra superior */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-red-600 p-2 text-white shadow-sm">
              <PlaySquare className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-lg leading-tight font-bold text-slate-900 sm:text-xl">Planificador YouTube</h1>
              <p className="text-xs font-medium text-slate-500">Diciembre 2026 • Recuperación Nov + Cuota Dic</p>
            </div>
          </div>
          <div className="flex items-center gap-2 sm:gap-3">
            <button onClick={exportarCSV} className="inline-flex items-center gap-2 rounded-xl bg-slate-100 px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-200 sm:text-sm">
              <Download className="h-4 w-4" />
              <span className="hidden sm:inline">Exportar CSV</span>
            </button>
            <button onClick={abrirNuevo} className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-3.5 py-2 text-xs font-medium text-white shadow-sm transition hover:bg-red-700 sm:text-sm">
              <Plus className="h-4 w-4" />
              <span>Agregar Video</span>
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto w-full max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
        {/* KPIs */}
        <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {kpis.map((k) => (
            <div key={k.label} className="flex items-start justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div>
                <p className="text-xs font-medium text-slate-500">{k.label}</p>
                <p className="mt-1 text-2xl font-bold text-slate-900">{cargando ? "…" : k.value}</p>
                <p className="mt-1 text-xs text-slate-500">{k.sub}</p>
              </div>
              <div className={clsx("rounded-xl p-2.5", k.color)}>
                <k.Icono className="h-5 w-5" />
              </div>
            </div>
          ))}
        </section>

        {/* Avance por canal */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-base font-bold text-slate-900">Avance por Canal (10 Cuentas)</h2>
              <p className="text-xs text-slate-500">Haz clic en un canal para filtrar el calendario y la lista</p>
            </div>
            {canalSel !== "ALL" && (
              <button onClick={() => setCanalSel("ALL")} className="self-start rounded-lg bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-600 transition hover:text-red-700 sm:self-auto">
                Mostrar todos los canales
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {NOMBRES_CANALES.map((nombre) => {
              const meta = CANALES[nombre];
              const delCanal = videos.filter((v) => v.canal === nombre);
              const t = delCanal.length;
              const pub = delCanal.filter((v) => v.estatus === "Publicado").length;
              const faltan = t - pub;
              const p = t > 0 ? Math.round((pub / t) * 100) : 0;
              const sel = canalSel === nombre;
              return (
                <div
                  key={nombre}
                  onClick={() => elegirCanal(nombre)}
                  className={clsx(
                    "cursor-pointer rounded-xl border p-3.5 transition-all",
                    sel ? "border-red-500 bg-red-50/40 ring-2 ring-red-500/20" : "border-slate-200 bg-slate-50/50 hover:border-slate-300",
                  )}
                >
                  <div className="mb-2 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className={clsx("h-2.5 w-2.5 rounded-full", meta.dot)} />
                      <span className="text-sm font-semibold text-slate-800">{nombre}</span>
                    </div>
                    <span className={clsx("rounded-md px-2 py-0.5 text-xs font-bold", faltan === 0 ? "bg-emerald-100 text-emerald-700" : "bg-slate-200 text-slate-700")}>
                      {faltan === 0 ? "Completado" : `Faltan ${faltan}`}
                    </span>
                  </div>
                  <div className="mb-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                    <div className="h-2 rounded-full bg-emerald-500 transition-all duration-300" style={{ width: `${p}%` }} />
                  </div>
                  <div className="flex justify-between text-[11px] font-medium text-slate-500">
                    <span>
                      {pub} publicados de {t}
                    </span>
                    <span>{p}%</span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Controles */}
        <section className="flex flex-col items-stretch justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:flex-row sm:items-center">
          <div className="flex items-center gap-2">
            {(
              [
                ["calendar", "Calendario Diciembre", Calendar],
                ["list", "Lista Operativa", ListChecks],
              ] as const
            ).map(([v, texto, Icono]) => (
              <button
                key={v}
                onClick={() => setVista(v)}
                className={clsx(
                  "inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition sm:flex-none",
                  vista === v ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100",
                )}
              >
                <Icono className="h-4 w-4" />
                {texto}
              </button>
            ))}
          </div>
          <select
            value={filtroEstatus}
            onChange={(e) => setFiltroEstatus(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 focus:ring-2 focus:ring-red-500 focus:outline-none sm:text-sm"
          >
            <option value="ALL">Todos los estatus</option>
            <option value="Publicado">🟢 Publicado</option>
            <option value="Listo para publicar">🟡 Listo / Pendiente publicar</option>
            <option value="Programado">🔵 Programado en calendario</option>
            <option value="En producción">🔴 Por hacer / En producción</option>
          </select>
        </section>

        {/* Calendario */}
        {vista === "calendar" && (
          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/50 p-4">
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-slate-900">Diciembre 2026</h3>
                {hoy && (
                  <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                    Hoy: {DIAS_SEMANA[new Date(ANIO, MES - 1, hoy).getDay()]} {hoy} Dic
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
                <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Publicado</span>
                <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-amber-500" /> Listo p/ publicar</span>
                <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-blue-500" /> Programado</span>
                <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-rose-500" /> Por hacer</span>
              </div>
            </div>
            <div className="overflow-x-auto">
              <div className="min-w-[800px]">
                <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-100 py-2.5 text-center text-xs font-bold tracking-wider text-slate-600 uppercase">
                  <div>Lun</div>
                  <div>Mar</div>
                  <div>Mié</div>
                  <div>Jue</div>
                  <div>Vie</div>
                  <div className="text-slate-400">Sáb</div>
                  <div className="text-slate-400">Dom</div>
                </div>
                <div className="grid grid-cols-7 divide-x divide-y divide-slate-200 bg-white">
                  {Array.from({ length: huecosInicio }, (_, i) => (
                    <div key={`ini-${i}`} className="min-h-[120px] bg-slate-50/70 p-2" />
                  ))}
                  {Array.from({ length: diasMes }, (_, i) => i + 1).map((dia) => {
                    const dow = new Date(ANIO, MES - 1, dia).getDay();
                    const finde = dow === 0 || dow === 6;
                    const esHoy = dia === hoy;
                    const delDia = filtrados.filter((v) => v.dia === dia);
                    return (
                      <div
                        key={dia}
                        className={clsx(
                          "flex min-h-[130px] flex-col justify-between p-2 transition",
                          esHoy ? "bg-amber-50/40 ring-2 ring-amber-400 ring-inset" : finde ? "bg-slate-50/60" : "bg-white",
                        )}
                      >
                        <div>
                          <div className="mb-1.5 flex items-center justify-between">
                            <span
                              className={clsx(
                                "text-xs font-bold",
                                esHoy ? "rounded-full bg-amber-500 px-2 py-0.5 text-white" : finde ? "text-slate-400" : "text-slate-700",
                              )}
                            >
                              {dia} {esHoy ? "• HOY" : ""}
                            </span>
                            {FESTIVOS[dia] && <span className="text-[10px] font-medium text-slate-400">{FESTIVOS[dia]}</span>}
                          </div>
                          <div className="space-y-1.5">
                            {delDia.map((v) => {
                              const st = estiloEstatus(v.estatus);
                              const dot = CANALES[v.canal]?.dot ?? "bg-slate-500";
                              return (
                                <div
                                  key={v.id}
                                  onClick={() => abrirEditar(v)}
                                  className={clsx("group cursor-pointer rounded-lg border p-1.5 text-left transition hover:shadow-sm", st.badge)}
                                >
                                  <div className="flex items-center justify-between gap-1">
                                    <span className="flex items-center gap-1 truncate text-[10px] font-bold">
                                      <span className={clsx("h-1.5 w-1.5 shrink-0 rounded-full", dot)} />
                                      {v.canal}
                                    </span>
                                    {enlacesMini(v)}
                                  </div>
                                  <p className="mt-0.5 line-clamp-2 text-[11px] leading-tight font-medium">{v.titulo}</p>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                  {Array.from({ length: huecosFin }, (_, i) => (
                    <div key={`fin-${i}`} className="min-h-[120px] bg-slate-50/70 p-2" />
                  ))}
                </div>
              </div>
            </div>
          </section>
        )}

        {/* Lista */}
        {vista === "list" && (
          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-bold tracking-wider text-slate-500 uppercase">
                    <th className="px-4 py-3.5">Fecha</th>
                    <th className="px-4 py-3.5">Canal</th>
                    <th className="px-4 py-3.5">Video / Entregable</th>
                    <th className="px-4 py-3.5">Origen</th>
                    <th className="px-4 py-3.5">Estatus</th>
                    <th className="px-4 py-3.5 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filtrados.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-sm text-slate-400">
                        {cargando ? "Cargando…" : "No hay videos con los filtros seleccionados."}
                      </td>
                    </tr>
                  )}
                  {[...filtrados]
                    .sort((a, b) => a.dia - b.dia)
                    .map((v) => {
                      const st = estiloEstatus(v.estatus);
                      const color = CANALES[v.canal]?.color ?? "bg-slate-100 text-slate-800";
                      const g = urlSegura(v.guion_url);
                      const arc = urlSegura(v.archivo_url);
                      const vid = urlSegura(v.video_url);
                      return (
                        <tr key={v.id} className="transition hover:bg-slate-50/80">
                          <td className="px-4 py-3 text-xs font-semibold whitespace-nowrap text-slate-700">
                            {DIAS_SEMANA[new Date(ANIO, MES - 1, v.dia).getDay()]} {v.dia} Dic
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <span className={clsx("inline-flex items-center rounded-lg border px-2.5 py-1 text-xs font-semibold", color)}>{v.canal}</span>
                          </td>
                          <td className="px-4 py-3 text-xs font-medium text-slate-800 sm:text-sm">
                            <div className="flex flex-col gap-1">
                              <span>{v.titulo}</span>
                              {(g || arc || vid) && (
                                <div className="flex items-center gap-2 text-[11px]">
                                  {g && (
                                    <a href={g} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-blue-600 hover:underline">
                                      <FileText className="h-3 w-3" /> Guión
                                    </a>
                                  )}
                                  {arc && (
                                    <a href={arc} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-violet-600 hover:underline">
                                      <FileVideo className="h-3 w-3" /> Archivo
                                    </a>
                                  )}
                                  {vid && (
                                    <a href={vid} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-red-600 hover:underline">
                                      <PlaySquare className="h-3 w-3" /> Video
                                    </a>
                                  )}
                                </div>
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-xs whitespace-nowrap text-slate-500">{v.origen}</td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <button
                              onClick={() => cambiarEstatusRapido(v)}
                              title="Clic para cambiar estatus"
                              className={clsx("inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold transition hover:opacity-80", st.badge)}
                            >
                              <span className={clsx("h-1.5 w-1.5 rounded-full", st.dot)} />
                              {v.estatus}
                            </button>
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            <button onClick={() => abrirEditar(v)} className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700">
                              <Pencil className="h-4 w-4" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>

      {/* Modal agregar / editar */}
      {form && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm" onClick={() => setForm(null)}>
          <div className="w-full max-w-md space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">{form.id ? "Editar Publicación" : "Agregar Video al Calendario"}</h3>
              <button onClick={() => setForm(null)} className="rounded-lg p-1 text-slate-400 hover:text-slate-600">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={guardar} className="space-y-4">
              <Campo etiqueta="Canal de YouTube">
                <select value={form.canal} onChange={(e) => setForm({ ...form, canal: e.target.value })} required className={INPUT}>
                  {NOMBRES_CANALES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </Campo>
              <Campo etiqueta="Título / Descripción del Video">
                <input
                  type="text"
                  required
                  value={form.titulo}
                  onChange={(e) => setForm({ ...form, titulo: e.target.value })}
                  placeholder="Ej. Video 2 - Recuperación Nov"
                  className={INPUT}
                />
              </Campo>
              <div className="grid grid-cols-2 gap-3">
                <Campo etiqueta="Fecha Diciembre 2026">
                  <input
                    type="number"
                    min={1}
                    max={31}
                    required
                    value={form.dia}
                    onChange={(e) => setForm({ ...form, dia: Number(e.target.value) })}
                    className={INPUT}
                  />
                </Campo>
                <Campo etiqueta="Origen">
                  <select value={form.origen} onChange={(e) => setForm({ ...form, origen: e.target.value })} className={INPUT}>
                    <option value="Recuperación Nov">Recuperación Nov</option>
                    <option value="Cuota Dic">Cuota Dic</option>
                  </select>
                </Campo>
              </div>
              <Campo etiqueta="Estatus">
                <select value={form.estatus} onChange={(e) => setForm({ ...form, estatus: e.target.value as Estatus })} className={INPUT}>
                  <option value="Publicado">🟢 Publicado</option>
                  <option value="Listo para publicar">🟡 Listo para publicar (Pendiente subida)</option>
                  <option value="Programado">🔵 Programado</option>
                  <option value="En producción">🔴 En producción / Por hacer</option>
                </select>
              </Campo>
              <Campo etiqueta="Enlace del Guión (Google Docs / Drive)">
                <EnlaceInput valor={form.guion_url} onChange={(v) => setForm({ ...form, guion_url: v })} placeholder="https://docs.google.com/..." hover="hover:text-blue-600" />
              </Campo>
              <Campo etiqueta="Enlace del Archivo de Video (Drive / WeTransfer)">
                <EnlaceInput valor={form.archivo_url} onChange={(v) => setForm({ ...form, archivo_url: v })} placeholder="https://drive.google.com/..." hover="hover:text-violet-600" />
              </Campo>
              <Campo etiqueta="Enlace Final del Video (YouTube / Studio)">
                <EnlaceInput valor={form.video_url} onChange={(v) => setForm({ ...form, video_url: v })} placeholder="https://youtu.be/..." hover="hover:text-red-600" />
              </Campo>
              <div className="flex items-center justify-between gap-2 pt-2">
                {form.id && (
                  <button type="button" onClick={eliminar} className="rounded-xl px-3 py-2 text-xs font-semibold text-rose-600 transition hover:bg-rose-50">
                    Eliminar
                  </button>
                )}
                <div className="ml-auto flex items-center gap-2">
                  <button type="button" onClick={() => setForm(null)} className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-100">
                    Cancelar
                  </button>
                  <button type="submit" className="rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-red-700">
                    Guardar Cambios
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Toast */}
      <div
        className={clsx(
          "fixed right-5 bottom-5 z-50 flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-xs font-medium text-white shadow-lg transition-all duration-300",
          toast ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-20 opacity-0",
        )}
      >
        <CheckCircle2 className="h-4 w-4 text-emerald-400" />
        <span>{toast}</span>
      </div>
    </div>
  );
}

const INPUT = "w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:ring-2 focus:ring-red-500 focus:outline-none";

function Campo({ etiqueta, children }: { etiqueta: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="mb-1 block text-xs font-semibold text-slate-700">{etiqueta}</label>
      {children}
    </div>
  );
}

function EnlaceInput({
  valor,
  onChange,
  placeholder,
  hover,
}: {
  valor: string;
  onChange: (v: string) => void;
  placeholder: string;
  hover: string;
}) {
  const url = urlSegura(valor.trim());
  return (
    <div className="relative">
      <input type="url" value={valor} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className={clsx(INPUT, "pr-9")} />
      {url && (
        <a href={url} target="_blank" rel="noopener noreferrer" title="Abrir enlace" className={clsx("absolute top-2.5 right-2.5 text-slate-400 transition", hover)}>
          <ExternalLink className="h-4 w-4" />
        </a>
      )}
    </div>
  );
}
