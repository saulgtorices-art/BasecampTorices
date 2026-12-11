"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode, type Ref } from "react";
import clsx from "clsx";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  ChevronDown,
  Indent,
  Italic,
  Link2,
  List,
  ListOrdered,
  Outdent,
  Quote,
  RemoveFormatting,
  Smile,
  Strikethrough,
  Table,
  Type,
  Underline,
} from "lucide-react";
import Avatar from "@/components/ui/Avatar";
import EmojiPicker from "@/components/ui/EmojiPicker";
import GifPicker, { type Gif } from "@/components/ui/GifPicker";
import { CLASES_RICO, esUrlGif, limpiarHtml } from "@/lib/htmlSeguro";
import type { Miembro } from "@/types/db";

export interface EditorRicoApi {
  /** HTML limpio y texto plano (para menciones, avisos y vistas previas). */
  obtener: () => { html: string; texto: string };
  limpiar: () => void;
  enfocar: () => void;
  /** Espera a que terminen de subirse las capturas pegadas. */
  esperarSubidas: () => Promise<void>;
}

const esImagen = (f: File) => f.type.startsWith("image/");

const FUENTES = [
  ["Sans Serif", "Arial, Helvetica, sans-serif"],
  ["Serif", "Georgia, 'Times New Roman', serif"],
  ["Ancho fijo", "'Courier New', monospace"],
  ["Ancha", "'Arial Black', sans-serif"],
  ["Estrecha", "'Arial Narrow', sans-serif"],
  ["Comic Sans MS", "'Comic Sans MS', cursive"],
  ["Garamond", "Garamond, serif"],
  ["Tahoma", "Tahoma, sans-serif"],
  ["Trebuchet MS", "'Trebuchet MS', sans-serif"],
  ["Verdana", "Verdana, sans-serif"],
] as const;

const TAMANOS = [
  ["Pequeño", "2", "text-xs"],
  ["Normal", "3", "text-sm"],
  ["Grande", "5", "text-lg"],
  ["Enorme", "6", "text-2xl"],
] as const;

const COLORES = [
  "#000000", "#444444", "#666666", "#999999", "#cccccc", "#eeeeee", "#f3f3f3", "#ffffff",
  "#ff0000", "#ff9900", "#ffff00", "#00ff00", "#00ffff", "#4a86e8", "#0000ff", "#9900ff",
  "#e06666", "#f6b26b", "#ffd966", "#93c47d", "#76a5af", "#6fa8dc", "#8e7cc3", "#c27ba0",
  "#990000", "#b45f06", "#bf9000", "#38761d", "#134f5c", "#0b5394", "#351c75", "#741b47",
];

const sinAcentos = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

function leerPreferencia() {
  try {
    return localStorage.getItem("editor-rico-barra") !== "0";
  } catch {
    return true;
  }
}

function BotonBarra({
  titulo,
  activo,
  onClick,
  children,
}: {
  titulo: string;
  activo?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      title={titulo}
      onMouseDown={(e) => {
        e.preventDefault(); // no perder la selección del editor
        onClick();
      }}
      className={clsx(
        "flex h-7 min-w-7 items-center justify-center gap-0.5 rounded px-1 text-slate-600 hover:bg-slate-200",
        activo && "bg-slate-200 text-slate-900",
      )}
    >
      {children}
    </button>
  );
}

function Separador() {
  return <span className="mx-0.5 h-5 w-px bg-slate-300" />;
}

export default function EditorRico({
  ref,
  miembros = [],
  placeholder,
  onEnviar,
  onArchivos,
  onImagen,
  onCambio,
  accionesIzquierda,
  accionesDerecha,
}: {
  ref?: Ref<EditorRicoApi>;
  miembros?: Miembro[];
  placeholder?: string;
  onEnviar?: () => void;
  onArchivos?: (archivos: FileList | File[]) => void;
  /** Si existe, las imágenes pegadas o arrastradas al texto se suben y quedan dentro del mensaje. Devuelve la ruta en Storage. */
  onImagen?: (archivo: File) => Promise<string | null>;
  onCambio?: (vacio: boolean) => void;
  accionesIzquierda?: ReactNode;
  accionesDerecha?: ReactNode;
}) {
  const editor = useRef<HTMLDivElement>(null);
  const [vacio, setVacio] = useState(true);
  const [barra, setBarra] = useState(true);
  const [menu, setMenu] = useState<null | "fuente" | "tamano" | "color" | "alinear" | "tabla">(null);
  const [tablaHover, setTablaHover] = useState<[number, number]>([0, 0]);
  const [selector, setSelector] = useState<null | "emoji" | "gif">(null);
  const seleccionGuardada = useRef<Range | null>(null);
  const subidas = useRef(new Set<Promise<unknown>>());
  const [estado, setEstado] = useState<Record<string, boolean>>({});
  const [busqueda, setBusqueda] = useState<string | null>(null);
  const [indice, setIndice] = useState(0);
  const posMencion = useRef<{ nodo: Text; fin: number } | null>(null);

  useEffect(() => setBarra(leerPreferencia()), []);

  // API para el componente padre
  useEffect(() => {
    if (!ref) return;
    const api: EditorRicoApi = {
      obtener: () => {
        const el = editor.current;
        if (!el) return { html: "", texto: "" };
        let texto = el.innerText.replace(/\u00a0/g, " ").replace(/\n{3,}/g, "\n\n").trim();
        const conGif = !!el.querySelector("img");
        if (!texto && conGif) texto = el.querySelector("img.captura") ? "📷 Captura" : "GIF"; // para avisos y vistas previas
        return { html: texto ? limpiarHtml(el.innerHTML) : "", texto };
      },
      limpiar: () => {
        if (editor.current) editor.current.innerHTML = "";
        setVacio(true);
        onCambio?.(true);
        setBusqueda(null);
      },
      enfocar: () => editor.current?.focus(),
      esperarSubidas: async () => {
        while (subidas.current.size) await Promise.allSettled(Array.from(subidas.current));
      },
    };
    if (typeof ref === "function") ref(api);
    else ref.current = api;
  }, [ref, onCambio]);

  // Estado de los botones (negrita activa, etc.) según la selección
  useEffect(() => {
    const leer = () => {
      const el = editor.current;
      const sel = document.getSelection();
      if (!el || !sel?.anchorNode || !el.contains(sel.anchorNode)) return;
      const q = (c: string) => {
        try {
          return document.queryCommandState(c);
        } catch {
          return false;
        }
      };
      setEstado({
        bold: q("bold"),
        italic: q("italic"),
        underline: q("underline"),
        strikeThrough: q("strikeThrough"),
        insertOrderedList: q("insertOrderedList"),
        insertUnorderedList: q("insertUnorderedList"),
      });
    };
    document.addEventListener("selectionchange", leer);
    return () => document.removeEventListener("selectionchange", leer);
  }, []);

  const candidatos = useMemo(() => {
    if (busqueda === null) return [];
    const q = sinAcentos(busqueda);
    return miembros.filter((m) => m.activo && sinAcentos(m.nombre).includes(q)).slice(0, 6);
  }, [busqueda, miembros]);

  function cmd(comando: string, valor?: string) {
    editor.current?.focus();
    try {
      document.execCommand("styleWithCSS", false, "true");
    } catch {}
    document.execCommand(comando, false, valor);
    setMenu(null);
    revisar();
  }

  function revisar() {
    const el = editor.current;
    if (!el) return;
    const v = !el.innerText.trim() && !el.querySelector("li, img");
    setVacio(v);
    onCambio?.(v);
  }

  function detectarMencion() {
    const sel = document.getSelection();
    const nodo = sel?.anchorNode;
    if (!sel || !nodo || nodo.nodeType !== Node.TEXT_NODE || !sel.isCollapsed) {
      setBusqueda(null);
      return;
    }
    const antes = (nodo.textContent ?? "").slice(0, sel.anchorOffset);
    const m = /(?:^|\s)@([^\s@]{0,30})$/.exec(antes);
    posMencion.current = m ? { nodo: nodo as Text, fin: sel.anchorOffset } : null;
    setBusqueda(m ? m[1]! : null);
    setIndice(0);
  }

  function elegirMencion(m: Miembro) {
    const pos = posMencion.current;
    const sel = document.getSelection();
    if (!pos || !sel || busqueda === null) return;
    const r = document.createRange();
    r.setStart(pos.nodo, Math.max(0, pos.fin - busqueda.length - 1));
    r.setEnd(pos.nodo, pos.fin);
    sel.removeAllRanges();
    sel.addRange(r);
    document.execCommand("insertText", false, `@${m.nombre}\u00a0`);
    setBusqueda(null);
    revisar();
  }

  function insertarLink() {
    const sel = document.getSelection();
    const guardado = sel && sel.rangeCount ? sel.getRangeAt(0).cloneRange() : null;
    const url = window.prompt("Dirección del enlace (https://…)");
    if (!url) return;
    const href = /^(https?:|mailto:)/i.test(url.trim()) ? url.trim() : `https://${url.trim()}`;
    editor.current?.focus();
    if (guardado && sel) {
      sel.removeAllRanges();
      sel.addRange(guardado);
    }
    if (!sel || sel.isCollapsed) cmd("insertHTML", `<a href="${href.replace(/"/g, "%22")}">${href.replace(/</g, "&lt;")}</a>&nbsp;`);
    else cmd("createLink", href);
  }

  function insertarTabla(filas: number, columnas: number) {
    const celda = (tag: string) => `<${tag}><br></${tag}>`;
    const fila = (tag: string) => `<tr>${Array.from({ length: columnas }, () => celda(tag)).join("")}</tr>`;
    const html =
      `<table><thead>${fila("th")}</thead><tbody>${Array.from({ length: Math.max(1, filas - 1) }, () => fila("td")).join("")}</tbody></table><div><br></div>`;
    cmd("insertHTML", html);
  }

  /** Celda (td/th) donde está el cursor, si lo está dentro de una tabla del editor. */
  function celdaActual() {
    const nodo = document.getSelection()?.anchorNode;
    const el = nodo && (nodo.nodeType === 1 ? (nodo as Element) : nodo.parentElement);
    const c = el?.closest("td,th") as HTMLTableCellElement | null;
    return c && editor.current?.contains(c) ? c : null;
  }

  function ponerCursorEn(c: Element) {
    const r = document.createRange();
    r.selectNodeContents(c);
    r.collapse(false);
    const sel = document.getSelection();
    sel?.removeAllRanges();
    sel?.addRange(r);
  }

  function guardarSeleccion() {
    const sel = document.getSelection();
    const r = sel && sel.rangeCount ? sel.getRangeAt(0) : null;
    seleccionGuardada.current = r && editor.current?.contains(r.commonAncestorContainer) ? r.cloneRange() : null;
  }

  /** Vuelve a poner el cursor donde estaba (o al final) antes de insertar. */
  function restaurarSeleccion() {
    const el = editor.current;
    if (!el) return;
    el.focus();
    const sel = document.getSelection();
    let r = seleccionGuardada.current;
    if (!r) {
      r = document.createRange();
      r.selectNodeContents(el);
      r.collapse(false);
    }
    sel?.removeAllRanges();
    sel?.addRange(r);
  }

  /** Pega/arrastra archivos: las imágenes van dentro del texto (si hay onImagen); lo demás, como adjunto. */
  function recibirArchivos(lista: FileList | File[]) {
    const archivos = Array.from(lista);
    const imagenes = onImagen ? archivos.filter(esImagen) : [];
    const otros = archivos.filter((f) => !imagenes.includes(f));
    if (otros.length) onArchivos?.(otros);
    for (const archivo of imagenes) insertarCaptura(archivo);
  }

  function insertarCaptura(archivo: File) {
    if (!onImagen) return;
    const tmp = `subiendo-${crypto.randomUUID()}`;
    const vista = URL.createObjectURL(archivo);
    const alt = archivo.name.replace(/[<>"&]/g, "").slice(0, 120) || "Captura";
    document.execCommand("insertHTML", false, `<img src="${vista}" alt="${alt}" class="captura opacity-50" data-tmp="${tmp}"><br>`);
    revisar();
    const p = onImagen(archivo)
      .then((ruta) => {
        const img = editor.current?.querySelector(`img[data-tmp="${tmp}"]`);
        if (!img) return;
        if (ruta) {
          img.setAttribute("data-ruta", ruta);
          img.removeAttribute("data-tmp");
          img.classList.remove("opacity-50");
        } else {
          img.remove();
          revisar();
        }
      })
      .finally(() => subidas.current.delete(p));
    subidas.current.add(p);
  }

  function insertarEmoji(e: string) {
    restaurarSeleccion();
    document.execCommand("insertText", false, e);
    guardarSeleccion();
    revisar();
  }

  function insertarGif(g: Gif) {
    setSelector(null);
    if (!esUrlGif(g.url)) return;
    restaurarSeleccion();
    const alt = g.alt.replace(/[<>"&]/g, "");
    document.execCommand("insertHTML", false, `<img src="${g.url}" alt="${alt}" class="gif"><br>`);
    revisar();
  }

  function abrirSelector(cual: "emoji" | "gif") {
    guardarSeleccion();
    setMenu(null);
    setSelector((s) => (s === cual ? null : cual));
  }

  function alternarCita() {
    const sel = document.getSelection();
    const dentro = sel?.anchorNode && (sel.anchorNode.parentElement ?? (sel.anchorNode as Element))?.closest?.("blockquote");
    cmd("formatBlock", dentro ? "div" : "blockquote");
  }

  function alternarBarra() {
    setBarra((b) => {
      try {
        localStorage.setItem("editor-rico-barra", b ? "0" : "1");
      } catch {}
      return !b;
    });
  }

  const popover = "absolute bottom-full z-30 mb-1 rounded-lg border border-slate-200 bg-white p-1 shadow-lg";

  return (
    <div className="relative rounded-xl border border-slate-300 focus-within:border-marca-500 focus-within:ring-2 focus-within:ring-marca-100">
      {candidatos.length > 0 && (
        <ul className="absolute bottom-full left-0 z-30 mb-1 w-64 overflow-hidden rounded-lg border border-slate-200 bg-white py-1 shadow-lg">
          {candidatos.map((m, i) => (
            <li key={m.id}>
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  elegirMencion(m);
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
      )}

      <div className="relative">
        {vacio && placeholder && (
          <div className="pointer-events-none absolute top-2 left-3 text-sm text-slate-400">{placeholder}</div>
        )}
        <div
          ref={editor}
          contentEditable
          suppressContentEditableWarning
          role="textbox"
          aria-multiline="true"
          aria-label={placeholder ?? "Mensaje"}
          onInput={() => {
            revisar();
            detectarMencion();
          }}
          onKeyUp={(e) => {
            if (e.key.startsWith("Arrow") && !candidatos.length) detectarMencion();
          }}
          onClick={() => setMenu(null)}
          data-editor-rico=""
          onDrop={(e) => {
            if (!e.dataTransfer.files.length) return;
            e.preventDefault();
            // Pone el cursor donde se soltó el archivo
            const d = document as Document & { caretRangeFromPoint?: (x: number, y: number) => Range | null };
            const r = d.caretRangeFromPoint?.(e.clientX, e.clientY);
            if (r && editor.current?.contains(r.startContainer)) {
              const sel = document.getSelection();
              sel?.removeAllRanges();
              sel?.addRange(r);
            } else editor.current?.focus();
            recibirArchivos(e.dataTransfer.files);
          }}
          onBlur={() => setTimeout(() => setBusqueda(null), 150)}
          onPaste={(e) => {
            const cd = e.clipboardData;
            if (cd.files.length) {
              e.preventDefault();
              recibirArchivos(cd.files);
              return;
            }
            const html = cd.getData("text/html");
            if (html) {
              e.preventDefault();
              document.execCommand("insertHTML", false, limpiarHtml(html));
              revisar();
            }
          }}
          onKeyDown={(e) => {
            if (candidatos.length) {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setIndice((i) => (i + 1) % candidatos.length);
                return;
              }
              if (e.key === "ArrowUp") {
                e.preventDefault();
                setIndice((i) => (i - 1 + candidatos.length) % candidatos.length);
                return;
              }
              if (e.key === "Enter" || e.key === "Tab") {
                e.preventDefault();
                elegirMencion(candidatos[indice]!);
                return;
              }
              if (e.key === "Escape") {
                e.preventDefault();
                setBusqueda(null);
                return;
              }
            }
            const mod = e.ctrlKey || e.metaKey;
            if (mod && e.key.toLowerCase() === "k") {
              e.preventDefault();
              insertarLink();
              return;
            }
            // Enter = salto de línea (comportamiento normal). Ctrl/Cmd+Enter envía.
            if (e.key === "Enter" && mod && !e.nativeEvent.isComposing) {
              e.preventDefault();
              onEnviar?.();
              return;
            }
            // Tab dentro de una tabla: siguiente celda (Shift+Tab, la anterior); en la última agrega fila.
            if (e.key === "Tab") {
              const c = celdaActual();
              if (!c) return;
              e.preventDefault();
              const tabla = c.closest("table")!;
              const celdas = Array.from(tabla.querySelectorAll("th,td"));
              const i = celdas.indexOf(c);
              if (e.shiftKey) {
                if (i > 0) ponerCursorEn(celdas[i - 1]!);
                return;
              }
              if (i < celdas.length - 1) {
                ponerCursorEn(celdas[i + 1]!);
                return;
              }
              const filaActual = c.closest("tr")!;
              const nueva = document.createElement("tr");
              for (let k = 0; k < filaActual.children.length; k++) {
                const td = document.createElement("td");
                td.appendChild(document.createElement("br"));
                nueva.appendChild(td);
              }
              (tabla.tBodies[0] ?? tabla).appendChild(nueva);
              ponerCursorEn(nueva.firstElementChild!);
              revisar();
            }
          }}
          className={clsx(
            "max-h-56 min-h-10 overflow-y-auto px-3 py-2 text-sm break-words outline-none",
            CLASES_RICO,
          )}
        />
      </div>

      {barra && (
        <div className="mx-1.5 mb-1 flex flex-wrap items-center gap-0.5 rounded-full bg-slate-100 px-2 py-0.5">
          <div className="relative">
            <BotonBarra titulo="Fuente" onClick={() => setMenu(menu === "fuente" ? null : "fuente")}>
              <span className="text-xs">Fuente</span> <ChevronDown size={12} />
            </BotonBarra>
            {menu === "fuente" && (
              <div className={clsx(popover, "left-0 w-44")}>
                {FUENTES.map(([nombre, familia]) => (
                  <button
                    key={nombre}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      cmd("fontName", familia);
                    }}
                    className="block w-full rounded px-2 py-1 text-left text-sm hover:bg-slate-100"
                    style={{ fontFamily: familia }}
                  >
                    {nombre}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="relative">
            <BotonBarra titulo="Tamaño" onClick={() => setMenu(menu === "tamano" ? null : "tamano")}>
              <Type size={15} /> <ChevronDown size={12} />
            </BotonBarra>
            {menu === "tamano" && (
              <div className={clsx(popover, "left-0 w-32")}>
                {TAMANOS.map(([nombre, valor, clase]) => (
                  <button
                    key={nombre}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      cmd("fontSize", valor);
                    }}
                    className={clsx("block w-full rounded px-2 py-1 text-left hover:bg-slate-100", clase)}
                  >
                    {nombre}
                  </button>
                ))}
              </div>
            )}
          </div>
          <Separador />
          <BotonBarra titulo="Negrita (Ctrl+B)" activo={estado.bold} onClick={() => cmd("bold")}>
            <Bold size={15} />
          </BotonBarra>
          <BotonBarra titulo="Cursiva (Ctrl+I)" activo={estado.italic} onClick={() => cmd("italic")}>
            <Italic size={15} />
          </BotonBarra>
          <BotonBarra titulo="Subrayado (Ctrl+U)" activo={estado.underline} onClick={() => cmd("underline")}>
            <Underline size={15} />
          </BotonBarra>
          <div className="relative">
            <BotonBarra titulo="Color del texto" onClick={() => setMenu(menu === "color" ? null : "color")}>
              <span className="text-sm font-semibold underline decoration-red-500 decoration-2 underline-offset-2">A</span>
              <ChevronDown size={12} />
            </BotonBarra>
            {menu === "color" && (
              <div className={clsx(popover, "left-0 flex gap-3 p-2")}>
                {(
                  [
                    ["Color de fondo", "hiliteColor"],
                    ["Color del texto", "foreColor"],
                  ] as const
                ).map(([titulo, comando]) => (
                  <div key={comando}>
                    <div className="mb-1 text-[11px] font-medium text-slate-500">{titulo}</div>
                    <div className="grid grid-cols-8 gap-0.5">
                      {COLORES.map((c) => (
                        <button
                          key={c}
                          type="button"
                          title={c}
                          onMouseDown={(e) => {
                            e.preventDefault();
                            cmd(comando, c);
                          }}
                          className="h-4 w-4 rounded-sm border border-slate-200 hover:scale-125"
                          style={{ background: c }}
                        />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
          <Separador />
          <div className="relative">
            <BotonBarra titulo="Alinear" onClick={() => setMenu(menu === "alinear" ? null : "alinear")}>
              <AlignLeft size={15} /> <ChevronDown size={12} />
            </BotonBarra>
            {menu === "alinear" && (
              <div className={clsx(popover, "left-0 flex gap-0.5")}>
                <BotonBarra titulo="Alinear a la izquierda" onClick={() => cmd("justifyLeft")}>
                  <AlignLeft size={15} />
                </BotonBarra>
                <BotonBarra titulo="Centrar" onClick={() => cmd("justifyCenter")}>
                  <AlignCenter size={15} />
                </BotonBarra>
                <BotonBarra titulo="Alinear a la derecha" onClick={() => cmd("justifyRight")}>
                  <AlignRight size={15} />
                </BotonBarra>
              </div>
            )}
          </div>
          <BotonBarra titulo="Lista numerada" activo={estado.insertOrderedList} onClick={() => cmd("insertOrderedList")}>
            <ListOrdered size={15} />
          </BotonBarra>
          <BotonBarra titulo="Lista con viñetas" activo={estado.insertUnorderedList} onClick={() => cmd("insertUnorderedList")}>
            <List size={15} />
          </BotonBarra>
          <BotonBarra titulo="Reducir sangría" onClick={() => cmd("outdent")}>
            <Outdent size={15} />
          </BotonBarra>
          <BotonBarra titulo="Aumentar sangría" onClick={() => cmd("indent")}>
            <Indent size={15} />
          </BotonBarra>
          <BotonBarra titulo="Cita" onClick={alternarCita}>
            <Quote size={15} />
          </BotonBarra>
          <div className="relative">
            <BotonBarra titulo="Insertar tabla" onClick={() => setMenu(menu === "tabla" ? null : "tabla")}>
              <Table size={15} /> <ChevronDown size={12} />
            </BotonBarra>
            {menu === "tabla" && (
              <div className={clsx(popover, "right-0 p-2")} onMouseLeave={() => setTablaHover([0, 0])}>
                <div className="mb-1 text-[11px] font-medium text-slate-500">
                  {tablaHover[0] ? `${tablaHover[0]} × ${tablaHover[1]} (filas × columnas)` : "Elige el tamaño"}
                </div>
                <div className="grid grid-cols-6 gap-0.5">
                  {Array.from({ length: 36 }, (_, n) => {
                    const f = Math.floor(n / 6) + 1;
                    const c = (n % 6) + 1;
                    const dentro = f <= tablaHover[0] && c <= tablaHover[1];
                    return (
                      <button
                        key={n}
                        type="button"
                        onMouseEnter={() => setTablaHover([f, c])}
                        onMouseDown={(e) => {
                          e.preventDefault();
                          insertarTabla(f, c);
                        }}
                        className={clsx(
                          "h-4 w-4 rounded-sm border",
                          dentro ? "border-marca-500 bg-marca-100" : "border-slate-300 bg-white",
                        )}
                      />
                    );
                  })}
                </div>
                <p className="mt-1 text-[10px] text-slate-400">Tab: siguiente celda · en la última, agrega fila</p>
              </div>
            )}
          </div>
          <Separador />
          <BotonBarra titulo="Tachado" activo={estado.strikeThrough} onClick={() => cmd("strikeThrough")}>
            <Strikethrough size={15} />
          </BotonBarra>
          <BotonBarra titulo="Insertar enlace (Ctrl+K)" onClick={insertarLink}>
            <Link2 size={15} />
          </BotonBarra>
          <BotonBarra titulo="Quitar formato" onClick={() => cmd("removeFormat")}>
            <RemoveFormatting size={15} />
          </BotonBarra>
        </div>
      )}

      <div className="relative flex items-center gap-1 px-1.5 pb-1.5">
        {selector === "emoji" && (
          <EmojiPicker className="absolute bottom-full left-1 mb-1" onElegir={insertarEmoji} onCerrar={() => setSelector(null)} />
        )}
        {selector === "gif" && (
          <GifPicker className="absolute bottom-full left-1 mb-1" onElegir={insertarGif} onCerrar={() => setSelector(null)} />
        )}
        {accionesIzquierda}
        <button
          type="button"
          title={barra ? "Ocultar opciones de formato" : "Opciones de formato"}
          onMouseDown={(e) => {
            e.preventDefault();
            alternarBarra();
          }}
          className={clsx(
            "rounded-lg px-2 py-1.5 text-sm font-semibold",
            barra ? "bg-marca-50 text-marca-700" : "text-slate-500 hover:bg-slate-100",
          )}
        >
          Aa
        </button>
        <button
          type="button"
          title="Emojis"
          onMouseDown={(e) => {
            e.preventDefault();
            abrirSelector("emoji");
          }}
          className={clsx("rounded-lg p-1.5 hover:bg-slate-100", selector === "emoji" ? "text-marca-700" : "text-slate-500")}
        >
          <Smile size={18} />
        </button>
        <button
          type="button"
          title="GIFs"
          onMouseDown={(e) => {
            e.preventDefault();
            abrirSelector("gif");
          }}
          className={clsx(
            "rounded-md border px-1 text-[10px] leading-4 font-bold hover:bg-slate-100",
            selector === "gif" ? "border-marca-500 text-marca-700" : "border-slate-400 text-slate-500",
          )}
        >
          GIF
        </button>
        <div className="flex-1" />
        {accionesDerecha}
      </div>
    </div>
  );
}
