// Pure color conversion: HEX <-> RGB <-> HSL (+ HSV). No dependencies.
// Accepted input (JSON body):
//   { "color": "#FF5733" } | { "color": "rgb(255, 87, 51)" } | { "color": "hsl(11, 100%, 60%)" }
//   { "hex": "#FF5733" }   | { "rgb": { "r": 255, "g": 87, "b": 51 } } | { "rgb": [255, 87, 51] }
//   { "hsl": { "h": 11, "s": 100, "l": 60 } }

function badRequest(message) {
  const e = new Error(message);
  e.status = 400;
  return e;
}

const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
const round = (v, dp = 0) => {
  const f = 10 ** dp;
  return Math.round(v * f) / f;
};

function parseHex(str) {
  let h = String(str).trim().replace(/^#/, "");
  if (!/^[0-9a-fA-F]{3,8}$/.test(h) || ![3, 4, 6, 8].includes(h.length)) {
    throw badRequest(`'${str}' is not a valid hex color. Use #RGB, #RRGGBB or #RRGGBBAA.`);
  }
  if (h.length <= 4) h = [...h].map((c) => c + c).join("");
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  const a = h.length === 8 ? round(parseInt(h.slice(6, 8), 16) / 255, 2) : 1;
  return { r, g, b, a };
}

function parseColorString(str) {
  const s = String(str).trim();
  if (s.startsWith("#") || /^[0-9a-fA-F]{6}$/.test(s)) return parseHex(s);
  let m = s.match(/^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*(?:,\s*([\d.]+)\s*)?\)$/i);
  if (m) {
    return {
      r: clamp(+m[1], 0, 255), g: clamp(+m[2], 0, 255), b: clamp(+m[3], 0, 255),
      a: m[4] !== undefined ? clamp(parseFloat(m[4]), 0, 1) : 1,
    };
  }
  m = s.match(/^hsla?\(\s*([\d.]+)\s*,\s*([\d.]+)%\s*,\s*([\d.]+)%\s*(?:,\s*([\d.]+)\s*)?\)$/i);
  if (m) {
    const { r, g, b } = hslToRgb(+m[1], +m[2], +m[3]);
    return { r, g, b, a: m[4] !== undefined ? clamp(parseFloat(m[4]), 0, 1) : 1 };
  }
  throw badRequest(`Could not parse color '${str}'. Use a hex (#FF5733), rgb(...) or hsl(...) value.`);
}

function hslToRgb(h, s, l) {
  h = ((h % 360) + 360) % 360;
  s = clamp(s, 0, 100) / 100;
  l = clamp(l, 0, 100) / 100;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let rgb;
  if (h < 60) rgb = [c, x, 0];
  else if (h < 120) rgb = [x, c, 0];
  else if (h < 180) rgb = [0, c, x];
  else if (h < 240) rgb = [0, x, c];
  else if (h < 300) rgb = [x, 0, c];
  else rgb = [c, 0, x];
  return {
    r: Math.round((rgb[0] + m) * 255),
    g: Math.round((rgb[1] + m) * 255),
    b: Math.round((rgb[2] + m) * 255),
  };
}

function rgbToHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l: round(l * 100, 1) };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h;
  if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
  else if (max === g) h = ((b - r) / d + 2) * 60;
  else h = ((r - g) / d + 4) * 60;
  return { h: round(h, 1), s: round(s * 100, 1), l: round(l * 100, 1) };
}

function rgbToHsv(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
    else if (max === g) h = ((b - r) / d + 2) * 60;
    else h = ((r - g) / d + 4) * 60;
  }
  return {
    h: round(h, 1),
    s: round((max === 0 ? 0 : d / max) * 100, 1),
    v: round(max * 100, 1),
  };
}

function toHex(r, g, b, a) {
  const p = (v) => v.toString(16).padStart(2, "0").toUpperCase();
  return `#${p(r)}${p(g)}${p(b)}${a < 1 ? p(Math.round(a * 255)) : ""}`;
}

function normalizeInput(input) {
  if (input === null || typeof input !== "object") {
    throw badRequest("Send a JSON body with 'color', 'hex', 'rgb' or 'hsl'.");
  }
  if (typeof input.color === "string") return parseColorString(input.color);
  if (typeof input.hex === "string") return parseHex(input.hex);
  if (input.rgb !== undefined) {
    const rgb = Array.isArray(input.rgb)
      ? { r: input.rgb[0], g: input.rgb[1], b: input.rgb[2], a: input.rgb[3] }
      : input.rgb;
    const { r, g, b } = rgb || {};
    if (![r, g, b].every((v) => Number.isFinite(v))) {
      throw badRequest("'rgb' needs numeric r, g and b (0-255).");
    }
    return {
      r: clamp(Math.round(r), 0, 255), g: clamp(Math.round(g), 0, 255), b: clamp(Math.round(b), 0, 255),
      a: rgb.a !== undefined ? clamp(Number(rgb.a), 0, 1) : 1,
    };
  }
  if (input.hsl !== undefined) {
    const { h, s, l } = input.hsl || {};
    if (![h, s, l].every((v) => Number.isFinite(v))) {
      throw badRequest("'hsl' needs numeric h (0-360), s and l (0-100).");
    }
    return { ...hslToRgb(h, s, l), a: input.hsl.a !== undefined ? clamp(Number(input.hsl.a), 0, 1) : 1 };
  }
  throw badRequest("Send one of: 'color' (string), 'hex', 'rgb' or 'hsl'.");
}

export function convertColor(input) {
  const { r, g, b, a } = normalizeInput(input);
  const hsl = rgbToHsl(r, g, b);
  const hsv = rgbToHsv(r, g, b);
  const result = {
    hex: toHex(r, g, b, a),
    rgb: { r, g, b },
    rgbString: a < 1 ? `rgba(${r}, ${g}, ${b}, ${a})` : `rgb(${r}, ${g}, ${b})`,
    hsl,
    hslString: a < 1 ? `hsla(${hsl.h}, ${hsl.s}%, ${hsl.l}%, ${a})` : `hsl(${hsl.h}, ${hsl.s}%, ${hsl.l}%)`,
    hsv,
  };
  if (a < 1) result.alpha = a;
  return result;
}
