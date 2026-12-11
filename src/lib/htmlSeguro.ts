/**
 * HTML de comentarios con formato: limpieza (lista blanca) y decorado de
 * @menciones / links al mostrarlo. Solo corre en el navegador (DOMParser).
 */

/** Solo se aceptan imágenes que sean GIFs servidos por GIPHY (https, sin datos raros en la URL). */
const URL_GIF = /^https:\/\/(media\d?\.giphy\.com|i\.giphy\.com)\/[A-Za-z0-9/_.-]+(\?[A-Za-z0-9=&_.%-]*)?$/;
export const esUrlGif = (url: string) => URL_GIF.test(url.trim());

/** Capturas pegadas dentro del mensaje: se guardan solo por su ruta en Storage (<id>/comentarios/<archivo>). */
const RUTA_CAPTURA = /^[0-9a-f-]{36}\/comentarios\/[A-Za-z0-9._-]{1,200}$/;
export const esRutaCaptura = (ruta: string) => RUTA_CAPTURA.test(ruta);
/** Rutas de las capturas que van dentro de un HTML de mensaje. */
export function rutasCapturas(html: string): string[] {
  return Array.from(html.matchAll(/data-ruta="([^"]+)"/g), (m) => m[1]!).filter(esRutaCaptura);
}

const ETIQUETAS = new Set([
  "B", "STRONG", "I", "EM", "U", "S", "STRIKE", "DEL", "BR", "P", "DIV", "SPAN", "FONT",
  "UL", "OL", "LI", "BLOCKQUOTE", "A", "H1", "H2", "H3", "H4", "CODE", "PRE", "HR",
  "TABLE", "THEAD", "TBODY", "TFOOT", "TR", "TH", "TD", "CAPTION", "COLGROUP", "COL",
]);
const TABLA = new Set(["TH", "TD", "COL", "COLGROUP"]);
// Se quitan con todo y contenido.
const PELIGROSAS = new Set([
  "SCRIPT", "STYLE", "IFRAME", "OBJECT", "EMBED", "TEMPLATE", "NOSCRIPT", "SVG", "MATH",
  "VIDEO", "AUDIO", "CANVAS", "FORM", "INPUT", "BUTTON", "SELECT", "TEXTAREA", "LINK", "META", "HEAD", "TITLE",
]);
const ESTILOS = new Set([
  "color", "background-color", "font-family", "font-size", "text-align", "margin-left",
  "padding-left", "font-weight", "font-style", "text-decoration", "text-decoration-line",
]);

function limpiarNodo(padre: Element) {
  for (const hijo of Array.from(padre.childNodes)) {
    if (hijo.nodeType === Node.TEXT_NODE) continue;
    if (hijo.nodeType !== Node.ELEMENT_NODE) {
      hijo.remove();
      continue;
    }
    const el = hijo as HTMLElement;
    if (PELIGROSAS.has(el.tagName)) {
      el.remove();
      continue;
    }
    if (el.tagName === "IMG") {
      const ruta = el.getAttribute("data-ruta") ?? "";
      if (esRutaCaptura(ruta)) {
        // La URL firmada caduca: solo se guarda la ruta y la imagen se firma al mostrarla.
        const altC = (el.getAttribute("alt") ?? "Captura").slice(0, 120);
        for (const at of Array.from(el.attributes)) el.removeAttribute(at.name);
        el.setAttribute("data-ruta", ruta);
        el.setAttribute("alt", altC);
        el.setAttribute("class", "captura");
        continue;
      }
      const src = el.getAttribute("src") ?? "";
      if (!esUrlGif(src)) {
        el.remove();
        continue;
      }
      const alt = (el.getAttribute("alt") ?? "GIF").slice(0, 120);
      for (const at of Array.from(el.attributes)) el.removeAttribute(at.name);
      el.setAttribute("src", src.trim());
      el.setAttribute("alt", alt);
      el.setAttribute("loading", "lazy");
      el.setAttribute("referrerpolicy", "no-referrer");
      el.setAttribute("class", "gif");
      continue;
    }
    limpiarNodo(el);
    if (!ETIQUETAS.has(el.tagName)) {
      el.replaceWith(...Array.from(el.childNodes));
      continue;
    }
    for (const at of Array.from(el.attributes)) {
      const nombre = at.name.toLowerCase();
      if (nombre === "style") continue;
      if (el.tagName === "A" && nombre === "href" && /^(https?:|mailto:)/i.test(at.value.trim())) continue;
      if (el.tagName === "FONT" && (nombre === "color" || nombre === "face" || nombre === "size")) continue;
      if (TABLA.has(el.tagName) && (nombre === "colspan" || nombre === "rowspan" || nombre === "span") && /^\d{1,2}$/.test(at.value)) continue;
      el.removeAttribute(at.name);
    }
    const estilo = el.getAttribute("style");
    if (estilo !== null) {
      const ok = estilo
        .split(";")
        .map((d) => d.trim())
        .filter((d) => {
          const i = d.indexOf(":");
          if (i < 1) return false;
          const prop = d.slice(0, i).trim().toLowerCase();
          const valor = d.slice(i + 1).toLowerCase();
          return ESTILOS.has(prop) && !/url\(|expression|javascript:|@import|[<>]/.test(valor);
        });
      if (ok.length) el.setAttribute("style", ok.join("; "));
      else el.removeAttribute("style");
    }
    if (el.tagName === "A") {
      if (!el.getAttribute("href")) {
        el.replaceWith(...Array.from(el.childNodes));
        continue;
      }
      el.setAttribute("target", "_blank");
      el.setAttribute("rel", "noreferrer noopener");
    }
  }
}

/** Deja solo etiquetas y estilos de formato seguros. */
export function limpiarHtml(html: string): string {
  if (typeof window === "undefined") return "";
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, "text/html");
  const raiz = doc.body.firstElementChild;
  if (!raiz) return "";
  limpiarNodo(raiz);
  return raiz.innerHTML;
}

const escaparRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Limpia y además resalta @menciones y vuelve clicables los links sueltos. */
export function decorarHtml(html: string, nombresMencion: string[], urlsCapturas: Record<string, string> = {}): string {
  if (typeof window === "undefined") return "";
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, "text/html");
  const raiz = doc.body.firstElementChild;
  if (!raiz) return "";
  limpiarNodo(raiz);

  // Capturas: se les pone la URL firmada y un link para verlas en grande.
  for (const img of Array.from(raiz.querySelectorAll("img.captura"))) {
    const url = urlsCapturas[img.getAttribute("data-ruta") ?? ""];
    if (!url) continue;
    img.setAttribute("src", url);
    img.setAttribute("loading", "lazy");
    const a = doc.createElement("a");
    a.href = url;
    a.target = "_blank";
    a.rel = "noreferrer noopener";
    img.replaceWith(a);
    a.append(img);
  }

  const nombres = nombresMencion.map((n) => escaparRegex("@" + n));
  const patron = new RegExp(`(${[...nombres, "https?://[^\\s<]+"].join("|")})`, "g");
  const caminante = doc.createTreeWalker(raiz, NodeFilter.SHOW_TEXT);
  const textos: Text[] = [];
  while (caminante.nextNode()) {
    const t = caminante.currentNode as Text;
    if (!t.parentElement?.closest("a")) textos.push(t);
  }
  for (const t of textos) {
    const partes = (t.textContent ?? "").split(patron);
    if (partes.length < 2) continue;
    const frag = doc.createDocumentFragment();
    for (const p of partes) {
      if (!p) continue;
      if (/^https?:\/\//.test(p)) {
        const a = doc.createElement("a");
        a.href = p;
        a.target = "_blank";
        a.rel = "noreferrer noopener";
        a.textContent = p;
        frag.append(a);
      } else if (p.startsWith("@") && nombresMencion.some((n) => "@" + n === p)) {
        const s = doc.createElement("span");
        s.className = "mencion";
        s.textContent = p;
        frag.append(s);
      } else frag.append(doc.createTextNode(p));
    }
    t.replaceWith(frag);
  }
  return raiz.innerHTML;
}

/** Clases para pintar el HTML con formato (Tailwind resetea listas, citas, etc.). */
export const CLASES_RICO =
  "[&_img.captura]:my-1 [&_img.captura]:block [&_img.captura]:max-h-80 [&_img.captura]:max-w-full [&_img.captura]:min-h-10 [&_img.captura]:min-w-16 [&_img.captura]:rounded-lg [&_img.captura]:border [&_img.captura]:border-slate-200 [&_img.captura]:bg-white [&_img.gif]:my-1 [&_img.gif]:inline-block [&_img.gif]:max-h-48 [&_img.gif]:max-w-full [&_img.gif]:rounded-lg [&_table]:my-1.5 [&_table]:block [&_table]:max-w-full [&_table]:overflow-x-auto [&_table]:border-collapse [&_table]:text-left [&_th]:border [&_th]:border-slate-300 [&_th]:bg-slate-50 [&_th]:px-2 [&_th]:py-1 [&_th]:font-semibold [&_th]:align-top [&_td]:border [&_td]:border-slate-300 [&_td]:bg-white [&_td]:px-2 [&_td]:py-1 [&_td]:align-top [&_td]:min-w-12 [&_hr]:my-2 [&_hr]:border-slate-300 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_blockquote]:my-1 [&_blockquote]:border-l-2 [&_blockquote]:border-slate-300 [&_blockquote]:pl-2 [&_blockquote]:text-slate-600 [&_a]:text-marca-700 [&_a]:underline [&_a]:break-all [&_.mencion]:rounded [&_.mencion]:bg-marca-100 [&_.mencion]:px-0.5 [&_.mencion]:font-medium [&_.mencion]:text-marca-700 [&_h1]:text-lg [&_h1]:font-semibold [&_h2]:font-semibold [&_pre]:whitespace-pre-wrap [&_code]:rounded [&_code]:bg-slate-200/60 [&_code]:px-1";
