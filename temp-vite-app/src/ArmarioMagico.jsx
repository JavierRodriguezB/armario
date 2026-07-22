import { useState, useRef, useEffect } from "react";

/* ============================================================
   MI ARMARIO MÁGICO — Prototipo
   Vestidor virtual: perfiles con foto de cara, recorte de ropa
   estilo "varita mágica" y muñeca vestible con drag / pinch.
   Nota: prototipo en memoria (sin persistencia). La versión
   real usaría Supabase + @imgly/background-removal.
   ============================================================ */

/* ---------- constantes ---------- */
const SKINS = ["#F6D7C4", "#F0C4A8", "#DFAA85", "#C08A62", "#8D5B3F", "#5E3E2A"];
const HAIRS = ["#2E2018", "#5C4030", "#8A5A33", "#C98B4B", "#E8C468", "#1A1A1E"];
const CATS = [
  { id: "top", label: "Arriba", e: "👚" },
  { id: "bottom", label: "Abajo", e: "👖" },
  { id: "dress", label: "Vestido", e: "👗" },
  { id: "shoes", label: "Zapatos", e: "👟" },
  { id: "extra", label: "Extra", e: "🎀" },
];
const FACE = { cx: 150, cy: 70, w: 108, h: 130 };
const CHECKER = "repeating-conic-gradient(#F7ECF1 0% 25%, #FFFFFF 0% 50%) 0 0 / 20px 20px";

/* ---------- helpers ---------- */
const uid = () => Math.random().toString(36).slice(2, 9);

const loadImg = (src) =>
  new Promise((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = rej;
    i.src = src;
  });

async function fileToDataURL(file, max = 900) {
  const url = URL.createObjectURL(file);
  const img = await loadImg(url);
  const k = Math.min(1, max / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * k);
  c.height = Math.round(img.height * k);
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  URL.revokeObjectURL(url);
  return c.toDataURL("image/jpeg", 0.92);
}

/* Varita mágica: borra por inundación desde semillas (bordes + toques) */
function magicCut(imgData, seeds, tol) {
  const { data, width, height } = imgData;
  const stamp = new Int32Array(width * height);
  let run = 0;
  const t2 = tol * tol;
  for (const s of seeds) {
    run++;
    const sx = Math.max(0, Math.min(width - 1, s.x | 0));
    const sy = Math.max(0, Math.min(height - 1, s.y | 0));
    const si = sy * width + sx;
    const sr = data[si * 4], sg = data[si * 4 + 1], sb = data[si * 4 + 2];
    const stack = [si];
    while (stack.length) {
      const i = stack.pop();
      if (stamp[i] === run) continue;
      stamp[i] = run;
      const o = i * 4;
      if (data[o + 3] === 0) continue;
      const dr = data[o] - sr, dg = data[o + 1] - sg, db = data[o + 2] - sb;
      if (dr * dr + dg * dg + db * db > t2) continue;
      data[o + 3] = 0;
      const x = i % width;
      if (x > 0) stack.push(i - 1);
      if (x < width - 1) stack.push(i + 1);
      if (i >= width) stack.push(i - width);
      if (i < width * (height - 1)) stack.push(i + width);
    }
  }
}

function autoCrop(imgData) {
  const { data, width, height } = imgData;
  let minX = width, minY = height, maxX = -1, maxY = -1;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      if (data[(y * width + x) * 4 + 3] > 10) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
  if (maxX < 0) return null;
  const pad = 6;
  minX = Math.max(0, minX - pad);
  minY = Math.max(0, minY - pad);
  maxX = Math.min(width - 1, maxX + pad);
  maxY = Math.min(height - 1, maxY + pad);
  const w = maxX - minX + 1, h = maxY - minY + 1;
  const src = document.createElement("canvas");
  src.width = width; src.height = height;
  src.getContext("2d").putImageData(imgData, 0, 0);
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  c.getContext("2d").drawImage(src, minX, minY, w, h, 0, 0, w, h);
  return { src: c.toDataURL("image/png"), w, h };
}

/* ---------- SVGs ---------- */
const svgUrl = (s) => "data:image/svg+xml;utf8," + encodeURIComponent(s);

const dollSvg = (skin) => `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="420" viewBox="0 0 300 420">
  <g stroke="rgba(90,50,40,0.10)" stroke-width="2">
    <rect x="137" y="90" width="26" height="38" rx="11" fill="${skin}"/>
    <rect x="70" y="140" width="27" height="104" rx="13.5" fill="${skin}" transform="rotate(15 83 140)"/>
    <rect x="203" y="140" width="27" height="104" rx="13.5" fill="${skin}" transform="rotate(-15 217 140)"/>
    <rect x="118" y="250" width="28" height="120" rx="14" fill="${skin}"/>
    <rect x="154" y="250" width="28" height="120" rx="14" fill="${skin}"/>
    <ellipse cx="132" cy="380" rx="25" ry="14" fill="#FFFFFF"/>
    <ellipse cx="168" cy="380" rx="25" ry="14" fill="#FFFFFF"/>
    <path d="M108 152 Q108 124 136 122 L164 122 Q192 124 192 152 L193 232 Q193 260 150 260 Q107 260 107 232 Z" fill="${skin}"/>
    <path d="M112 154 Q112 140 128 140 L172 140 Q188 140 188 154 L189 230 Q189 250 150 250 Q111 250 111 230 Z" fill="#FFFFFF"/>
    <rect x="111" y="236" width="78" height="44" rx="17" fill="#FFFFFF"/>
  </g>
</svg>`;

const drawnHead = (skin, hair) => `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="360" viewBox="0 0 300 360">
  <ellipse cx="150" cy="196" rx="112" ry="126" fill="${skin}"/>
  <path d="M38 200 Q26 62 150 50 Q274 62 262 200 Q258 122 150 116 Q42 122 38 200 Z" fill="${hair}"/>
  <circle cx="112" cy="196" r="10" fill="#3D2B2B"/>
  <circle cx="188" cy="196" r="10" fill="#3D2B2B"/>
  <circle cx="115" cy="192" r="3" fill="#FFFFFF"/>
  <circle cx="191" cy="192" r="3" fill="#FFFFFF"/>
  <ellipse cx="96" cy="232" rx="14" ry="8" fill="rgba(244,114,140,0.45)"/>
  <ellipse cx="204" cy="232" rx="14" ry="8" fill="rgba(244,114,140,0.45)"/>
  <path d="M122 244 Q150 268 178 244" stroke="#A8553F" stroke-width="7" fill="none" stroke-linecap="round"/>
</svg>`;

const teeSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="220" height="190" viewBox="0 0 220 190">
  <path d="M62 18 L20 54 L46 86 L62 72 L62 172 Q110 186 158 172 L158 72 L174 86 L200 54 L158 18 Q134 40 110 40 Q86 40 62 18 Z" fill="#FB7185" stroke="#E11D48" stroke-width="7" stroke-linejoin="round"/>
  <circle cx="110" cy="100" r="20" fill="#FFF1F2"/>
  <path d="M101 100 l7 7 l13 -14" stroke="#FB7185" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;

const skirtSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="150" viewBox="0 0 200 150">
  <path d="M56 26 L144 26 L176 128 Q100 150 24 128 Z" fill="#A78BFA" stroke="#7C3AED" stroke-width="7" stroke-linejoin="round"/>
  <rect x="50" y="12" width="100" height="22" rx="11" fill="#7C3AED"/>
  <circle cx="70" cy="80" r="6" fill="#EDE9FE"/>
  <circle cx="105" cy="100" r="6" fill="#EDE9FE"/>
  <circle cx="135" cy="70" r="6" fill="#EDE9FE"/>
</svg>`;

const dressSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="290" viewBox="0 0 200 290">
  <path d="M62 14 L138 14 L146 96 L178 266 Q100 290 22 266 L54 96 Z" fill="#FBBF24" stroke="#D97706" stroke-width="7" stroke-linejoin="round"/>
  <path d="M62 14 Q100 44 138 14 L146 96 L54 96 Z" fill="#F59E0B"/>
  <circle cx="70" cy="170" r="7" fill="#FFF7E0"/>
  <circle cx="112" cy="200" r="7" fill="#FFF7E0"/>
  <circle cx="140" cy="150" r="7" fill="#FFF7E0"/>
  <circle cx="80" cy="235" r="7" fill="#FFF7E0"/>
</svg>`;

function demoClothes() {
  const mk = (svg, natW, natH, cat) => {
    const k = 170 / Math.max(natW, natH);
    return { id: uid(), src: svgUrl(svg), w: Math.round(natW * k), h: Math.round(natH * k), cat, demo: true };
  };
  return [mk(teeSvg, 220, 190, "top"), mk(skirtSvg, 200, 150, "bottom"), mk(dressSvg, 200, 290, "dress")];
}

const dropY = (cat) => (cat === "bottom" ? 260 : cat === "shoes" ? 380 : cat === "dress" ? 225 : 190);

async function exportThumb(profile, items) {
  const c = document.createElement("canvas");
  c.width = 300; c.height = 420;
  const ctx = c.getContext("2d");
  const g = ctx.createLinearGradient(0, 0, 0, 420);
  g.addColorStop(0, "#FCE7F3");
  g.addColorStop(0.55, "#EDE9FE");
  g.addColorStop(1, "#FEF3C7");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 300, 420);
  ctx.drawImage(await loadImg(svgUrl(dollSvg(profile.skin))), 0, 0, 300, 420);
  const faceSrc = profile.face || svgUrl(drawnHead(profile.skin, profile.hair));
  ctx.drawImage(await loadImg(faceSrc), FACE.cx - FACE.w / 2, FACE.cy - FACE.h / 2, FACE.w, FACE.h);
  for (const it of items) {
    const im = await loadImg(it.src);
    ctx.save();
    ctx.translate(it.x, it.y);
    ctx.rotate((it.rot * Math.PI) / 180);
    ctx.scale(it.s, it.s);
    ctx.drawImage(im, -it.w / 2, -it.h / 2, it.w, it.h);
    ctx.restore();
  }
  return c.toDataURL("image/png");
}

/* ---------- UI básicos ---------- */
const BTN_VARIANTS = {
  "bg-rose-400": "text-white bg-gradient-to-b from-rose-300 to-rose-500 shadow-glow-rose",
  "bg-violet-400": "text-white bg-gradient-to-b from-violet-300 to-violet-500 shadow-glow-violet",
  "bg-neutral-300": "text-ink-700 bg-gradient-to-b from-white to-neutral-100 shadow-soft ring-1 ring-neutral-200",
};

function BigBtn({ children, onClick, color = "bg-rose-400", disabled }) {
  const variant = BTN_VARIANTS[color] || `${color} text-white shadow-soft`;
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`font-display ${variant} ${
        disabled ? "opacity-40 grayscale" : "active:scale-95 active:brightness-95"
      } font-bold text-base sm:text-lg px-6 py-3.5 rounded-full transition-all duration-150 tracking-wide whitespace-nowrap`}
    >
      {children}
    </button>
  );
}

function RoundBtn({ children, onClick, title }) {
  return (
    <button
      onClick={onClick}
      title={title}
      className="w-12 h-12 rounded-full bg-white shadow-lift ring-1 ring-black/5 text-lg font-bold text-rose-500 active:scale-90 active:shadow-soft transition-all duration-150 flex items-center justify-center"
    >
      {children}
    </button>
  );
}

function Swatches({ colors, value, onChange, extra }) {
  const all = extra ? [extra, ...colors] : colors;
  return (
    <div className="flex flex-wrap gap-2.5 justify-center">
      {all.map((c, i) => {
        const active = value === c;
        return (
          <button
            key={c + i}
            onClick={() => onChange(c)}
            aria-label={`Color ${c}`}
            className="rounded-full transition-all duration-150 active:scale-90"
            style={{
              width: 42, height: 42, background: c,
              boxShadow: active
                ? `0 0 0 2px #FFFFFF, 0 0 0 4.5px var(--color-rose-400), var(--shadow-soft)`
                : "0 0 0 3px #FFFFFF, var(--shadow-soft)",
              transform: active ? "scale(1.08)" : "scale(1)",
            }}
          />
        );
      })}
    </div>
  );
}

function Modal({ children, wide }) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center animate-fade-in"
      style={{ background: "rgba(58,28,45,0.5)", backdropFilter: "blur(3px)" }}
    >
      <div
        className="bg-white w-full rounded-t-[32px] sm:rounded-[32px] shadow-lift p-5 pt-3 overflow-y-auto animate-sheet-up sm:animate-pop-in"
        style={{
          maxWidth: wide ? 480 : 420,
          maxHeight: "92vh",
          paddingBottom: "calc(1.25rem + env(safe-area-inset-bottom))",
        }}
      >
        <div className="sm:hidden w-10 h-1.5 rounded-full bg-neutral-200 mx-auto mb-3" />
        {children}
      </div>
    </div>
  );
}

/* ---------- Recorte de cara (óvalo con borde suave) ---------- */
function FaceCropper({ img, onCancel, onDone }) {
  const VW = 210, VH = 252;
  const [zoom, setZoom] = useState(1.15);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const drag = useRef(null);
  const base = Math.max(VW / img.iw, VH / img.ih);

  const down = (e) => {
    drag.current = { sx: e.clientX, sy: e.clientY, px: pan.x, py: pan.y };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e) => {
    if (!drag.current) return;
    setPan({ x: drag.current.px + e.clientX - drag.current.sx, y: drag.current.py + e.clientY - drag.current.sy });
  };
  const up = () => (drag.current = null);

  const confirm = () => {
    const c = document.createElement("canvas");
    c.width = 300; c.height = 360;
    const ctx = c.getContext("2d");
    const k = 300 / VW;
    ctx.translate(150, 180);
    ctx.translate(pan.x * k, pan.y * k);
    ctx.scale(base * zoom * k, base * zoom * k);
    ctx.drawImage(img.el, -img.iw / 2, -img.ih / 2);
    /* borde difuminado en óvalo */
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = "destination-in";
    ctx.translate(150, 180);
    ctx.scale(1, 1.2);
    const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, 150);
    grad.addColorStop(0.84, "rgba(0,0,0,1)");
    grad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, 150, 0, Math.PI * 2);
    ctx.fill();
    /* tono de piel automático: promedio de la zona de la pera */
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = "source-over";
    const d = ctx.getImageData(120, 232, 60, 28).data;
    let r = 0, g = 0, b = 0, n = 0;
    for (let i = 0; i < d.length; i += 4)
      if (d[i + 3] > 200) { r += d[i]; g += d[i + 1]; b += d[i + 2]; n++; }
    const hex =
      n > 30
        ? "#" + [r, g, b].map((v) => Math.round(v / n).toString(16).padStart(2, "0")).join("")
        : null;
    onDone(c.toDataURL("image/png"), hex);
  };

  return (
    <div className="flex flex-col items-center gap-5 pt-1">
      <p className="text-center font-display font-bold text-lg text-ink-700">
        Acomodá tu carita dentro del óvalo ✨
      </p>
      <div
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        className="shadow-lift"
        style={{
          width: VW, height: VH, borderRadius: "50%", overflow: "hidden",
          position: "relative", touchAction: "none", cursor: "move",
          background: "#F3E8EE", outline: "4px dashed #F9A8D4", outlineOffset: -4,
        }}
      >
        <img
          src={img.src}
          alt=""
          draggable={false}
          style={{
            position: "absolute", left: "50%", top: "50%",
            width: img.iw, height: img.ih, maxWidth: "none",
            transform: `translate(-50%,-50%) translate(${pan.x}px,${pan.y}px) scale(${base * zoom})`,
          }}
        />
      </div>
      <div className="w-full px-4 flex items-center gap-3 bg-blush-100 rounded-full py-2.5">
        <span className="text-xl pl-1">🔍</span>
        <input
          type="range" min="1" max="3" step="0.01" value={zoom}
          onChange={(e) => setZoom(parseFloat(e.target.value))}
          className="w-full accent-rose-400"
        />
      </div>
      <div className="flex gap-3">
        <BigBtn color="bg-neutral-300" onClick={onCancel}>Volver</BigBtn>
        <BigBtn onClick={confirm}>¡Así quedo! 💖</BigBtn>
      </div>
    </div>
  );
}

/* ---------- Crear / editar perfil ---------- */
function ProfileSetup({ onClose, onCreate }) {
  const [name, setName] = useState("");
  const [face, setFace] = useState(null);
  const [skin, setSkin] = useState(SKINS[1]);
  const [hair, setHair] = useState(HAIRS[0]);
  const [autoSkin, setAutoSkin] = useState(null);
  const [cropImg, setCropImg] = useState(null);
  const fileRef = useRef(null);

  const pickFile = async (e) => {
    const f = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!f) return;
    const src = await fileToDataURL(f, 1000);
    const el = await loadImg(src);
    setCropImg({ src, el, iw: el.width, ih: el.height });
  };

  if (cropImg)
    return (
      <Modal>
        <FaceCropper
          img={cropImg}
          onCancel={() => setCropImg(null)}
          onDone={(dataUrl, hex) => {
            setFace(dataUrl);
            if (hex) { setAutoSkin(hex); setSkin(hex); }
            setCropImg(null);
          }}
        />
      </Modal>
    );

  return (
    <Modal>
      <div className="flex flex-col gap-6 pt-1">
        <h2 className="font-display text-2xl font-extrabold text-center text-ink-700">
          Crear mi muñeca 🪞
        </h2>

        <div>
          <p className="font-display font-bold mb-2 text-ink-700">¿Cómo te llamás?</p>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Tu nombre"
            maxLength={16}
            className="w-full rounded-2xl px-4 py-3.5 text-lg font-bold outline-none border-2 border-blush-200 bg-blush-100 text-ink-700 transition-colors focus:border-rose-400 focus:bg-white"
          />
        </div>

        <div className="flex flex-col items-center gap-3">
          <p className="font-display font-bold self-start text-ink-700">Tu carita</p>
          <div
            className="rounded-full overflow-hidden shadow-lift ring-4 ring-white"
            style={{ width: 116, height: 138, background: "#FDF2F6" }}
          >
            <img
              src={face || svgUrl(drawnHead(skin, hair))}
              alt=""
              style={{ width: "100%", height: "100%", objectFit: "cover" }}
            />
          </div>
          <input ref={fileRef} type="file" accept="image/*" capture="user" hidden onChange={pickFile} />
          <div className="flex gap-2 flex-wrap justify-center">
            <BigBtn color="bg-violet-400" onClick={() => fileRef.current && fileRef.current.click()}>
              📷 {face ? "Cambiar foto" : "Con mi foto"}
            </BigBtn>
            {face && (
              <BigBtn color="bg-neutral-300" onClick={() => { setFace(null); setAutoSkin(null); }}>
                🎨 Dibujada
              </BigBtn>
            )}
          </div>
        </div>

        <div>
          <p className="font-display font-bold mb-2 text-ink-700">
            Tono de piel {autoSkin ? <span className="text-rose-500">(detectado de tu foto ✨)</span> : ""}
          </p>
          <Swatches colors={SKINS} value={skin} onChange={setSkin} extra={autoSkin} />
        </div>

        {!face && (
          <div>
            <p className="font-display font-bold mb-2 text-ink-700">Color de pelo</p>
            <Swatches colors={HAIRS} value={hair} onChange={setHair} />
          </div>
        )}

        <div className="flex gap-3 justify-center pb-1">
          <BigBtn color="bg-neutral-300" onClick={onClose}>Cancelar</BigBtn>
          <BigBtn disabled={!name.trim()} onClick={() => onCreate({ name: name.trim(), face, skin, hair })}>
            ¡Lista! ✨
          </BigBtn>
        </div>
      </div>
    </Modal>
  );
}

/* ---------- Recorte de ropa ---------- */
function CutModal({ src, onCancel, onDone }) {
  const canvasRef = useRef(null);
  const curRef = useRef(null);
  const [orig, setOrig] = useState(null);
  const [tol, setTol] = useState(60);
  const [taps, setTaps] = useState([]);
  const [cat, setCat] = useState("top");
  const [busy, setBusy] = useState(true);

  useEffect(() => {
    let alive = true;
    (async () => {
      const img = await loadImg(src);
      if (!alive) return;
      const k = Math.min(1, 640 / Math.max(img.width, img.height));
      const w = Math.round(img.width * k), h = Math.round(img.height * k);
      const c = canvasRef.current;
      c.width = w; c.height = h;
      const ctx = c.getContext("2d", { willReadFrequently: true });
      ctx.drawImage(img, 0, 0, w, h);
      setOrig(ctx.getImageData(0, 0, w, h));
      setBusy(false);
    })();
    return () => { alive = false; };
  }, [src]);

  useEffect(() => {
    if (!orig) return;
    const t = setTimeout(() => {
      const { width, height } = orig;
      const id = new ImageData(new Uint8ClampedArray(orig.data), width, height);
      const m = 2;
      const seeds = [
        { x: m, y: m }, { x: width - 1 - m, y: m },
        { x: m, y: height - 1 - m }, { x: width - 1 - m, y: height - 1 - m },
        { x: width >> 1, y: m }, { x: width >> 1, y: height - 1 - m },
        { x: m, y: height >> 1 }, { x: width - 1 - m, y: height >> 1 },
        ...taps,
      ];
      magicCut(id, seeds, tol);
      curRef.current = id;
      canvasRef.current.getContext("2d").putImageData(id, 0, 0);
    }, 90);
    return () => clearTimeout(t);
  }, [orig, tol, taps]);

  const tap = (e) => {
    const c = canvasRef.current;
    const r = c.getBoundingClientRect();
    setTaps((t) => [
      ...t,
      { x: (e.clientX - r.left) * (c.width / r.width), y: (e.clientY - r.top) * (c.height / r.height) },
    ]);
  };

  const confirm = () => {
    const res = curRef.current && autoCrop(curRef.current);
    if (!res) return;
    const k = 170 / Math.max(res.w, res.h);
    onDone({ id: uid(), src: res.src, w: Math.round(res.w * k), h: Math.round(res.h * k), cat });
  };

  return (
    <Modal wide>
      <div className="flex flex-col gap-4 pt-1">
        <h2 className="font-display text-xl font-extrabold text-center text-ink-700">
          Recortar la prenda ✂️
        </h2>
        <p className="text-sm text-center text-ink-400 -mt-2">
          El fondo se borra solo. Si queda algún pedacito, tocalo para borrarlo.
        </p>
        <div className="relative rounded-2xl overflow-hidden shadow-inner ring-1 ring-black/5" style={{ background: CHECKER }}>
          <canvas
            ref={canvasRef}
            onPointerDown={tap}
            style={{ width: "100%", display: "block", touchAction: "manipulation", cursor: "crosshair" }}
          />
          {busy && (
            <div className="absolute inset-0 flex items-center justify-center bg-white/70 backdrop-blur-sm">
              <p className="text-center font-display font-bold text-rose-500 animate-pulse">Preparando la foto…</p>
            </div>
          )}
        </div>
        <div className="flex items-center gap-3 px-3.5 py-2.5 bg-blush-100 rounded-full">
          <span className="text-sm font-display font-bold whitespace-nowrap text-ink-700">🪄 Fuerza</span>
          <input
            type="range" min="15" max="130" value={tol}
            onChange={(e) => setTol(parseInt(e.target.value, 10))}
            className="w-full accent-violet-400"
          />
          {taps.length > 0 && (
            <button
              onClick={() => setTaps((t) => t.slice(0, -1))}
              className="text-sm font-display font-bold text-violet-500 whitespace-nowrap"
            >
              ↩ Deshacer
            </button>
          )}
        </div>
        <div>
          <p className="font-display font-bold mb-2 text-sm text-ink-700">¿Qué tipo de prenda es?</p>
          <div className="flex flex-wrap gap-2">
            {CATS.map((c) => (
              <button
                key={c.id}
                onClick={() => setCat(c.id)}
                className={`px-3.5 py-2 rounded-full font-display font-bold text-sm transition-all duration-150 active:scale-95 ${
                  cat === c.id ? "bg-gradient-to-b from-rose-300 to-rose-500 text-white shadow-glow-rose" : "bg-rose-50 text-rose-500"
                }`}
              >
                {c.e} {c.label}
              </button>
            ))}
          </div>
        </div>
        <div className="flex gap-3 justify-center pb-1">
          <BigBtn color="bg-neutral-300" onClick={onCancel}>Cancelar</BigBtn>
          <BigBtn color="bg-violet-400" onClick={confirm} disabled={busy}>Guardar en mi armario 👗</BigBtn>
        </div>
      </div>
    </Modal>
  );
}

/* ---------- Vestidor ---------- */
function Vestidor({ profile, items, setItems, onOpenSave }) {
  const [sel, setSel] = useState(null);
  const stageRef = useRef(null);
  const itemsRef = useRef(items);
  const ptr = useRef({ pts: new Map(), mode: null, st: null });
  useEffect(() => { itemsRef.current = items; }, [items]);

  const faceSrc = profile.face || svgUrl(drawnHead(profile.skin, profile.hair));

  const downStage = (e) => {
    const p = ptr.current;
    p.pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try { stageRef.current.setPointerCapture(e.pointerId); } catch (err) {}
    const itemEl = e.target.closest && e.target.closest("[data-itemid]");
    if (p.pts.size === 1) {
      if (itemEl) {
        const id = itemEl.dataset.itemid;
        setSel(id);
        const it = itemsRef.current.find((i) => i.id === id);
        if (it) p.st = { id, ix: it.x, iy: it.y, px: e.clientX, py: e.clientY };
        p.mode = "move";
      } else {
        setSel(null);
        p.mode = null; p.st = null;
      }
    } else if (p.pts.size === 2 && p.st) {
      const [a, b] = [...p.pts.values()];
      const it = itemsRef.current.find((i) => i.id === p.st.id);
      if (it) {
        p.mode = "pinch";
        p.st = {
          ...p.st,
          dist: Math.hypot(b.x - a.x, b.y - a.y),
          ang: Math.atan2(b.y - a.y, b.x - a.x),
          s: it.s, rot: it.rot,
        };
      }
    }
  };

  const moveStage = (e) => {
    const p = ptr.current;
    if (!p.pts.has(e.pointerId)) return;
    p.pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (p.mode === "move" && p.st) {
      const { id, ix, iy, px, py } = p.st;
      const nx = ix + e.clientX - px, ny = iy + e.clientY - py;
      setItems((arr) => arr.map((i) => (i.id === id ? { ...i, x: nx, y: ny } : i)));
    } else if (p.mode === "pinch" && p.st && p.pts.size >= 2) {
      const [a, b] = [...p.pts.values()];
      const d = Math.hypot(b.x - a.x, b.y - a.y);
      const an = Math.atan2(b.y - a.y, b.x - a.x);
      const ns = Math.min(3, Math.max(0.25, p.st.s * (d / p.st.dist)));
      const nr = p.st.rot + ((an - p.st.ang) * 180) / Math.PI;
      const id = p.st.id;
      setItems((arr) => arr.map((i) => (i.id === id ? { ...i, s: ns, rot: nr } : i)));
    }
  };

  const upStage = (e) => {
    const p = ptr.current;
    p.pts.delete(e.pointerId);
    if (p.pts.size === 0) { p.mode = null; p.st = null; }
    else if (p.pts.size === 1 && p.mode === "pinch" && p.st) {
      const [a] = [...p.pts.values()];
      const it = itemsRef.current.find((i) => i.id === p.st.id);
      if (it) { p.mode = "move"; p.st = { id: it.id, ix: it.x, iy: it.y, px: a.x, py: a.y }; }
    }
  };

  const editSel = (fn) => {
    if (!sel) return;
    setItems((arr) => arr.map((i) => (i.id === sel ? fn(i) : i)));
  };
  const layer = (dir) => {
    if (!sel) return;
    setItems((arr) => {
      const idx = arr.findIndex((i) => i.id === sel);
      if (idx < 0) return arr;
      const ni = dir > 0 ? Math.min(arr.length - 1, idx + 1) : Math.max(0, idx - 1);
      if (ni === idx) return arr;
      const copy = [...arr];
      const [it] = copy.splice(idx, 1);
      copy.splice(ni, 0, it);
      return copy;
    });
  };

  const addItem = (p) => {
    const it = { id: uid(), src: p.src, w: p.w, h: p.h, x: 150, y: dropY(p.cat), s: 1, rot: 0 };
    setItems((arr) => [...arr, it]);
    setSel(it.id);
  };

  return (
    <div className="flex flex-col items-center gap-4">
      {/* Espejo del tocador */}
      <div className="relative">
        <span className="absolute -top-2 -left-1 text-2xl animate-sparkle pointer-events-none select-none" style={{ animationDelay: "0.3s" }}>✨</span>
        <span className="absolute -top-1 -right-2 text-xl animate-sparkle pointer-events-none select-none" style={{ animationDelay: "1.1s" }}>✨</span>
        <div
          className="relative shadow-lift"
          style={{
            padding: 8, borderRadius: "160px 160px 34px 34px",
            background: "linear-gradient(155deg,#FFF9EF 0%,#F4C667 45%,#E0A83A 100%)",
          }}
        >
          <div
            ref={stageRef}
            onPointerDown={downStage}
            onPointerMove={moveStage}
            onPointerUp={upStage}
            onPointerCancel={upStage}
            onWheel={(e) => { if (sel) editSel((i) => ({ ...i, s: Math.min(3, Math.max(0.25, i.s * (e.deltaY < 0 ? 1.06 : 0.94))) })); }}
            style={{
              width: 300, height: 420, position: "relative", touchAction: "none",
              borderRadius: "150px 150px 26px 26px", overflow: "hidden",
              background: "linear-gradient(180deg,#FCE7F3 0%,#EDE9FE 55%,#FEF3C7 100%)",
              boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.6), inset 0 10px 24px -12px rgba(58,28,45,0.18)",
            }}
          >
            <div style={{ position: "absolute", inset: 0 }} dangerouslySetInnerHTML={{ __html: dollSvg(profile.skin) }} />
            <img
              src={faceSrc}
              alt=""
              draggable={false}
              style={{
                position: "absolute",
                left: FACE.cx - FACE.w / 2, top: FACE.cy - FACE.h / 2,
                width: FACE.w, height: FACE.h,
                maxWidth: "none", pointerEvents: "none",
                objectFit: profile.face ? "fill" : "cover",
              }}
            />
            {items.map((it) => (
              <div
                key={it.id}
                data-itemid={it.id}
                style={{
                  position: "absolute",
                  left: it.x - it.w / 2, top: it.y - it.h / 2,
                  width: it.w, height: it.h,
                  transform: `rotate(${it.rot}deg) scale(${it.s})`,
                  touchAction: "none", cursor: "grab",
                }}
              >
                <img
                  src={it.src}
                  alt=""
                  draggable={false}
                  style={{ width: "100%", height: "100%", maxWidth: "none", pointerEvents: "none" }}
                />
                {sel === it.id && (
                  <div style={{ position: "absolute", inset: -6, border: "3px dashed var(--color-rose-400)", borderRadius: 14, pointerEvents: "none" }} />
                )}
              </div>
            ))}
            {items.length === 0 && (
              <p
                className="text-center text-sm font-display font-bold px-8 text-ink-300"
                style={{ position: "absolute", bottom: 14, left: 0, right: 0 }}
              >
                Tocá una prenda de abajo para vestirte 👇
              </p>
            )}
          </div>
        </div>
        <div
          className="mx-auto pointer-events-none"
          style={{
            width: 190, height: 22, marginTop: -6,
            background: "radial-gradient(ellipse at center, rgba(58,28,45,0.22) 0%, rgba(58,28,45,0) 72%)",
          }}
        />
      </div>

      {/* Controles de la prenda seleccionada */}
      {sel && (
        <div className="flex gap-2 flex-wrap justify-center animate-pop-in">
          <RoundBtn title="Más grande" onClick={() => editSel((i) => ({ ...i, s: Math.min(3, i.s * 1.12) }))}>➕</RoundBtn>
          <RoundBtn title="Más chico" onClick={() => editSel((i) => ({ ...i, s: Math.max(0.25, i.s * 0.9) }))}>➖</RoundBtn>
          <RoundBtn title="Girar" onClick={() => editSel((i) => ({ ...i, rot: i.rot - 10 }))}>↺</RoundBtn>
          <RoundBtn title="Girar" onClick={() => editSel((i) => ({ ...i, rot: i.rot + 10 }))}>↻</RoundBtn>
          <RoundBtn title="Traer adelante" onClick={() => layer(1)}>⬆️</RoundBtn>
          <RoundBtn title="Mandar atrás" onClick={() => layer(-1)}>⬇️</RoundBtn>
          <RoundBtn title="Sacar" onClick={() => { setItems((arr) => arr.filter((i) => i.id !== sel)); setSel(null); }}>🗑️</RoundBtn>
        </div>
      )}

      {/* Bandeja de ropa */}
      <div className="w-full">
        <div className="flex gap-2.5 overflow-x-auto py-2 px-1">
          {profile.clothes.map((p) => (
            <button
              key={p.id}
              onClick={() => addItem(p)}
              className="flex-shrink-0 rounded-2xl shadow-soft ring-1 ring-black/5 bg-white active:scale-95 active:shadow-glow-rose transition-all duration-150"
              style={{ width: 76, height: 76, padding: 6 }}
            >
              <div className="w-full h-full rounded-xl overflow-hidden" style={{ background: CHECKER }}>
                <img src={p.src} alt="" style={{ width: "100%", height: "100%", objectFit: "contain" }} />
              </div>
            </button>
          ))}
          {profile.clothes.length === 0 && (
            <p className="text-sm font-display font-bold px-2 py-4 text-ink-300">
              Tu armario está vacío. Andá a "Armario" y agregá tu ropa 📷
            </p>
          )}
        </div>
      </div>

      <div className="flex gap-3 items-center">
        {items.length > 0 && (
          <BigBtn color="bg-neutral-300" onClick={() => { setItems([]); setSel(null); }}>Vaciar</BigBtn>
        )}
        <BigBtn onClick={onOpenSave} disabled={items.length === 0}>💾 Guardar outfit</BigBtn>
      </div>
    </div>
  );
}

/* ---------- Armario ---------- */
function Armario({ profile, onAddPhoto, onDelete }) {
  const fileRef = useRef(null);
  return (
    <div className="flex flex-col gap-4 items-center">
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        capture="environment"
        hidden
        onChange={async (e) => {
          const f = e.target.files && e.target.files[0];
          e.target.value = "";
          if (f) onAddPhoto(await fileToDataURL(f, 900));
        }}
      />
      <BigBtn color="bg-violet-400" onClick={() => fileRef.current && fileRef.current.click()}>
        📷 Agregar ropa
      </BigBtn>
      <p className="text-xs text-center px-6 text-ink-400">
        Tip: estirá la prenda sobre la cama o el piso, que se vea completa y con buena luz.
      </p>
      {profile.clothes.length === 0 ? (
        <p className="text-center font-display font-bold py-8 text-ink-300">
          Sacale una foto a tu prenda favorita para empezar ✨
        </p>
      ) : (
        <div className="grid grid-cols-3 gap-3 w-full">
          {profile.clothes.map((p) => {
            const c = CATS.find((x) => x.id === p.cat);
            return (
              <div key={p.id} className="relative rounded-2xl shadow-soft ring-1 ring-black/5 overflow-hidden bg-white" style={{ background: CHECKER }}>
                <div style={{ paddingTop: "100%", position: "relative" }}>
                  <img
                    src={p.src}
                    alt=""
                    style={{ position: "absolute", inset: 8, width: "auto", height: "auto", maxWidth: "calc(100% - 16px)", maxHeight: "calc(100% - 16px)", margin: "auto", objectFit: "contain" }}
                  />
                </div>
                <span className="absolute top-1.5 left-1.5 text-base drop-shadow-sm">{c ? c.e : "👚"}</span>
                <button
                  onClick={() => onDelete(p.id)}
                  className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-white shadow-soft text-xs font-bold text-rose-400 active:scale-90 transition-transform"
                >
                  ✕
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ---------- Outfits guardados ---------- */
function Outfits({ profile, onWear, onDelete }) {
  if (profile.outfits.length === 0)
    return (
      <p className="text-center font-display font-bold py-10 px-6 text-ink-300">
        Todavía no guardaste outfits. Vestí a tu muñeca y tocá "Guardar outfit" ✨
      </p>
    );
  return (
    <div className="grid grid-cols-2 gap-4">
      {profile.outfits.map((o) => (
        <div key={o.id} className="bg-white rounded-3xl shadow-soft ring-1 ring-black/5 p-3 flex flex-col items-center gap-2 transition-transform active:scale-[0.98]">
          <img src={o.thumb} alt="" className="rounded-2xl w-full" />
          <p className="font-display font-extrabold text-sm text-center text-ink-700">{o.name}</p>
          <div className="flex gap-2">
            <button
              onClick={() => onWear(o)}
              className="font-display bg-gradient-to-b from-rose-300 to-rose-500 text-white text-xs font-bold px-3.5 py-2 rounded-full shadow-glow-rose active:scale-95 transition-all duration-150"
            >
              Ponérmelo
            </button>
            <button
              onClick={() => onDelete(o.id)}
              className="bg-neutral-100 text-xs font-bold px-3 py-2 rounded-full active:scale-95 transition-transform text-ink-400"
            >
              🗑️
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}

/* ---------- App ---------- */
export default function ArmarioMagico() {
  const [profiles, setProfiles] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [tab, setTab] = useState("vestidor");
  const [items, setItems] = useState([]);
  const [setupOpen, setSetupOpen] = useState(false);
  const [cutSrc, setCutSrc] = useState(null);
  const [saveOpen, setSaveOpen] = useState(false);
  const [saveName, setSaveName] = useState("");
  const [saving, setSaving] = useState(false);
  const [flash, setFlash] = useState("");

  const active = profiles.find((p) => p.id === activeId) || null;

  const patchActive = (fn) =>
    setProfiles((ps) => ps.map((p) => (p.id === activeId ? fn(p) : p)));

  const createProfile = (data) => {
    const p = { id: uid(), ...data, clothes: demoClothes(), outfits: [] };
    setProfiles((ps) => [...ps, p]);
    setActiveId(p.id);
    setItems([]);
    setTab("vestidor");
    setSetupOpen(false);
  };

  const switchProfile = (id) => {
    if (id === activeId) return;
    setActiveId(id);
    setItems([]);
    setTab("vestidor");
  };

  const saveOutfit = async () => {
    if (!active || saving) return;
    setSaving(true);
    try {
      const thumb = await exportThumb(active, items);
      const name = saveName.trim() || `Outfit ${active.outfits.length + 1}`;
      patchActive((p) => ({
        ...p,
        outfits: [...p.outfits, { id: uid(), name, thumb, items: items.map((i) => ({ ...i })) }],
      }));
      setSaveOpen(false);
      setSaveName("");
      setFlash("✨ ¡Outfit guardado!");
      setTimeout(() => setFlash(""), 2200);
    } finally {
      setSaving(false);
    }
  };

  const TABS = [
    { id: "armario", label: "Armario", e: "👗" },
    { id: "vestidor", label: "Vestidor", e: "🪞" },
    { id: "outfits", label: "Outfits", e: "💖" },
  ];

  return (
    <div
      className="min-h-dvh mm-font"
      style={{
        background: "#FFF8F3",
        backgroundImage: "radial-gradient(var(--color-blush-200) 1.4px, transparent 1.4px)",
        backgroundSize: "28px 28px",
      }}
    >
      <style>{`.mm-font{font-family:var(--font-body)}`}</style>

      <div className="mx-auto flex flex-col min-h-dvh" style={{ maxWidth: 430 }}>
        {/* Encabezado */}
        <header
          className="pb-2 px-4 text-center sticky top-0 z-30"
          style={{
            paddingTop: "calc(1.1rem + env(safe-area-inset-top))",
            background: "linear-gradient(#FFF8F3 65%, rgba(255,248,243,0))",
          }}
        >
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-ink-700 flex items-center justify-center gap-1.5">
            <span className="bg-gradient-to-r from-rose-500 via-rose-400 to-violet-500 bg-clip-text text-transparent">
              Mi Armario Mágico
            </span>
            <span className="inline-block animate-sparkle">✨</span>
          </h1>
        </header>

        {profiles.length === 0 ? (
          /* Pantalla de bienvenida */
          <div className="flex-1 flex flex-col items-center justify-center gap-5 px-8 text-center">
            <div
              className="bg-white shadow-lift flex items-end justify-center animate-float"
              style={{ width: 190, height: 240, padding: 8, borderRadius: "110px 110px 26px 26px" }}
            >
              <div
                style={{
                  width: "100%", height: "100%", borderRadius: "100px 100px 20px 20px",
                  background: "linear-gradient(180deg,#FCE7F3,#EDE9FE)",
                  display: "flex", alignItems: "center", justifyContent: "center", fontSize: 64,
                }}
              >
                👗
              </div>
            </div>
            <p className="font-display font-bold text-lg text-ink-700 max-w-[26ch]">
              Sacale fotos a tu ropa y vestí a tu muñeca… ¡que sos vos!
            </p>
            <BigBtn onClick={() => setSetupOpen(true)}>Crear mi muñeca 💖</BigBtn>
          </div>
        ) : (
          <>
            {/* Perfiles */}
            <div className="flex gap-3.5 px-4 py-2 overflow-x-auto items-start">
              {profiles.map((p) => (
                <button key={p.id} onClick={() => switchProfile(p.id)} className="flex flex-col items-center gap-1.5 flex-shrink-0">
                  <div
                    className="rounded-full overflow-hidden transition-shadow duration-150"
                    style={{
                      width: 54, height: 54, background: "#FDF2F6",
                      boxShadow: p.id === activeId
                        ? `0 0 0 3px #FFFFFF, 0 0 0 5.5px var(--color-rose-400), var(--shadow-glow-rose)`
                        : "0 0 0 2.5px #FFFFFF, var(--shadow-soft)",
                    }}
                  >
                    <img
                      src={p.face || svgUrl(drawnHead(p.skin, p.hair))}
                      alt=""
                      style={{ width: "100%", height: "100%", objectFit: "cover" }}
                    />
                  </div>
                  <span className={`text-xs font-display font-bold ${p.id === activeId ? "text-rose-500" : "text-ink-400"}`}>
                    {p.name}
                  </span>
                </button>
              ))}
              <button
                onClick={() => setSetupOpen(true)}
                className="flex-shrink-0 rounded-full bg-white shadow-soft text-xl font-bold text-violet-400 active:scale-90 transition-transform mt-0"
                style={{ width: 54, height: 54 }}
                aria-label="Crear nueva muñeca"
              >
                +
              </button>
            </div>

            {/* Contenido */}
            <main className="flex-1 px-4 py-3" style={{ paddingBottom: "calc(6.5rem + env(safe-area-inset-bottom))" }}>
              {active && tab === "vestidor" && (
                <Vestidor profile={active} items={items} setItems={setItems} onOpenSave={() => setSaveOpen(true)} />
              )}
              {active && tab === "armario" && (
                <Armario
                  profile={active}
                  onAddPhoto={(src) => setCutSrc(src)}
                  onDelete={(id) => patchActive((p) => ({ ...p, clothes: p.clothes.filter((c) => c.id !== id) }))}
                />
              )}
              {active && tab === "outfits" && (
                <Outfits
                  profile={active}
                  onWear={(o) => { setItems(o.items.map((i) => ({ ...i, id: uid() }))); setTab("vestidor"); }}
                  onDelete={(id) => patchActive((p) => ({ ...p, outfits: p.outfits.filter((o) => o.id !== id) }))}
                />
              )}
            </main>

            {/* Navegación */}
            <nav
              className="fixed left-0 right-0 mx-auto flex justify-around bg-white/85 rounded-full shadow-lift ring-1 ring-black/5 px-2 py-2 z-40"
              style={{
                maxWidth: 360,
                bottom: "calc(0.75rem + env(safe-area-inset-bottom))",
                backdropFilter: "blur(16px) saturate(1.4)",
                WebkitBackdropFilter: "blur(16px) saturate(1.4)",
              }}
            >
              {TABS.map((t) => (
                <button
                  key={t.id}
                  onClick={() => setTab(t.id)}
                  className={`font-display px-4 py-2.5 rounded-full font-bold text-sm transition-all duration-200 active:scale-95 ${
                    tab === t.id
                      ? "bg-gradient-to-b from-rose-300 to-rose-500 text-white shadow-glow-rose"
                      : "text-ink-400"
                  }`}
                >
                  {t.e} {t.label}
                </button>
              ))}
            </nav>
          </>
        )}

        {/* Aviso flotante */}
        {flash && (
          <div
            className="fixed left-1/2 text-center bg-white shadow-lift ring-1 ring-black/5 rounded-full px-5 py-3 font-display font-bold animate-toast-in text-ink-700 whitespace-nowrap"
            style={{
              bottom: "calc(5.5rem + env(safe-area-inset-bottom))",
              maxWidth: 280, zIndex: 60,
              transform: "translateX(-50%)",
            }}
          >
            {flash}
          </div>
        )}

        {profiles.length > 0 && (
          <p className="text-center text-xs pt-2 text-ink-200" style={{ paddingBottom: "calc(5.5rem + env(safe-area-inset-bottom))" }}>
            Prototipo: los datos viven solo en esta sesión.
          </p>
        )}
      </div>

      {/* Modales */}
      {setupOpen && <ProfileSetup onClose={() => setSetupOpen(false)} onCreate={createProfile} />}
      {cutSrc && (
        <CutModal
          src={cutSrc}
          onCancel={() => setCutSrc(null)}
          onDone={(prenda) => {
            patchActive((p) => ({ ...p, clothes: [...p.clothes, prenda] }));
            setCutSrc(null);
            setFlash("👗 ¡Prenda guardada!");
            setTimeout(() => setFlash(""), 2200);
          }}
        />
      )}
      {saveOpen && active && (
        <Modal>
          <div className="flex flex-col gap-4 items-center pt-1">
            <h2 className="font-display text-xl font-extrabold text-ink-700">Guardar outfit 💾</h2>
            <input
              value={saveName}
              onChange={(e) => setSaveName(e.target.value)}
              placeholder={`Outfit ${active.outfits.length + 1}`}
              maxLength={24}
              className="w-full rounded-2xl px-4 py-3.5 text-lg font-bold outline-none border-2 border-blush-200 bg-blush-100 text-ink-700 transition-colors focus:border-rose-400 focus:bg-white"
            />
            <div className="flex gap-3">
              <BigBtn color="bg-neutral-300" onClick={() => setSaveOpen(false)}>Cancelar</BigBtn>
              <BigBtn onClick={saveOutfit} disabled={saving}>{saving ? "Guardando…" : "¡Guardar! ✨"}</BigBtn>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
