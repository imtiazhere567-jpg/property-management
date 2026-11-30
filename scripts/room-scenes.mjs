/**
 * Draws the demo condition photos: one SVG per room, "before" (clean) and "after" (move-out, with damage).
 * scripts/make-room-photos.mjs renders them to JPEG in public/demo/rooms.
 */

const W = 1200;
const H = 900;
// Room box in perspective: back wall corners.
const BX1 = 300, BY1 = 170, BX2 = 900, BY2 = 600;

const defs = `
<defs>
  <linearGradient id="ceil" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f4f1ec"/><stop offset="1" stop-color="#e9e4dc"/></linearGradient>
  <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9cc7ea"/><stop offset="1" stop-color="#dcecf7"/></linearGradient>
  <linearGradient id="shadeL" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#000" stop-opacity=".16"/><stop offset="1" stop-color="#000" stop-opacity="0"/></linearGradient>
  <linearGradient id="shadeR" x1="1" y1="0" x2="0" y2="0"><stop offset="0" stop-color="#000" stop-opacity=".12"/><stop offset="1" stop-color="#000" stop-opacity="0"/></linearGradient>
  <linearGradient id="floorShade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity=".12"/><stop offset="1" stop-color="#000" stop-opacity="0"/></linearGradient>
  <radialGradient id="light" cx=".5" cy=".25" r=".8"><stop offset="0" stop-color="#fff" stop-opacity=".28"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
  <radialGradient id="stain" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#5a2a1a" stop-opacity=".85"/><stop offset=".7" stop-color="#6b3420" stop-opacity=".6"/><stop offset="1" stop-color="#6b3420" stop-opacity="0"/></radialGradient>
  <radialGradient id="burn" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#140c06"/><stop offset=".55" stop-color="#3a2414" stop-opacity=".85"/><stop offset="1" stop-color="#6b4a2a" stop-opacity="0"/></radialGradient>
  <filter id="grain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="4"/><feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 .07 0"/><feComposite in2="SourceGraphic" operator="in"/></filter>
  <filter id="soft"><feGaussianBlur stdDeviation="6"/></filter>
</defs>`;

/** The empty room: walls, ceiling, floor, light. */
function shell({ wall = "#e8dccb", side = "#dccdb8", floor = "#b98a5e", floorLines = "planks", lineColor = "#9c6f47" }) {
  let lines = "";
  if (floorLines === "planks") {
    for (let i = 1; i < 12; i++) {
      const xb = BX1 + ((BX2 - BX1) * i) / 12;
      const xf = (W * i) / 12;
      lines += `<line x1="${xb}" y1="${BY2}" x2="${xf}" y2="${H}" stroke="${lineColor}" stroke-width="2" opacity=".55"/>`;
    }
  } else if (floorLines === "tiles") {
    for (let i = 1; i < 8; i++) {
      const xb = BX1 + ((BX2 - BX1) * i) / 8;
      const xf = (W * i) / 8;
      lines += `<line x1="${xb}" y1="${BY2}" x2="${xf}" y2="${H}" stroke="${lineColor}" stroke-width="3"/>`;
    }
    for (const t of [0.12, 0.28, 0.5, 0.78]) {
      const y = BY2 + (H - BY2) * t;
      const xl = BX1 - BX1 * t;
      const xr = BX2 + (W - BX2) * t;
      lines += `<line x1="${xl}" y1="${y}" x2="${xr}" y2="${y}" stroke="${lineColor}" stroke-width="3"/>`;
    }
  }
  return `
  <rect width="${W}" height="${H}" fill="${wall}"/>
  <polygon points="0,0 ${W},0 ${BX2},${BY1} ${BX1},${BY1}" fill="url(#ceil)"/>
  <polygon points="0,0 ${BX1},${BY1} ${BX1},${BY2} 0,${H}" fill="${side}"/>
  <polygon points="0,0 ${BX1},${BY1} ${BX1},${BY2} 0,${H}" fill="url(#shadeL)"/>
  <polygon points="${W},0 ${BX2},${BY1} ${BX2},${BY2} ${W},${H}" fill="${side}"/>
  <polygon points="${W},0 ${BX2},${BY1} ${BX2},${BY2} ${W},${H}" fill="url(#shadeR)"/>
  <rect x="${BX1}" y="${BY1}" width="${BX2 - BX1}" height="${BY2 - BY1}" fill="${wall}"/>
  <polygon points="0,${H} ${BX1},${BY2} ${BX2},${BY2} ${W},${H}" fill="${floor}"/>
  ${lines}
  <polygon points="0,${H} ${BX1},${BY2} ${BX2},${BY2} ${W},${H}" fill="url(#floorShade)"/>
  <rect x="${BX1}" y="${BY2 - 14}" width="${BX2 - BX1}" height="14" fill="#f7f3ec"/>
  <polygon points="0,${H - 30} ${BX1},${BY2 - 14} ${BX1},${BY2} 0,${H}" fill="#efe9df"/>
  <polygon points="${W},${H - 30} ${BX2},${BY2 - 14} ${BX2},${BY2} ${W},${H}" fill="#e8e1d5"/>
  <ellipse cx="600" cy="110" rx="70" ry="14" fill="#fffaf0"/>
  <rect width="${W}" height="${H}" fill="url(#light)"/>`;
}

function windowOn(x, y, w, h, { blind = false } = {}) {
  let s = `<rect x="${x - 10}" y="${y - 10}" width="${w + 20}" height="${h + 20}" fill="#f9f6f0"/>
  <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#sky)"/>
  <path d="M${x} ${y + h * 0.75} q${w * 0.2} -40 ${w * 0.45} -10 t${w * 0.55} -20 V${y + h} H${x}z" fill="#8fb98a"/>
  <rect x="${x + w / 2 - 4}" y="${y}" width="8" height="${h}" fill="#f9f6f0"/>
  <rect x="${x}" y="${y + h / 2 - 4}" width="${w}" height="8" fill="#f9f6f0"/>
  <rect x="${x - 18}" y="${y + h + 8}" width="${w + 36}" height="12" fill="#efe8dc"/>`;
  if (blind) for (let i = 0; i < 9; i++) s += `<rect x="${x}" y="${y + i * 9}" width="${w}" height="6" fill="#f3eee6" opacity=".95"/>`;
  return s;
}

function frame(x, y, w, h, art = "#c9876a") {
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#3b2c22"/><rect x="${x + 8}" y="${y + 8}" width="${w - 16}" height="${h - 16}" fill="#f5efe6"/>
  <circle cx="${x + w * 0.35}" cy="${y + h * 0.45}" r="${h * 0.18}" fill="${art}"/><path d="M${x + 12} ${y + h - 14} L${x + w * 0.45} ${y + h * 0.5} L${x + w - 12} ${y + h - 14}z" fill="#6f8f72"/>`;
}

function plant(x, y) {
  return `<path d="M${x - 26} ${y} h52 l-8 60 h-36z" fill="#b5653e"/>
  <g fill="#4f7a4c"><ellipse cx="${x}" cy="${y - 50}" rx="16" ry="48"/><ellipse cx="${x - 30}" cy="${y - 30}" rx="12" ry="38" transform="rotate(-30 ${x - 30} ${y - 30})"/><ellipse cx="${x + 30}" cy="${y - 30}" rx="12" ry="38" transform="rotate(30 ${x + 30} ${y - 30})"/></g>`;
}

/* ---------- damage marks ---------- */

function wallHole(cx, cy, r = 34) {
  const pts = Array.from({ length: 14 }, (_, i) => {
    const a = (i / 14) * Math.PI * 2;
    const rr = r * (0.7 + ((i * 37) % 10) / 22);
    return `${(cx + Math.cos(a) * rr).toFixed(1)},${(cy + Math.sin(a) * rr * 0.85).toFixed(1)}`;
  }).join(" ");
  return `<g>
    <polygon points="${pts}" fill="#2a2018"/>
    <polygon points="${pts}" fill="none" stroke="#fffaf2" stroke-width="5" opacity=".8"/>
    <path d="M${cx + r} ${cy - 6} l34 -18 l14 6 M${cx - r} ${cy + 4} l-40 10 l-12 18 M${cx + 6} ${cy + r * 0.8} l8 36 l-10 20 M${cx - 8} ${cy - r * 0.8} l-6 -30" stroke="#6d5a49" stroke-width="2.5" fill="none"/>
    <circle cx="${cx - 4}" cy="${cy + 2}" r="${r * 0.35}" fill="#120c08"/>
  </g>`;
}
const stain = (cx, cy, rx, ry) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="url(#stain)"/><ellipse cx="${cx + rx * 0.7}" cy="${cy + ry * 0.4}" rx="${rx * 0.28}" ry="${ry * 0.3}" fill="url(#stain)"/><ellipse cx="${cx - rx * 0.9}" cy="${cy - ry * 0.2}" rx="${rx * 0.18}" ry="${ry * 0.2}" fill="url(#stain)"/>`;
const scuffs = (x, y) => `<g stroke="#8b7b6a" stroke-width="3" stroke-linecap="round" opacity=".45"><path d="M${x} ${y} l40 -6"/><path d="M${x + 14} ${y + 12} l52 -4"/><path d="M${x + 60} ${y + 4} l26 -3"/><path d="M${x + 8} ${y + 24} l30 -2"/></g>`;
const nailHoles = (pts) => pts.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.2" fill="#4a3c30"/><circle cx="${x}" cy="${y}" r="6" fill="none" stroke="#cbbca8" stroke-width="1.5"/>`).join("");
const crack = (x, y, s = 1, color = "#3d3d3d", w = 2.5) =>
  `<path d="M${x} ${y} l${22 * s} ${30 * s} l${-10 * s} ${26 * s} l${28 * s} ${34 * s} M${x + 22 * s} ${y + 30 * s} l${30 * s} ${-8 * s} l${18 * s} ${20 * s} M${x + 12 * s} ${y + 56 * s} l${-26 * s} ${18 * s}" stroke="${color}" stroke-width="${w}" fill="none" stroke-linejoin="round"/>`;
const burn = (cx, cy, rx, ry) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="url(#burn)"/>`;
const gouge = (x, y) => `<path d="M${x} ${y} q60 -10 130 6 q-60 2 -130 -6z" fill="#3a2414"/><path d="M${x + 20} ${y + 20} q50 -6 110 8" stroke="#3a2414" stroke-width="5" fill="none"/>`;

/* ---------- rooms ---------- */

function living(after) {
  return `${shell({ wall: "#ece2d3", side: "#ddd0bd", floor: "#b88c62" })}
  ${windowOn(640, 230, 200, 170)}
  ${frame(370, 230, 170, 120)}
  <!-- rug -->
  <polygon points="250,780 420,650 820,650 980,780" fill="#c9b79a"/>
  <polygon points="275,770 432,660 808,660 955,770" fill="none" stroke="#a8916f" stroke-width="5"/>
  <!-- sofa -->
  <rect x="360" y="440" width="420" height="120" rx="18" fill="#6f7f8a"/>
  <rect x="380" y="410" width="380" height="80" rx="16" fill="#7c8d98"/>
  <rect x="340" y="450" width="50" height="120" rx="14" fill="#65737d"/>
  <rect x="750" y="450" width="50" height="120" rx="14" fill="#65737d"/>
  <rect x="400" y="470" width="160" height="50" rx="10" fill="#8797a2"/><rect x="580" y="470" width="160" height="50" rx="10" fill="#8797a2"/>
  <rect x="460" y="425" width="70" height="55" rx="10" fill="#d9a184"/>
  <!-- coffee table -->
  <polygon points="470,700 520,660 700,660 750,700" fill="#5a4030"/><rect x="480" y="700" width="260" height="14" fill="#4a3426"/>
  <rect x="560" y="664" width="40" height="22" rx="4" fill="#e8dfd0"/>
  ${plant(860, 560)}
  ${after ? `${wallHole(585, 360, 30)}${stain(560, 740, 90, 34)}${scuffs(820, 470)}` : ""}`;
}

function kitchen(after) {
  let doors = "";
  for (let i = 0; i < 5; i++) {
    const x = 330 + i * 110;
    const broken = after && i === 3;
    doors += broken
      ? `<rect x="${x}" y="470" width="100" height="110" fill="#2f2a26"/><g transform="rotate(14 ${x} 470)"><rect x="${x + 4}" y="474" width="92" height="102" fill="#f2ede4" stroke="#cfc6b6" stroke-width="3"/><rect x="${x + 70}" y="510" width="6" height="30" rx="3" fill="#8a8a8a"/></g>`
      : `<rect x="${x + 4}" y="474" width="92" height="102" fill="#f2ede4" stroke="#cfc6b6" stroke-width="3"/><rect x="${x + 72}" y="505" width="6" height="30" rx="3" fill="#8a8a8a"/>`;
  }
  let uppers = "";
  for (let i = 0; i < 4; i++) uppers += `<rect x="${340 + i * 140}" y="190" width="130" height="140" fill="#f2ede4" stroke="#cfc6b6" stroke-width="3"/><rect x="${450 + i * 140}" y="290" width="6" height="26" rx="3" fill="#8a8a8a"/>`;
  return `${shell({ wall: "#e9e6df", side: "#dcd7cd", floor: "#d9d2c4", floorLines: "tiles", lineColor: "#bfb6a6" })}
  <!-- backsplash -->
  <rect x="${BX1}" y="340" width="${BX2 - BX1}" height="110" fill="#d6e2e6"/>
  ${Array.from({ length: 12 }, (_, i) => `<line x1="${BX1 + i * 50}" y1="340" x2="${BX1 + i * 50}" y2="450" stroke="#b8c8ce" stroke-width="2"/>`).join("")}
  <line x1="${BX1}" y1="395" x2="${BX2}" y2="395" stroke="#b8c8ce" stroke-width="2"/>
  ${uppers}
  <!-- counter -->
  <rect x="${BX1 + 10}" y="450" width="${BX2 - BX1 - 20}" height="22" fill="#5d5550"/>
  ${doors}
  <!-- sink -->
  <rect x="520" y="452" width="150" height="10" rx="4" fill="#b7bcc0"/><path d="M590 452 v-50 q0 -16 20 -16 h16" stroke="#9aa0a5" stroke-width="7" fill="none"/>
  <!-- fridge -->
  <polygon points="940,180 1110,110 1110,820 940,700" fill="#d6d9db"/><line x1="940" y1="380" x2="1110" y2="360" stroke="#b4b8bb" stroke-width="4"/>
  <rect x="955" y="260" width="8" height="70" rx="4" fill="#9aa0a5"/>
  <rect x="380" y="430" width="70" height="20" rx="4" fill="#c98a5a"/><circle cx="760" cy="436" r="14" fill="#7a9a6a"/>
  ${after ? `${burn(600, 462, 70, 11)}${burn(420, 461, 40, 8)}${scuffs(360, 620)}` : ""}`;
}

function bedroom(after) {
  return `${shell({ wall: "#e6dfe6", side: "#d8cfd8", floor: "#cbbfae", floorLines: "none" })}
  <polygon points="0,${H} ${BX1},${BY2} ${BX2},${BY2} ${W},${H}" fill="#c6b9a7" filter="url(#grain)"/>
  ${windowOn(360, 230, 180, 160, { blind: false })}
  ${after ? "" : frame(700, 250, 120, 90, "#b8869a")}
  <!-- headboard + bed -->
  <rect x="560" y="360" width="300" height="130" rx="14" fill="#7d6a5c"/>
  <polygon points="520,720 560,470 860,470 920,720" fill="#f1ece4"/>
  <polygon points="520,720 560,470 860,470 920,720" fill="none" stroke="#ddd4c6" stroke-width="3"/>
  <polygon points="540,720 600,560 900,560 920,720" fill="#a9b8c7"/>
  <rect x="590" y="480" width="110" height="50" rx="14" fill="#fffaf2"/><rect x="720" y="480" width="110" height="50" rx="14" fill="#fffaf2"/>
  <!-- nightstand + lamp -->
  <rect x="440" y="480" width="90" height="90" fill="#8a7462"/><rect x="452" y="500" width="66" height="8" fill="#6c584a"/>
  <path d="M465 480 l10 -60 h20 l10 60z" fill="#f4e3c6"/><rect x="482" y="420" width="6" height="0" fill="#000"/>
  <!-- dresser -->
  <polygon points="120,560 260,500 260,690 120,780" fill="#9a8270"/><line x1="120" y1="640" x2="260" y2="590" stroke="#7d6858" stroke-width="3"/><line x1="120" y1="710" x2="260" y2="645" stroke="#7d6858" stroke-width="3"/>
  ${after ? `${stain(380, 800, 110, 40)}${nailHoles([[730, 270], [790, 268], [760, 320]])}${crack(390, 240, 1.4, "#ffffff", 3)}` : ""}`;
}

function bathroom(after) {
  let tiles = "";
  for (let i = 0; i <= 12; i++) tiles += `<line x1="${BX1 + i * 50}" y1="${BY1}" x2="${BX1 + i * 50}" y2="${BY2}" stroke="#c8d3d6" stroke-width="2"/>`;
  for (let j = 0; j <= 9; j++) tiles += `<line x1="${BX1}" y1="${BY1 + j * 48}" x2="${BX2}" y2="${BY1 + j * 48}" stroke="#c8d3d6" stroke-width="2"/>`;
  return `${shell({ wall: "#e3ecee", side: "#d4dfe2", floor: "#e4e0d8", floorLines: "tiles", lineColor: "#c5bfb3" })}
  ${tiles}
  <!-- mirror + vanity -->
  <rect x="380" y="220" width="200" height="170" rx="10" fill="#b9cfd8" stroke="#9fb0b7" stroke-width="6"/>
  <path d="M400 240 l60 60 M430 230 l80 80" stroke="#e6f1f5" stroke-width="10" opacity=".6"/>
  <rect x="360" y="420" width="240" height="24" fill="#f7f7f4"/><rect x="370" y="444" width="220" height="140" fill="#7b8b8f"/>
  <ellipse cx="480" cy="430" rx="60" ry="8" fill="#d9e1e3"/><path d="M480 420 v-26 h18" stroke="#9aa0a5" stroke-width="6" fill="none"/>
  <!-- toilet -->
  <rect x="650" y="420" width="80" height="100" rx="10" fill="#fbfbf9"/><ellipse cx="690" cy="545" rx="55" ry="26" fill="#fbfbf9"/><rect x="665" y="545" width="50" height="50" fill="#f0f0ec"/>
  <!-- tub -->
  <polygon points="920,520 1150,450 1150,760 920,700" fill="#fbfbf9"/><polygon points="935,530 1135,470 1135,560 935,600" fill="#dfe9ec"/>
  <rect x="420" y="600" width="140" height="60" rx="30" fill="#8fb1c0" opacity=".8"/>
  ${after ? `${crack(410, 236, 1.6, "#4b5a60", 3)}${crack(620, 760, 2, "#5b544a", 3.5)}${scuffs(380, 590)}` : ""}`;
}

function shopfloor(after) {
  let shelves = "";
  for (const x of [340, 520, 700]) {
    shelves += `<rect x="${x}" y="300" width="150" height="270" fill="#8b6f58"/>`;
    for (let k = 0; k < 4; k++) {
      const y = 330 + k * 62;
      const broken = after && x === 520 && k === 2;
      shelves += broken
        ? `<path d="M${x + 6} ${y + 40} l138 26" stroke="#5c4636" stroke-width="10"/><rect x="${x + 30}" y="${y + 50}" width="26" height="20" fill="#c2553a" transform="rotate(20 ${x + 30} ${y + 50})"/>`
        : `<rect x="${x + 6}" y="${y + 40}" width="138" height="8" fill="#5c4636"/>${[0, 1, 2, 3].map((n) => `<rect x="${x + 14 + n * 32}" y="${y + 10}" width="24" height="30" rx="3" fill="${["#c2553a", "#e0b54c", "#5a8a8f", "#7a6aa0"][(n + k) % 4]}"/>`).join("")}`;
    }
  }
  return `${shell({ wall: "#efe9df", side: "#e1d8ca", floor: "#a77c52", lineColor: "#8a603a" })}
  ${shelves}
  <rect x="340" y="200" width="510" height="70" fill="#b54a1f"/><text x="595" y="248" font-family="Arial" font-size="38" font-weight="700" fill="#fff" text-anchor="middle">SALE  ·  NEW IN</text>
  <!-- counter -->
  <polygon points="120,620 300,560 300,760 120,860" fill="#5a4030"/><polygon points="120,620 300,560 330,566 150,628" fill="#7a5a44"/>
  <rect x="200" y="540" width="60" height="40" rx="4" fill="#2b2b2b"/>
  <g fill="#fff6dd"><circle cx="420" cy="150" r="16"/><circle cx="600" cy="150" r="16"/><circle cx="780" cy="150" r="16"/></g>
  ${after ? `${gouge(560, 760)}${scuffs(860, 520)}${stain(980, 820, 70, 22)}` : ""}`;
}

function storefront(after) {
  return `<rect width="${W}" height="${H}" fill="#cfd8de"/>
  <rect x="0" y="0" width="${W}" height="170" fill="url(#sky)"/>
  <rect x="80" y="150" width="1040" height="610" fill="#d8c4a8"/>
  ${Array.from({ length: 14 }, (_, j) => `<line x1="80" y1="${150 + j * 44}" x2="1120" y2="${150 + j * 44}" stroke="#c4ad8e" stroke-width="2"/>`).join("")}
  <rect x="150" y="190" width="900" height="90" fill="#231a14"/><text x="600" y="250" font-family="Georgia" font-size="52" font-weight="700" fill="#f2a27a" text-anchor="middle">Ramirez Phone &amp; Repair</text>
  <rect x="150" y="310" width="900" height="420" fill="#4a4a48"/>
  <rect x="165" y="325" width="400" height="390" fill="#a9c4d2"/><rect x="635" y="325" width="400" height="390" fill="#a9c4d2"/>
  <rect x="575" y="400" width="50" height="315" fill="#6c6c6a"/>
  <path d="M190 350 l120 120 M260 340 l140 140 M680 350 l120 120 M750 340 l140 140" stroke="#e6f0f5" stroke-width="16" opacity=".45"/>
  <rect x="230" y="560" width="260" height="120" fill="#e9e3d8"/><rect x="700" y="560" width="260" height="120" fill="#e9e3d8"/>
  <rect x="0" y="760" width="${W}" height="140" fill="#b9b6b0"/>${Array.from({ length: 8 }, (_, i) => `<line x1="${i * 160}" y1="760" x2="${i * 160 - 60}" y2="900" stroke="#a19e98" stroke-width="3"/>`).join("")}
  ${plant(130, 760)}${plant(1070, 760)}
  ${after ? `${crack(720, 380, 2.4, "#ffffff", 4)}${crack(760, 430, 1.6, "#ffffff", 3)}<rect x="150" y="190" width="900" height="90" fill="#fff" opacity=".18"/>` : ""}`;
}

export const ROOMS = {
  living: { label: "Living room", draw: living },
  kitchen: { label: "Kitchen", draw: kitchen },
  bedroom: { label: "Bedroom", draw: bedroom },
  bathroom: { label: "Bathroom", draw: bathroom },
  shopfloor: { label: "Sales floor", draw: shopfloor },
  storefront: { label: "Storefront", draw: storefront },
};

export function roomSvg(room, after) {
  const body = ROOMS[room].draw(after);
  // A slightly different exposure for the move-out photo, like a second camera visit.
  const tone = after ? `<rect width="${W}" height="${H}" fill="#1a1208" opacity=".05"/>` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${defs}${body}${tone}<rect width="${W}" height="${H}" filter="url(#grain)" opacity=".5"/></svg>`;
}
