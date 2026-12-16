"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import clsx from "clsx";
import { ArrowRightCircle, Ban, Check, CheckCircle2, ExternalLink, FileText, Hand, Loader2, Paperclip, Pencil, Plus, Send, Smile, Trash2, X } from "lucide-react";
import { supabaseNavegador } from "@/lib/supabase/client";
import { useDatos } from "@/components/datos/DatosProvider";
import Avatar from "@/components/ui/Avatar";
import EmojiPicker from "@/components/ui/EmojiPicker";
import GifPicker, { type Gif } from "@/components/ui/GifPicker";
import { esUrlGif } from "@/lib/htmlSeguro";
import { idsMencionados, useMencionesTextarea } from "@/components/ui/useMencionesTextarea";
import { TextoMensaje } from "@/components/panel/PestanaComentarios";
import { COLOR_ESTATUS, COLOR_PRIORIDAD, formatoFechaHora } from "@/lib/ui";
import {
  CATEGORIAS_TICKET,
  PRIORIDADES,
  type AdjuntoComentario,
  type CategoriaTicket,
  type ComentarioTicket,
  type Miembro,
  type Prioridad,
  type Ticket,
} from "@/types/db";
import { COLOR_ESTADO, estadoSla, estaAbierto, folio } from "./util";

const esImagen = (m: string | null | undefined) => !!m && m.startsWith("image/");
const fechaMx = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mexico_City" }).format(d);
const enDias = (n: number) => fechaMx(new Date(Date.now() + n * 86400000));
// <input type="datetime-local"> en hora de CDMX (UTC-6 fijo, sin horario de verano desde 2022).
const aInputMx = (iso: string | null) => {
  if (!iso) return "";
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Mexico_City",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(new Date(iso))
      .map((x) => [x.type, x.value]),
  );
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
};
const deInputMx = (v: string) => (v ? new Date(`${v}:00-06:00`).toISOString() : null);
const MAX_BYTES = 50 * 1024 * 1024;
const MAX_ARCHIVOS = 10;

function nombreSeguro(nombre: string) {
  return (
    nombre
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-zA-Z0-9._-]+/g, "-")
      .replace(/-+/g, "-")
      .slice(-120) || "archivo"
  );
}

/** Las capturas pegadas llegan como "image.png": les damos un nombre útil. */
function nombrarCaptura(f: File) {
  if (f.name && f.name !== "image.png" && f.name !== "blob") return f;
  const ext = (f.type.split("/")[1] || "png").replace("jpeg", "jpg");
  const sello = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
  return new File([f], `captura-${sello}.${ext}`, { type: f.type });
}

export default function DetalleTicket({ ticket, onCerrar }: { ticket: Ticket; onCerrar: () => void }) {
  const supabase = supabaseNavegador();
  const { yo, esAdmin, miembros, miembroPorId, clientes, clientePorId, tareas, abrirTarea, avisar } = useDatos();

  const soyAsignado = ticket.asignado_id === yo.id;
  const soySolicitante = ticket.solicitante_id === yo.id;
  const puedeGestionar = esAdmin || soyAsignado;
  const abierto = estaAbierto(ticket);
  // Reasigna un admin, o quien pidió el ticket mientras no sea ya una tarea.
  const puedeReasignar = abierto && (esAdmin || (soySolicitante && !ticket.tarea_id));
  const tarea = ticket.tarea_id ? tareas.find((t) => t.id === ticket.tarea_id) : null;
  const sla = estadoSla(ticket);

  const [urls, setUrls] = useState<Record<string, string>>({});
  const [comentarios, setComentarios] = useState<ComentarioTicket[]>([]);
  const [texto, setTexto] = useState("");
  const [modo, setModo] = useState<"normal" | "convertir" | "rechazar">("normal");
  const [motivo, setMotivo] = useState("");
  const vencido = sla.tono === "vencido";
  const [conv, setConv] = useState(() => {
    const limite = ticket.vence_at ? fechaMx(new Date(ticket.vence_at)) : "";
    const hoy = fechaMx(new Date());
    return {
      cliente: ticket.cliente_id ?? "",
      responsable: ticket.asignado_id ?? yo.id,
      // Si el ticket ya venció, la tarea no debe nacer vencida: entrega hoy por defecto.
      entrega: limite && limite < hoy ? hoy : limite,
    };
  });
  const [ocupado, setOcupado] = useState(false);
  const [pendientes, setPendientes] = useState<{ archivo: File; vista: string | null }[]>([]);
  const [enviando, setEnviando] = useState(false);
  const [arrastrando, setArrastrando] = useState(false);
  const [visor, setVisor] = useState<string | null>(null);
  const textoRef = useRef<HTMLTextAreaElement>(null);
  const [selector, setSelector] = useState<null | "emoji" | "gif">(null);
  const archivoRef = useRef<HTMLInputElement>(null);

  // Edición del ticket
  const puedeEditar = esAdmin || soyAsignado || soySolicitante;
  const [editando, setEditando] = useState(false);
  const [form, setForm] = useState({ titulo: "", descripcion: "", categoria: "Soporte" as CategoriaTicket, cliente: "", vence: "" });
  const [quitarEvid, setQuitarEvid] = useState<string[]>([]);
  const [nuevasEvid, setNuevasEvid] = useState<{ archivo: File; vista: string | null }[]>([]);
  const evidRef = useRef<HTMLInputElement>(null);

  // Edición de mensajes
  const [editMsg, setEditMsg] = useState<{ id: string; texto: string } | null>(null);

  // @menciones en el cuadro de mensaje
  const mencion = useMencionesTextarea({ ref: textoRef, texto, setTexto, miembros });

  // Evidencias
  useEffect(() => {
    const rutas = (ticket.adjuntos ?? []).map((a) => a.ruta);
    if (!rutas.length) return;
    supabase.storage
      .from("adjuntos")
      .createSignedUrls(rutas, 3600)
      .then(({ data }) => {
        setUrls((u) => {
          const m = { ...u };
          for (const d of data ?? []) if (d.path && d.signedUrl) m[d.path] = d.signedUrl;
          return m;
        });
      });
  }, [ticket.adjuntos, supabase]);

  // URLs firmadas de las capturas de la conversación
  useEffect(() => {
    const faltan = comentarios.flatMap((c) => (c.adjuntos ?? []).map((a) => a.ruta)).filter((r) => !urls[r]);
    if (!faltan.length) return;
    supabase.storage
      .from("adjuntos")
      .createSignedUrls(faltan, 3600)
      .then(({ data }) => {
        if (!data) return;
        setUrls((u) => {
          const n = { ...u };
          for (const d of data) if (d.path && d.signedUrl) n[d.path] = d.signedUrl;
          return n;
        });
      });
  }, [comentarios, urls, supabase]);

  // Libera las vistas previas locales al cerrar
  useEffect(
    () => () => pendientes.forEach((p) => p.vista && URL.revokeObjectURL(p.vista)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  // Esc cierra el visor
  useEffect(() => {
    if (!visor) return;
    const f = (e: KeyboardEvent) => e.key === "Escape" && setVisor(null);
    window.addEventListener("keydown", f);
    return () => window.removeEventListener("keydown", f);
  }, [visor]);

  // Conversación en vivo
  useEffect(() => {
    const cargar = () =>
      supabase
        .from("comentarios_ticket")
        .select("*")
        .eq("ticket_id", ticket.id)
        .order("created_at")
        .then(({ data }) => setComentarios((data as ComentarioTicket[]) ?? []));
    cargar();
    const canal = supabase
      .channel(`comentarios-ticket-${ticket.id}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "comentarios_ticket", filter: `ticket_id=eq.${ticket.id}` },
        cargar,
      )
      .subscribe();
    return () => {
      supabase.removeChannel(canal);
    };
  }, [supabase, ticket.id]);

  async function actualizar(cambios: Partial<Ticket>) {
    const { error } = await supabase.from("tickets").update(cambios).eq("id", ticket.id);
    if (error) avisar(error.message);
    return !error;
  }

  async function convertir() {
    setOcupado(true);
    const { data, error } = await supabase.rpc("convertir_ticket_en_tarea", {
      p_ticket: ticket.id,
      p_responsable: conv.responsable || null,
      p_cliente: conv.cliente || null,
      p_fecha_entrega: conv.entrega || null,
    });
    setOcupado(false);
    if (error) return avisar(error.message);
    setModo("normal");
    avisar(`${folio(ticket.numero)} ahora es una tarea`, "ok");
    if (data) abrirTarea(data as string);
  }

  /** Cierra el ticket como resuelto, sin necesidad de convertirlo en tarea. */
  async function cerrarTicket() {
    setOcupado(true);
    const ok = await actualizar({ estado: "Resuelto" });
    setOcupado(false);
    if (ok) avisar(`${folio(ticket.numero)} quedó resuelto`, "ok");
  }

  async function rechazar() {
    if (!motivo.trim()) return avisar("Escribe el motivo para que quien lo pidió sepa por qué.");
    setOcupado(true);
    const ok = await actualizar({ estado: "Rechazado", motivo_rechazo: motivo.trim() });
    setOcupado(false);
    if (ok) {
      setModo("normal");
      setMotivo("");
    }
  }

  function agregarArchivos(lista: FileList | File[]) {
    const nuevos = Array.from(lista)
      .filter((f) => {
        if (f.size > MAX_BYTES) {
          avisar(`"${f.name}" pesa más de 50 MB.`);
          return false;
        }
        return true;
      })
      .map(nombrarCaptura);
    setPendientes((p) =>
      [...p, ...nuevos.map((archivo) => ({ archivo, vista: esImagen(archivo.type) ? URL.createObjectURL(archivo) : null }))].slice(
        0,
        MAX_ARCHIVOS,
      ),
    );
    textoRef.current?.focus();
  }

  function quitarPendiente(i: number) {
    setPendientes((p) => {
      const q = p.slice();
      const [x] = q.splice(i, 1);
      if (x?.vista) URL.revokeObjectURL(x.vista);
      return q;
    });
  }

  function empezarEdicion() {
    setForm({
      titulo: ticket.titulo,
      descripcion: ticket.descripcion ?? "",
      categoria: ticket.categoria,
      cliente: ticket.cliente_id ?? "",
      vence: aInputMx(ticket.vence_at),
    });
    setQuitarEvid([]);
    setNuevasEvid([]);
    setModo("normal");
    setEditando(true);
  }

  function cancelarEdicion() {
    nuevasEvid.forEach((p) => p.vista && URL.revokeObjectURL(p.vista));
    setNuevasEvid([]);
    setQuitarEvid([]);
    setEditando(false);
  }

  function agregarEvidencias(lista: FileList | File[]) {
    const nuevos = Array.from(lista)
      .filter((f) => {
        if (f.size > MAX_BYTES) {
          avisar(`"${f.name}" pesa más de 50 MB.`);
          return false;
        }
        return true;
      })
      .map(nombrarCaptura);
    setNuevasEvid((p) => [...p, ...nuevos.map((archivo) => ({ archivo, vista: esImagen(archivo.type) ? URL.createObjectURL(archivo) : null }))]);
  }

  async function guardarEdicion() {
    const titulo = form.titulo.trim();
    if (!titulo) return avisar("El título no puede quedar vacío.");
    setOcupado(true);

    const subidas: AdjuntoComentario[] = [];
    for (const { archivo } of nuevasEvid) {
      const ruta = `tickets/${ticket.id}/${crypto.randomUUID()}-${nombreSeguro(archivo.name)}`;
      const { error } = await supabase.storage.from("adjuntos").upload(ruta, archivo, { contentType: archivo.type || undefined });
      if (error) {
        avisar(`No se pudo subir "${archivo.name}": ${error.message}`);
        continue;
      }
      subidas.push({ ruta, nombre: archivo.name, mime: archivo.type || null, tamano: archivo.size });
    }

    const adjuntos = [...(ticket.adjuntos ?? []).filter((a) => !quitarEvid.includes(a.ruta)), ...subidas];
    const ok = await actualizar({
      titulo,
      descripcion: form.descripcion.trim(),
      categoria: form.categoria,
      cliente_id: form.cliente || null,
      adjuntos,
      ...(form.vence !== aInputMx(ticket.vence_at) ? { vence_at: deInputMx(form.vence) } : {}),
    });
    setOcupado(false);

    if (!ok) {
      if (subidas.length) await supabase.storage.from("adjuntos").remove(subidas.map((s) => s.ruta));
      return;
    }
    // Si ya es tarea, la tarea comparte esos archivos: no se borran del bucket.
    if (quitarEvid.length && !ticket.tarea_id) await supabase.storage.from("adjuntos").remove(quitarEvid);
    nuevasEvid.forEach((p) => p.vista && URL.revokeObjectURL(p.vista));
    setNuevasEvid([]);
    setQuitarEvid([]);
    setEditando(false);
    avisar("Ticket actualizado", "ok");
  }

  async function guardarMensaje() {
    if (!editMsg) return;
    const t = editMsg.texto.trim();
    const original = comentarios.find((c) => c.id === editMsg.id);
    if (!t && !original?.adjuntos?.length) return avisar("El mensaje no puede quedar vacío.");
    const { error } = await supabase.from("comentarios_ticket").update({ texto: t, menciones: idsMencionados(t, miembros) }).eq("id", editMsg.id);
    if (error) return avisar(error.message);
    setEditMsg(null);
  }

  async function borrarMensaje(c: ComentarioTicket) {
    if (!confirm("¿Borrar este mensaje?")) return;
    const { error, count } = await supabase.from("comentarios_ticket").delete({ count: "exact" }).eq("id", c.id);
    if (error || count === 0) return avisar(error?.message ?? "No tienes permiso para borrar este mensaje.");
    if (c.adjuntos?.length) await supabase.storage.from("adjuntos").remove(c.adjuntos.map((a) => a.ruta));
  }

  /** Inserta el emoji donde está el cursor del cuadro de mensaje. */
  function insertarEmoji(e: string) {
    const el = textoRef.current;
    const ini = el?.selectionStart ?? texto.length;
    const fin = el?.selectionEnd ?? texto.length;
    setTexto(texto.slice(0, ini) + e + texto.slice(fin));
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(ini + e.length, ini + e.length);
    });
  }

  /** Un GIF se manda como su propio mensaje (el texto es la URL de GIPHY). */
  async function enviarGif(g: Gif) {
    setSelector(null);
    if (!esUrlGif(g.url)) return;
    const { error } = await supabase
      .from("comentarios_ticket")
      .insert({ ticket_id: ticket.id, miembro_id: yo.id, texto: g.url.trim(), adjuntos: [] });
    if (error) avisar(error.message);
  }

  async function comentar() {
    const t = texto.trim();
    if ((!t && pendientes.length === 0) || enviando) return;
    setEnviando(true);

    const subidos: AdjuntoComentario[] = [];
    for (const { archivo } of pendientes) {
      const ruta = `tickets/${ticket.id}/comentarios/${crypto.randomUUID()}-${nombreSeguro(archivo.name)}`;
      const { error } = await supabase.storage.from("adjuntos").upload(ruta, archivo, { contentType: archivo.type || undefined });
      if (error) {
        avisar(`No se pudo subir "${archivo.name}": ${error.message}`);
        continue;
      }
      subidos.push({ ruta, nombre: archivo.name, mime: archivo.type || null, tamano: archivo.size });
    }
    if (!t && subidos.length === 0) {
      setEnviando(false);
      return;
    }

    const { error } = await supabase
      .from("comentarios_ticket")
      .insert({ ticket_id: ticket.id, miembro_id: yo.id, texto: t, adjuntos: subidos, menciones: idsMencionados(t, miembros) });
    setEnviando(false);
    if (error) {
      if (subidos.length) await supabase.storage.from("adjuntos").remove(subidos.map((s) => s.ruta));
      return avisar(error.message);
    }
    setTexto("");
    pendientes.forEach((p) => p.vista && URL.revokeObjectURL(p.vista));
    setPendientes([]);
  }

  async function borrarTicket() {
    if (!confirm(`¿Borrar ${folio(ticket.numero)}? No se puede deshacer.`)) return;
    const { error } = await supabase.from("tickets").delete().eq("id", ticket.id);
    if (error) return avisar(error.message);
    if (ticket.adjuntos?.length && !ticket.tarea_id)
      await supabase.storage.from("adjuntos").remove(ticket.adjuntos.map((a) => a.ruta));
    const capturas = comentarios.flatMap((c) => (c.adjuntos ?? []).map((a) => a.ruta));
    if (capturas.length) await supabase.storage.from("adjuntos").remove(capturas);
    onCerrar();
  }

  const solicitante = ticket.solicitante_id ? miembroPorId.get(ticket.solicitante_id) : null;
  const activos = useMemo(() => miembros.filter((m) => m.activo), [miembros]);

  return (
    <>
      <div className="fixed inset-0 z-40 bg-slate-900/10" onClick={onCerrar} />
      <aside
        className="fixed top-0 right-0 bottom-0 z-50 flex w-full max-w-xl flex-col border-l border-slate-200 bg-white shadow-2xl"
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes("Files")) {
            e.preventDefault();
            setArrastrando(true);
          }
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node)) setArrastrando(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          setArrastrando(false);
          if (e.dataTransfer.files.length) (editando ? agregarEvidencias : agregarArchivos)(e.dataTransfer.files);
        }}
      >
        {arrastrando && (
          <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center border-2 border-dashed border-marca-500 bg-marca-50/90 text-sm font-medium text-marca-700">
            {editando ? "Suelta para agregar a las evidencias" : "Suelta para adjuntar la captura al mensaje"}
          </div>
        )}
        <header className="flex items-start gap-2 border-b border-slate-100 p-4">
          <div className="min-w-0 flex-1">
            <div className="mb-1 flex flex-wrap items-center gap-2 text-xs">
              <span className="font-mono font-semibold text-slate-500">{folio(ticket.numero)}</span>
              <span
                className="rounded px-1.5 py-0.5 font-semibold text-white"
                style={{ background: COLOR_ESTADO[ticket.estado] }}
              >
                {ticket.estado}
              </span>
              <span
                className="rounded px-1.5 py-0.5 font-semibold text-white"
                style={{ background: COLOR_PRIORIDAD[ticket.urgencia] }}
              >
                {ticket.urgencia}
              </span>
              <span className="text-slate-500">{ticket.categoria}</span>
            </div>
            <h2 className="text-lg leading-snug font-semibold">{ticket.titulo}</h2>
          </div>
          {puedeEditar && !editando && (
            <button onClick={empezarEdicion} title="Editar ticket" className="rounded p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700">
              <Pencil size={18} />
            </button>
          )}
          {esAdmin && (
            <button onClick={borrarTicket} title="Borrar ticket" className="rounded p-2 text-slate-400 hover:bg-red-50 hover:text-red-600">
              <Trash2 size={18} />
            </button>
          )}
          <button onClick={onCerrar} title="Cerrar" className="rounded p-2 text-slate-400 hover:bg-slate-100">
            <X size={18} />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto p-5">
          {/* SLA */}
          <div
            className={clsx(
              "mb-4 rounded-lg px-3 py-2 text-sm font-medium",
              sla.tono === "vencido" && "bg-red-50 text-red-700",
              sla.tono === "alerta" && "bg-amber-50 text-amber-700",
              sla.tono === "ok" && "bg-green-50 text-green-700",
              sla.tono === "cerrado" && "bg-slate-50 text-slate-600",
            )}
          >
            ⏱ {sla.texto}
            {ticket.vence_at && abierto && (
              <span className="ml-1 font-normal opacity-80">· límite {formatoFechaHora(ticket.vence_at)}</span>
            )}
            {vencido && abierto && puedeGestionar && !ticket.tarea_id && modo === "normal" && (
              <button
                onClick={() => setModo("convertir")}
                className="ml-2 inline-flex items-center gap-1 rounded bg-red-600 px-2 py-0.5 text-xs font-semibold text-white hover:bg-red-700"
              >
                <ArrowRightCircle size={13} /> Mandar a tarea
              </button>
            )}
          </div>

          {ticket.estado === "Rechazado" && ticket.motivo_rechazo && (
            <div className="mb-4 rounded-lg border border-slate-200 px-3 py-2 text-sm">
              <b>Motivo del rechazo:</b> {ticket.motivo_rechazo}
            </div>
          )}

          {/* Acciones */}
          {abierto && puedeGestionar && modo === "normal" && (
            <div className="mb-4 flex flex-wrap gap-2">
              {!ticket.tarea_id && (
                <button onClick={() => setModo("convertir")} className="btn-primario">
                  <ArrowRightCircle size={15} /> Convertir en tarea
                </button>
              )}
              {ticket.estado === "Nuevo" && (
                <button onClick={() => actualizar({ estado: "En revisión" })} className="btn-secundario">
                  En revisión
                </button>
              )}
              {!ticket.tarea_id && (
                <button onClick={() => setModo("rechazar")} className="btn-peligro">
                  <Ban size={15} /> Rechazar
                </button>
              )}
              <button onClick={cerrarTicket} disabled={ocupado} className="btn-secundario">
                <CheckCircle2 size={15} /> {ticket.tarea_id ? "Marcar resuelto" : "Cerrar ticket"}
              </button>
            </div>
          )}
          {abierto && !ticket.asignado_id && !soySolicitante && modo === "normal" && (
            <button onClick={() => actualizar({ asignado_id: yo.id })} className="btn-secundario mb-4">
              <Hand size={15} /> Tomar este ticket
            </button>
          )}
          {!abierto && puedeGestionar && (
            <button onClick={() => actualizar({ estado: ticket.tarea_id ? "Aceptado" : "Nuevo" })} className="btn-secundario mb-4">
              Reabrir ticket
            </button>
          )}

          {modo === "convertir" && (
            <div className="mb-4 rounded-lg border border-marca-500 bg-marca-50/40 p-3">
              <div className="mb-2 text-sm font-semibold">Convertir en tarea</div>
              {vencido && (
                <div className="mb-2 flex flex-wrap items-center gap-1.5 rounded-md bg-red-50 px-2 py-1.5 text-xs text-red-700">
                  <span className="mr-1">El ticket ya venció; elige la nueva entrega de la tarea:</span>
                  {[
                    ["Hoy", 0],
                    ["Mañana", 1],
                    ["En 3 días", 3],
                    ["En 1 semana", 7],
                  ].map(([txt, n]) => (
                    <button
                      key={txt}
                      type="button"
                      onClick={() => setConv({ ...conv, entrega: enDias(n as number) })}
                      className={clsx(
                        "rounded px-1.5 py-0.5 font-semibold",
                        conv.entrega === enDias(n as number) ? "bg-red-600 text-white" : "bg-white text-red-700 hover:bg-red-100",
                      )}
                    >
                      {txt}
                    </button>
                  ))}
                </div>
              )}
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <div>
                  <label className="etiqueta">Cliente *</label>
                  <select value={conv.cliente} onChange={(e) => setConv({ ...conv, cliente: e.target.value })} className="campo">
                    <option value="">Selecciona…</option>
                    {clientes
                      .filter((c) => c.activo || c.id === conv.cliente)
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.nombre}
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="etiqueta">Responsable</label>
                  <select
                    value={conv.responsable}
                    onChange={(e) => setConv({ ...conv, responsable: e.target.value })}
                    className="campo"
                  >
                    <option value="">Sin asignar</option>
                    {activos.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.nombre}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="etiqueta">Entrega</label>
                  <input
                    type="date"
                    value={conv.entrega}
                    onChange={(e) => setConv({ ...conv, entrega: e.target.value })}
                    className="campo"
                  />
                </div>
              </div>
              <p className="mt-2 text-xs text-slate-500">
                La tarea hereda título, urgencia, descripción y evidencias. Al terminarla, el ticket se resuelve solo.
              </p>
              <div className="mt-3 flex justify-end gap-2">
                <button onClick={() => setModo("normal")} className="btn-secundario">
                  Cancelar
                </button>
                <button onClick={convertir} disabled={!conv.cliente || ocupado} className="btn-primario">
                  {ocupado && <Loader2 size={14} className="animate-spin" />} Crear tarea
                </button>
              </div>
            </div>
          )}

          {modo === "rechazar" && (
            <div className="mb-4 rounded-lg border border-red-200 bg-red-50/40 p-3">
              <label className="etiqueta">Motivo del rechazo *</label>
              <textarea
                autoFocus
                rows={2}
                value={motivo}
                onChange={(e) => setMotivo(e.target.value)}
                className="campo resize-y"
                placeholder="Ej. Ya existe la tarea X, o no está dentro del alcance"
              />
              <div className="mt-2 flex justify-end gap-2">
                <button onClick={() => setModo("normal")} className="btn-secundario">
                  Cancelar
                </button>
                <button onClick={rechazar} disabled={ocupado} className="btn-peligro">
                  Rechazar ticket
                </button>
              </div>
            </div>
          )}

          {ticket.tarea_id && (
            <button
              onClick={() => abrirTarea(ticket.tarea_id)}
              className="mb-4 flex w-full items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-left text-sm hover:bg-slate-50"
            >
              <ExternalLink size={15} className="text-marca-600" />
              <span className="min-w-0 flex-1 truncate">
                Tarea: <b>{tarea?.titulo ?? "ver tarea"}</b>
              </span>
              {tarea && (
                <span className="rounded px-1.5 py-0.5 text-xs font-semibold text-white" style={{ background: COLOR_ESTATUS[tarea.estatus] }}>
                  {tarea.estatus}
                </span>
              )}
            </button>
          )}

          {/* Datos */}
          <dl className="mb-4 grid grid-cols-[110px_1fr] items-center gap-x-3 gap-y-2 text-sm">
            <dt className="text-slate-500">Pidió</dt>
            <dd className="flex items-center gap-2">
              <Avatar nombre={solicitante?.nombre} foto={solicitante?.foto_url} tam={20} />
              {solicitante?.nombre ?? "—"} <span className="text-xs text-slate-400">· {formatoFechaHora(ticket.created_at)}</span>
            </dd>

            <dt className="text-slate-500">Asignado a</dt>
            <dd>
              {puedeReasignar ? (
                <select
                  value={ticket.asignado_id ?? ""}
                  onChange={(e) => actualizar({ asignado_id: e.target.value || null })}
                  className="campo"
                >
                  <option value="">Sin asignar</option>
                  {activos.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.nombre}
                    </option>
                  ))}
                </select>
              ) : (
                <span className="flex items-center gap-2">
                  <Avatar
                    nombre={ticket.asignado_id ? miembroPorId.get(ticket.asignado_id)?.nombre : null}
                    foto={ticket.asignado_id ? miembroPorId.get(ticket.asignado_id)?.foto_url : null}
                    tam={20}
                  />
                  {ticket.asignado_id ? (miembroPorId.get(ticket.asignado_id)?.nombre ?? "—") : "Sin asignar"}
                </span>
              )}
            </dd>

            <dt className="text-slate-500">Urgencia</dt>
            <dd>
              {abierto && (puedeGestionar || (soySolicitante && ticket.estado === "Nuevo")) ? (
                <div className="flex flex-wrap gap-1">
                  {PRIORIDADES.map((p) => (
                    <button
                      key={p}
                      onClick={() => p !== ticket.urgencia && actualizar({ urgencia: p as Prioridad })}
                      className={clsx(
                        "rounded px-2 py-0.5 text-xs font-semibold",
                        p === ticket.urgencia ? "text-white" : "bg-slate-100 text-slate-500 hover:bg-slate-200",
                      )}
                      style={p === ticket.urgencia ? { background: COLOR_PRIORIDAD[p] } : {}}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              ) : (
                ticket.urgencia
              )}
            </dd>

            <dt className="text-slate-500">Cliente</dt>
            <dd>{ticket.cliente_id ? (clientePorId.get(ticket.cliente_id)?.nombre ?? "—") : "Interno"}</dd>
          </dl>

          {editando && (
            <div className="mb-5 rounded-lg border border-marca-500 bg-marca-50/40 p-3">
              <div className="mb-2 text-sm font-semibold">Editar ticket</div>
              <label className="etiqueta">Título *</label>
              <input
                value={form.titulo}
                onChange={(e) => setForm({ ...form, titulo: e.target.value })}
                className="campo mb-2"
              />
              <div className="mb-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div>
                  <label className="etiqueta">Categoría</label>
                  <select
                    value={form.categoria}
                    onChange={(e) => setForm({ ...form, categoria: e.target.value as CategoriaTicket })}
                    className="campo"
                  >
                    {CATEGORIAS_TICKET.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="etiqueta">Cliente</label>
                  <select value={form.cliente} onChange={(e) => setForm({ ...form, cliente: e.target.value })} className="campo">
                    <option value="">Interno</option>
                    {clientes
                      .filter((c) => c.activo || c.id === form.cliente)
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.nombre}
                        </option>
                      ))}
                  </select>
                </div>
              </div>
              <label className="etiqueta">Fecha límite</label>
              <input
                type="datetime-local"
                value={form.vence}
                onChange={(e) => setForm({ ...form, vence: e.target.value })}
                className="campo mb-2"
              />
              <label className="etiqueta">Detalles</label>
              <textarea
                rows={6}
                value={form.descripcion}
                onChange={(e) => setForm({ ...form, descripcion: e.target.value })}
                onPaste={(e) => {
                  if (e.clipboardData.files.length) {
                    e.preventDefault();
                    agregarEvidencias(e.clipboardData.files);
                  }
                }}
                className="campo mb-2 resize-y"
                placeholder="Describe el pedido… (puedes pegar capturas aquí)"
              />
              <label className="etiqueta">Evidencias</label>
              <div className="mb-2 flex flex-wrap gap-2">
                {(ticket.adjuntos ?? [])
                  .filter((a) => !quitarEvid.includes(a.ruta))
                  .map((a) => (
                    <div key={a.ruta} className="relative">
                      {esImagen(a.mime) && urls[a.ruta] ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={urls[a.ruta]} alt={a.nombre} className="h-16 w-16 rounded-md border border-slate-200 object-cover" />
                      ) : (
                        <div className="flex h-16 w-28 flex-col justify-center rounded-md border border-slate-200 bg-white px-2 text-xs">
                          <FileText size={14} className="mb-1 text-slate-500" />
                          <span className="truncate">{a.nombre}</span>
                        </div>
                      )}
                      <button
                        onClick={() => setQuitarEvid((q) => [...q, a.ruta])}
                        className="absolute -top-1.5 -right-1.5 rounded-full bg-slate-700 p-0.5 text-white hover:bg-red-600"
                        title="Quitar evidencia"
                      >
                        <X size={11} />
                      </button>
                    </div>
                  ))}
                {nuevasEvid.map((p, i) => (
                  <div key={`n${i}`} className="relative">
                    {p.vista ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={p.vista} alt={p.archivo.name} className="h-16 w-16 rounded-md border-2 border-marca-500 object-cover" />
                    ) : (
                      <div className="flex h-16 w-28 flex-col justify-center rounded-md border-2 border-marca-500 bg-white px-2 text-xs">
                        <FileText size={14} className="mb-1 text-slate-500" />
                        <span className="truncate">{p.archivo.name}</span>
                      </div>
                    )}
                    <button
                      onClick={() =>
                        setNuevasEvid((q) => {
                          const n = q.slice();
                          const [x] = n.splice(i, 1);
                          if (x?.vista) URL.revokeObjectURL(x.vista);
                          return n;
                        })
                      }
                      className="absolute -top-1.5 -right-1.5 rounded-full bg-slate-700 p-0.5 text-white hover:bg-red-600"
                      title="Quitar"
                    >
                      <X size={11} />
                    </button>
                  </div>
                ))}
                <button
                  onClick={() => evidRef.current?.click()}
                  className="flex h-16 w-16 flex-col items-center justify-center rounded-md border border-dashed border-slate-300 bg-white text-[11px] text-slate-500 hover:border-marca-500 hover:text-marca-700"
                >
                  <Plus size={16} /> Agregar
                </button>
                <input
                  ref={evidRef}
                  type="file"
                  multiple
                  hidden
                  onChange={(e) => {
                    if (e.target.files?.length) agregarEvidencias(e.target.files);
                    e.target.value = "";
                  }}
                />
              </div>
              <div className="flex justify-end gap-2">
                <button onClick={cancelarEdicion} disabled={ocupado} className="btn-secundario">
                  Cancelar
                </button>
                <button onClick={guardarEdicion} disabled={ocupado || !form.titulo.trim()} className="btn-primario">
                  {ocupado ? <Loader2 size={14} className="animate-spin" /> : <Check size={15} />} Guardar cambios
                </button>
              </div>
            </div>
          )}

          {!editando && ticket.descripcion && (
            <div className="mb-4">
              <div className="etiqueta">Detalles</div>
              <p className="text-sm whitespace-pre-wrap break-words">{ticket.descripcion}</p>
            </div>
          )}

          {!editando && (ticket.adjuntos ?? []).length > 0 && (
            <div className="mb-5">
              <div className="etiqueta">Evidencias</div>
              <div className="grid grid-cols-3 gap-2">
                {ticket.adjuntos.map((a) =>
                  esImagen(a.mime) && urls[a.ruta] ? (
                    <button key={a.ruta} onClick={() => setVisor(urls[a.ruta]!)} title={a.nombre}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={urls[a.ruta]} alt={a.nombre} className="h-24 w-full cursor-zoom-in rounded-lg border border-slate-200 object-cover" />
                    </button>
                  ) : (
                    <a
                      key={a.ruta}
                      href={urls[a.ruta]}
                      target="_blank"
                      rel="noreferrer"
                      className="flex h-24 flex-col justify-center rounded-lg border border-slate-200 bg-slate-50 p-2 text-xs hover:bg-slate-100"
                    >
                      <FileText size={16} className="mb-1 text-slate-500" />
                      <span className="line-clamp-2">{a.nombre}</span>
                    </a>
                  ),
                )}
              </div>
            </div>
          )}

          {/* Conversación */}
          <div className="etiqueta">Conversación</div>
          <ul className="mb-3 flex flex-col gap-2">
            {comentarios.length === 0 && (
              <li className="text-sm text-slate-400">Sin mensajes. Pregunta, aclara o pega una captura (Ctrl+V) aquí.</li>
            )}
            {comentarios.map((c) => {
              const autor = c.miembro_id ? miembroPorId.get(c.miembro_id) : null;
              const mio = c.miembro_id === yo.id;
              const enEdicion = editMsg?.id === c.id;
              return (
                <li key={c.id} className="group flex gap-2">
                  <Avatar nombre={autor?.nombre ?? "?"} foto={autor?.foto_url} tam={24} />
                  <div className="min-w-0 flex-1 rounded-lg bg-slate-50 px-3 py-1.5">
                    <div className="flex items-center gap-1 text-xs text-slate-500">
                      <span className="min-w-0 flex-1">
                        <b className="text-slate-700">{autor?.nombre ?? "—"}</b> · {formatoFechaHora(c.created_at)}
                        {c.editado_at && <span className="text-slate-400"> · editado</span>}
                      </span>
                      {!enEdicion && mio && (
                        <button
                          title="Editar mensaje"
                          onClick={() => setEditMsg({ id: c.id, texto: c.texto })}
                          className="rounded p-1 text-slate-400 opacity-0 transition group-hover:opacity-100 hover:bg-slate-200 hover:text-slate-700"
                        >
                          <Pencil size={13} />
                        </button>
                      )}
                      {!enEdicion && (mio || esAdmin) && (
                        <button
                          title="Borrar mensaje"
                          onClick={() => borrarMensaje(c)}
                          className="rounded p-1 text-slate-400 opacity-0 transition group-hover:opacity-100 hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 size={13} />
                        </button>
                      )}
                    </div>
                    {(c.adjuntos ?? []).some((a) => esImagen(a.mime)) && (
                      <div className="my-1.5 flex flex-col gap-1.5">
                        {c.adjuntos
                          .filter((a) => esImagen(a.mime))
                          .map((a) =>
                            urls[a.ruta] ? (
                              <button key={a.ruta} onClick={() => setVisor(urls[a.ruta]!)} title={a.nombre} className="block text-left">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={urls[a.ruta]}
                                  alt={a.nombre}
                                  className="max-h-80 max-w-full cursor-zoom-in rounded-lg border border-slate-200 bg-white object-contain"
                                />
                              </button>
                            ) : (
                              <div key={a.ruta} className="flex h-32 items-center justify-center rounded-lg bg-white">
                                <Loader2 size={18} className="animate-spin text-slate-400" />
                              </div>
                            ),
                          )}
                      </div>
                    )}
                    {(c.adjuntos ?? [])
                      .filter((a) => !esImagen(a.mime))
                      .map((a) => (
                        <a
                          key={a.ruta}
                          href={urls[a.ruta]}
                          target="_blank"
                          rel="noreferrer"
                          className="my-1 flex items-center gap-2 rounded-lg bg-white px-2 py-1.5 text-sm hover:bg-slate-100"
                        >
                          <FileText size={15} className="shrink-0 text-slate-500" />
                          <span className="min-w-0 flex-1 truncate">{a.nombre}</span>
                        </a>
                      ))}
                    {enEdicion ? (
                      <div className="mt-1">
                        <textarea
                          autoFocus
                          rows={Math.min(8, Math.max(2, editMsg.texto.split("\n").length))}
                          value={editMsg.texto}
                          onChange={(e) => setEditMsg({ id: c.id, texto: e.target.value })}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                              e.preventDefault();
                              guardarMensaje();
                            }
                            if (e.key === "Escape") setEditMsg(null);
                          }}
                          className="campo resize-y bg-white"
                        />
                        <div className="mt-1 flex justify-end gap-2 text-xs">
                          <button onClick={() => setEditMsg(null)} className="rounded px-2 py-1 text-slate-500 hover:bg-slate-200">
                            Cancelar
                          </button>
                          <button onClick={guardarMensaje} className="rounded bg-marca-600 px-2 py-1 font-medium text-white hover:bg-marca-700">
                            Guardar
                          </button>
                        </div>
                      </div>
                    ) : (
                      c.texto &&
                      (esUrlGif(c.texto) ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={c.texto.trim()}
                          alt="GIF"
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          className="my-1 max-h-48 max-w-full rounded-lg"
                        />
                      ) : (
                        <TextoMensaje
                          texto={c.texto}
                          mencionados={(c.menciones ?? []).map((id) => miembroPorId.get(id)).filter(Boolean) as Miembro[]}
                        />
                      ))
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
          {pendientes.length > 0 && (
            <div className="mb-2 flex flex-wrap gap-2">
              {pendientes.map((p, i) => (
                <div key={i} className="relative">
                  {p.vista ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={p.vista} alt={p.archivo.name} className="h-16 w-16 rounded-md border border-slate-200 object-cover" />
                  ) : (
                    <div className="flex h-16 w-28 flex-col justify-center rounded-md border border-slate-200 bg-slate-50 px-2 text-xs">
                      <FileText size={14} className="mb-1 text-slate-500" />
                      <span className="truncate">{p.archivo.name}</span>
                    </div>
                  )}
                  <button
                    onClick={() => quitarPendiente(i)}
                    className="absolute -top-1.5 -right-1.5 rounded-full bg-slate-700 p-0.5 text-white hover:bg-red-600"
                    title="Quitar"
                  >
                    <X size={11} />
                  </button>
                </div>
              ))}
            </div>
          )}
          <div className="relative flex items-end gap-2">
            {selector === "emoji" && (
              <EmojiPicker className="absolute bottom-full left-0 mb-1" onElegir={insertarEmoji} onCerrar={() => setSelector(null)} />
            )}
            {selector === "gif" && (
              <GifPicker className="absolute bottom-full left-0 mb-1" onElegir={enviarGif} onCerrar={() => setSelector(null)} />
            )}
            {mencion.lista}
            <button
              title="Adjuntar captura o archivo"
              onClick={() => archivoRef.current?.click()}
              className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
            >
              <Paperclip size={18} />
            </button>
            <button
              type="button"
              title="Emojis"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setSelector((s) => (s === "emoji" ? null : "emoji"))}
              className={clsx("rounded-lg p-2 hover:bg-slate-100", selector === "emoji" ? "text-marca-700" : "text-slate-500")}
            >
              <Smile size={18} />
            </button>
            <button
              type="button"
              title="GIFs"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setSelector((s) => (s === "gif" ? null : "gif"))}
              className={clsx(
                "mb-2 rounded-md border px-1 text-[10px] leading-4 font-bold hover:bg-slate-100",
                selector === "gif" ? "border-marca-500 text-marca-700" : "border-slate-400 text-slate-500",
              )}
            >
              GIF
            </button>
            <input
              ref={archivoRef}
              type="file"
              multiple
              hidden
              onChange={(e) => {
                if (e.target.files?.length) agregarArchivos(e.target.files);
                e.target.value = "";
              }}
            />
            <textarea
              ref={textoRef}
              rows={Math.min(6, Math.max(1, texto.split("\n").length))}
              onPaste={(e) => {
                if (e.clipboardData.files.length) {
                  e.preventDefault();
                  agregarArchivos(e.clipboardData.files);
                }
              }}
              value={texto}
              onChange={(e) => {
                setTexto(e.target.value);
                mencion.detectar(e.target.value);
              }}
              onClick={() => mencion.detectar()}
              onBlur={() => setTimeout(mencion.cerrar, 150)}
              onKeyUp={(e) => e.key.startsWith("Arrow") && e.key !== "ArrowUp" && e.key !== "ArrowDown" && mencion.detectar()}
              onKeyDown={(e) => {
                if (mencion.teclas(e)) return;
                // Enter = nueva línea; Ctrl/Cmd+Enter envía (igual que en las tareas).
                if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  comentar();
                }
              }}
              placeholder="Escribe un mensaje… · @ para mencionar · pega capturas con Ctrl+V"
              className="campo resize-none"
            />
            <button onClick={comentar} disabled={(!texto.trim() && pendientes.length === 0) || enviando} className="btn-primario">
              {enviando ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
            </button>
          </div>
          <p className="mt-1 text-[11px] text-slate-400">Ctrl+Enter envía · Enter nueva línea · @ menciona · arrastra o pega capturas · 😊 emojis · GIF</p>
        </div>
      </aside>

      {visor && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/80 p-6" onClick={() => setVisor(null)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={visor} alt="Captura" className="max-h-full max-w-full rounded-lg shadow-2xl" onClick={(e) => e.stopPropagation()} />
          <a
            href={visor}
            target="_blank"
            rel="noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="absolute top-4 right-16 rounded-full bg-white/90 p-2 text-slate-700 hover:bg-white"
            title="Abrir original"
          >
            <ExternalLink size={18} />
          </a>
          <button className="absolute top-4 right-4 rounded-full bg-white/90 p-2 text-slate-700 hover:bg-white" title="Cerrar (Esc)">
            <X size={18} />
          </button>
        </div>
      )}
    </>
  );
}
