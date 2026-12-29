// Nine original body styles built from boxes. No real brand names, badges or logos.
type Style = {
  name: string;
  len: number; wid: number; base: number; body: number; // length, width, ride height, body height
  cab: number; cabLen: number; cabZ: number; // cabin height, length, offset
  wheel: number; color?: string; extra?: "wing" | "blower" | "neon" | "chrome" | "rack" | "armor" | "stripe";
};
export const CAR_STYLES: Style[] = [
  { name: "Hypercar", len: 4.6, wid: 2.1, base: 0.24, body: 0.38, cab: 0.36, cabLen: 1.7, cabZ: -0.2, wheel: 0.37, color: "#3a4049", extra: "wing" },
  { name: "Muscle", len: 5.0, wid: 1.98, base: 0.34, body: 0.55, cab: 0.45, cabLen: 1.9, cabZ: -0.6, wheel: 0.41, color: "#1c1d20", extra: "blower" },
  { name: "Drift racer", len: 4.5, wid: 1.95, base: 0.26, body: 0.55, cab: 0.48, cabLen: 2.0, cabZ: -0.25, wheel: 0.37, color: "#6b2fc4", extra: "neon" },
  { name: "Executive sedan", len: 5.2, wid: 1.95, base: 0.34, body: 0.62, cab: 0.52, cabLen: 2.5, cabZ: -0.3, wheel: 0.38, color: "#14213d", extra: "chrome" },
  { name: "Trophy truck", len: 4.8, wid: 2.15, base: 0.8, body: 0.6, cab: 0.65, cabLen: 1.7, cabZ: 0.25, wheel: 0.62, color: "#a8946c", extra: "rack" },
  { name: "Classic coupe", len: 4.2, wid: 1.76, base: 0.3, body: 0.48, cab: 0.44, cabLen: 1.6, cabZ: -0.55, wheel: 0.36, color: "#7b1020", extra: "chrome" },
  { name: "Armoured truck", len: 5.3, wid: 2.3, base: 0.62, body: 0.9, cab: 0.8, cabLen: 3.0, cabZ: -0.55, wheel: 0.55, color: "#2a2d31", extra: "armor" },
  { name: "Lowrider", len: 5.3, wid: 1.98, base: 0.18, body: 0.52, cab: 0.42, cabLen: 2.0, cabZ: -0.35, wheel: 0.33, color: "#0f6b3c", extra: "stripe" },
  { name: "City hatch", len: 3.1, wid: 1.6, base: 0.3, body: 0.55, cab: 0.65, cabLen: 1.8, cabZ: -0.3, wheel: 0.3, color: "#f2cf1d" },
];
export const SPORT_STYLES = [0, 2, 5];
export const ROAD_STYLES = [1, 3, 4, 6, 7, 8];

type Box = (x: number, y: number, z: number, w: number, h: number, d: number, c: string) => void;

export function drawStyle(index: number, B: Box, G: Box, wheel: (x: number, y: number, z: number, r: number, w: number) => void) {
  const s = CAR_STYLES[index];
  const c = s.color ?? "#c0392b";
  const L = s.len, W = s.wid, top = s.base + s.body, roof = top + s.cab;
  B(0, s.base + 0.06, 0, W + 0.02, 0.14, L * 0.96, "#15171a");
  B(0, s.base + s.body / 2, 0, W, s.body, L, c);
  B(0, top + s.cab / 2, s.cabZ, W * 0.84, s.cab, s.cabLen, "#152230"); // windows
  B(0, roof, s.cabZ - 0.08, W * 0.8, 0.08, s.cabLen * 0.82, c);
  for (const side of [-1, 1]) {
    B(side * W * 0.42, top + s.cab / 2, s.cabZ - 0.05, 0.05, s.cab, 0.09, c);
    B(side * (W / 2 + 0.09), top + 0.08, s.cabZ + s.cabLen / 2, 0.16, 0.1, 0.2, c);
    G(side * (W / 2 - 0.32), top - 0.14, L / 2 + 0.02, 0.38, 0.13, 0.04, "#fff6c2");
    G(side * (W / 2 - 0.3), top - 0.14, -L / 2 - 0.02, 0.36, 0.11, 0.04, "#ff2b2b");
    for (const end of [-1, 1]) {
      wheel(side * W / 2, s.wheel, end * (L / 2 - s.wheel - 0.32), s.wheel, 0.3);
      B(side * (W / 2 + 0.01), s.wheel * 2 + 0.05, end * (L / 2 - s.wheel - 0.32), 0.12, 0.12, s.wheel * 2.3, s.extra === "armor" || s.extra === "rack" ? "#1a1b1e" : c);
    }
  }
  B(0, s.base + 0.14, L / 2 + 0.05, W * 0.96, 0.22, 0.12, "#202328");
  B(0, s.base + 0.14, -L / 2 - 0.05, W * 0.96, 0.22, 0.12, "#202328");
  switch (s.extra) {
    case "wing":
      B(0, top + 0.34, -L / 2 + 0.25, W * 0.95, 0.06, 0.42, "#111316");
      for (const x of [-0.6, 0.6]) B(x, top + 0.17, -L / 2 + 0.25, 0.08, 0.32, 0.1, "#111316");
      for (const x of [-W / 2, W / 2]) G(x, s.base + 0.12, 0, 0.03, 0.05, L * 0.5, "#35e0ff");
      break;
    case "blower":
      B(0, top + 0.16, L / 2 - 1.3, 0.55, 0.3, 0.7, "#b8bec6");
      B(0, top + 0.38, L / 2 - 1.2, 0.62, 0.14, 0.4, "#c0392b");
      for (const x of [-W / 2 - 0.08, W / 2 + 0.08]) B(x, s.base + 0.2, 0.5, 0.12, 0.12, 1.4, "#c9ced4");
      break;
    case "neon":
      B(0, top + 0.28, -L / 2 + 0.2, W * 0.92, 0.07, 0.36, c);
      for (const x of [-0.7, 0.7]) B(x, top + 0.13, -L / 2 + 0.2, 0.09, 0.26, 0.12, c);
      for (const x of [-W / 2 - 0.02, W / 2 + 0.02]) G(x, s.base, 0, 0.05, 0.05, L * 0.8, "#2f7bff");
      break;
    case "chrome":
      B(0, top - 0.18, L / 2 + 0.03, 0.75, 0.26, 0.05, "#cfd4da");
      for (const x of [-W / 2 - 0.01, W / 2 + 0.01]) B(x, top - 0.04, 0, 0.03, 0.05, L * 0.9, "#cfd4da");
      break;
    case "rack":
      G(0, roof + 0.16, s.cabZ + s.cabLen * 0.35, W * 0.75, 0.1, 0.08, "#fff6c2");
      B(0, top + 0.3, -L / 2 + 0.75, 0.85, 0.3, 0.85, "#17181a"); // spare tyre
      for (const x of [-W * 0.42, W * 0.42]) B(x, top + 0.45, -L / 2 + 1.1, 0.09, 0.9, 0.09, "#22252a");
      break;
    case "armor":
      B(0, s.base + 0.3, L / 2 + 0.18, W * 0.9, 0.5, 0.14, "#111214"); // ram bar
      B(0, roof + 0.12, s.cabZ, W * 0.55, 0.14, 1.2, "#111214");
      break;
    case "stripe":
      for (const x of [-W / 2 - 0.012, W / 2 + 0.012]) B(x, s.base + s.body * 0.6, 0, 0.02, 0.06, L * 0.92, "#d9b64a");
      B(0, top + 0.012, L / 2 - 0.9, 0.09, 0.02, 1.6, "#d9b64a");
      break;
  }
}
