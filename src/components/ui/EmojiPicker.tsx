"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import clsx from "clsx";

/** Emojis del sistema (Unicode): en iPhone/Mac se ven con el estilo de Apple. No son archivos ni código. */
const CATEGORIAS: { id: string; icono: string; nombre: string; emojis: string }[] = [
  {
    id: "caras",
    icono: "😀",
    nombre: "Caras",
    emojis:
      "😀 😃 😄 😁 😆 😅 🤣 😂 🙂 🙃 😉 😊 😇 🥰 😍 🤩 😘 😗 😚 😋 😛 😜 🤪 😝 🤑 🤗 🤭 🤫 🤔 🫡 🤐 🤨 😐 😑 😶 😏 😒 🙄 😬 😮‍💨 🤥 😌 😔 😪 🤤 😴 😷 🤒 🤕 🤢 🤮 🥵 🥶 🥴 😵 🤯 🤠 🥳 🥸 😎 🤓 🧐 😕 😟 🙁 😮 😯 😲 😳 🥺 🥹 😦 😧 😨 😰 😥 😢 😭 😱 😖 😣 😞 😓 😩 😫 🥱 😤 😡 😠 🤬 😈 👿 💀 💩 🤡 👻 👽 🤖",
  },
  {
    id: "gestos",
    icono: "👍",
    nombre: "Gestos",
    emojis:
      "👍 👎 👌 🤌 🤏 ✌️ 🤞 🫰 🤟 🤘 🤙 👈 👉 👆 👇 ☝️ ✋ 🤚 🖐️ 🖖 👋 🫶 👏 🙌 👐 🤲 🤝 🙏 ✍️ 💪 🦾 🫵 👀 🧠 🫂 🙋 🙇 🤦 🤷 💁 🙆 🙅 🏃 🚶 🧑‍💻 👨‍💻 👩‍💻 🧑‍🎨 🧑‍🔧 🧑‍💼",
  },
  {
    id: "corazones",
    icono: "❤️",
    nombre: "Corazones",
    emojis: "❤️ 🧡 💛 💚 💙 💜 🖤 🤍 🤎 💔 ❤️‍🔥 ❣️ 💕 💞 💓 💗 💖 💘 💝 💯 💢 💥 💫 💦 💨 🔥 ✨ ⭐ 🌟",
  },
  {
    id: "trabajo",
    icono: "💼",
    nombre: "Trabajo",
    emojis:
      "✅ ☑️ ✔️ ❌ ❎ ⚠️ 🚨 🛑 ⛔ 🚧 ⏳ ⌛ ⏰ ⏱️ 📅 📆 🗓️ 📌 📍 📎 🖇️ 📝 ✏️ 🖊️ 📋 📁 📂 🗂️ 📊 📈 📉 💼 🗃️ 🗄️ 🔍 🔎 🔒 🔓 🔑 🛠️ 🔧 🔨 ⚙️ 🧰 🐛 🧪 🚀 🎯 💡 📣 📢 🔔 🔕 💬 🗨️ 💭 📧 📨 📩 📤 📥 ☎️ 📱 💻 🖥️ ⌨️ 🖱️ 🖨️ 🌐 🔗 ☁️ 💾 💸 💰 💳 🧾",
  },
  {
    id: "celebrar",
    icono: "🎉",
    nombre: "Celebrar",
    emojis: "🎉 🎊 🥳 🎈 🎁 🎂 🍰 🏆 🥇 🥈 🥉 🏅 🎖️ 👑 💎 🍾 🥂 🍻 🍺 🎶 🎵 🎤 🎧 🎮 ⚽ 🏈 🏀 ⚾ 🎾 🏐 🥊",
  },
  {
    id: "comida",
    icono: "🍕",
    nombre: "Comida",
    emojis: "☕ 🧋 🥤 🍵 🍕 🍔 🌮 🌯 🍟 🌭 🥪 🍣 🍜 🍝 🥗 🍿 🍩 🍪 🍫 🍦 🍓 🍉 🍌 🍎 🥑 🌶️ 🍋",
  },
  {
    id: "naturaleza",
    icono: "🌱",
    nombre: "Naturaleza",
    emojis: "🐶 🐱 🐭 🐰 🦊 🐻 🐼 🐨 🐯 🦁 🐮 🐷 🐸 🐵 🙈 🙉 🙊 🐔 🐧 🦄 🐝 🦋 🐢 🐍 🦖 🐙 🐬 🐳 🦈 🌱 🌵 🌴 🍀 🌸 🌻 🌈 ☀️ 🌙 ⚡ ❄️ ☔ 🌊",
  },
  {
    id: "simbolos",
    icono: "🔣",
    nombre: "Símbolos",
    emojis: "➡️ ⬅️ ⬆️ ⬇️ ↗️ ↘️ 🔄 🔁 ↩️ ➕ ➖ ✖️ ➗ ❓ ❗ ‼️ ⁉️ 🆗 🆕 🆙 🆒 🆓 🔝 🔜 🔴 🟠 🟡 🟢 🔵 🟣 ⚫ ⚪ 🟥 🟧 🟨 🟩 🟦 🟪 ⬛ ⬜ 🔶 🔷 🏁 🚩 🇲🇽",
  },
];

const CLAVE = "emojis-recientes";

function leerRecientes(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(CLAVE) ?? "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string").slice(0, 24) : [];
  } catch {
    return [];
  }
}

export default function EmojiPicker({
  onElegir,
  onCerrar,
  className,
}: {
  onElegir: (emoji: string) => void;
  onCerrar: () => void;
  className?: string;
}) {
  const caja = useRef<HTMLDivElement>(null);
  const [recientes, setRecientes] = useState<string[]>([]);
  const [cat, setCat] = useState("caras");

  useEffect(() => setRecientes(leerRecientes()), []);

  // Cierra con clic afuera o Escape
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

  const lista = useMemo(() => {
    if (cat === "recientes") return recientes;
    return (CATEGORIAS.find((c) => c.id === cat)?.emojis ?? "").split(" ").filter(Boolean);
  }, [cat, recientes]);

  function elegir(e: string) {
    const nuevos = [e, ...recientes.filter((x) => x !== e)].slice(0, 24);
    setRecientes(nuevos);
    try {
      localStorage.setItem(CLAVE, JSON.stringify(nuevos));
    } catch {}
    onElegir(e);
  }

  const pestanas = [...(recientes.length ? [{ id: "recientes", icono: "🕘", nombre: "Recientes" }] : []), ...CATEGORIAS];

  return (
    <div
      ref={caja}
      className={clsx("z-40 w-72 rounded-xl border border-slate-200 bg-white shadow-xl", className)}
      onMouseDown={(e) => e.preventDefault()} // no robar el foco del editor
    >
      <div className="flex gap-0.5 border-b border-slate-100 px-1.5 pt-1.5">
        {pestanas.map((c) => (
          <button
            key={c.id}
            type="button"
            title={c.nombre}
            onClick={() => setCat(c.id)}
            className={clsx(
              "rounded-t-md px-1.5 py-1 text-base leading-none",
              cat === c.id ? "bg-slate-100" : "opacity-60 hover:opacity-100",
            )}
          >
            {c.icono}
          </button>
        ))}
      </div>
      <div className="px-2 pt-1.5 text-[11px] font-medium text-slate-500">{pestanas.find((c) => c.id === cat)?.nombre}</div>
      <div className="grid max-h-56 grid-cols-8 gap-0.5 overflow-y-auto p-1.5">
        {lista.map((e, i) => (
          <button
            key={e + i}
            type="button"
            onClick={() => elegir(e)}
            className="flex h-8 w-8 items-center justify-center rounded-md text-xl leading-none hover:bg-slate-100"
          >
            {e}
          </button>
        ))}
      </div>
    </div>
  );
}
