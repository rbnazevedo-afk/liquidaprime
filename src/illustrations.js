// Ilustrações dos produtos de exemplo: /exemplo/<tipo>-<cor>.svg
const mix = (hex, target, amount) => '#' + [0, 2, 4].map((i) => {
  const v = parseInt(hex.slice(i, i + 2), 16);
  return Math.round(v + (target - v) * amount).toString(16).padStart(2, '0');
}).join('');

const DRAW = {
  camiseta: (c, d, l) => `
    <path d="M142 72 66 108 34 190l52 24 18-34v154q96 16 192 0V180l18 34 52-24-32-82-76-36q-58 46-116 0Z" fill="${c}"/>
    <path d="M142 72q58 46 116 0l-12-6q-46 34-92 0Z" fill="${d}"/>
    <path d="M104 180q4-34 14-58M296 180q-4-34-14-58" fill="none" stroke="${d}" stroke-width="4" stroke-linecap="round"/>
    <path d="M104 318q96 16 192 0v16q-96 16-192 0Z" fill="${d}" opacity=".5"/>
    <path d="M126 214q10 50 2 96M272 226q-12 46-4 84" fill="none" stroke="${l}" stroke-width="5" stroke-linecap="round" opacity=".5"/>`,
  moletom: (c, d, l) => `
    <path d="M140 88 72 118 40 290l48 12 22-92v130h180V210l22 92 48-12-32-172-68-30Z" fill="${c}"/>
    <path d="M140 90q-4-54 60-58 64 4 60 58-24 42-60 46-36-4-60-46Z" fill="${d}"/>
    <path d="M162 88q4-32 38-34 34 2 38 34-16 24-38 28-22-4-38-28Z" fill="${mix(d.slice(1), 0, 0.45)}"/>
    <path d="M184 128v56M216 128v56" stroke="${l}" stroke-width="5" stroke-linecap="round"/>
    <path d="M144 304l20-62h72l20 62Z" fill="${d}"/>
    <path d="M110 326h180v20H110ZM38 282l52 13-4 18-51-13ZM362 282l-52 13 4 18 51-13Z" fill="${d}"/>`,
  legging: (c, d, l) => `
    <path d="M134 44h132q14 76 4 150l-18 166h-40l-12-190-12 190h-40l-18-166q-10-74 4-150Z" fill="${c}"/>
    <path d="M134 44h132l4 40H130Z" fill="${d}"/>
    <path d="M200 90v80" stroke="${d}" stroke-width="4"/>
    <path d="M146 110q-8 70 8 140M254 110q8 70-8 140" fill="none" stroke="${l}" stroke-width="5" stroke-linecap="round" opacity=".6"/>`,
  short: (c, d, l) => `
    <path d="M110 96h180l42 190-104 18-28-110-28 110-104-18Z" fill="${c}"/>
    <path d="M110 96h180l7 32H103Z" fill="${d}"/>
    <path d="M190 128v44M210 128v38" stroke="${l}" stroke-width="5" stroke-linecap="round"/>
    <path d="M94 168 72 284M306 168l22 116" stroke="${l}" stroke-width="10" opacity=".75"/>
    <path d="M200 194v-60" stroke="${d}" stroke-width="4"/>`,
  tenis: (c, d, l) => `
    <path d="M40 262q4-70 24-112 24 14 54 2l30-22q34 56 92 76 60 14 104 26 24 10 22 46l-326 2Z" fill="${c}"/>
    <path d="M40 262q2-40 10-72 34 46 92 56 60 6 98-40 60 14 104 26 24 10 22 46l-326 2Z" fill="${d}" opacity=".38"/>
    <path d="M64 150q24 14 54 2l30-22 14 20q-18 30-52 32-34 0-52-14Z" fill="${d}"/>
    <path d="m166 168 22-22M186 186l20-24M208 202l18-24M230 212l14-24" stroke="${l}" stroke-width="8" stroke-linecap="round"/>
    <path d="M30 262q168 14 342-6 6 34-16 44-160 14-312 2-18-8-14-40Z" fill="#fbfbfa"/>
    <path d="M42 300q160 14 314 0l-4 14q-150 12-302 0Z" fill="${mix(d.slice(1), 0, 0.35)}"/>
    <path d="M66 280h52M146 284h52M226 284h52" stroke="#c9ced4" stroke-width="6" stroke-linecap="round"/>`,
  chinelo: (c, d, l) => `
    <path d="M36 262q30-34 92-28 96 10 188-22 46-10 52 26 2 36-44 46-130 30-250 18-42-6-38-40Z" fill="${d}"/>
    <path d="M36 250q30-34 92-28 96 10 188-22 46-10 52 22-2 26-44 34-130 28-250 18-42-6-38-24Z" fill="${mix(c.slice(1), 255, 0.18)}"/>
    <path d="M166 250q-4-84 72-110 66-8 84 70-72 34-156 40Z" fill="${c}"/>
    <path d="M190 226q10-44 56-58 34-4 48 28-50 22-104 30Z" fill="${l}" opacity=".35"/>`,
  perfume: (c, d, l) => `
    <rect x="166" y="46" width="68" height="62" rx="5" fill="#1d1f24"/>
    <path d="M176 54v46" stroke="#fff" stroke-width="5" opacity=".3"/>
    <rect x="178" y="108" width="44" height="18" fill="#d9a63a"/>
    <path d="M122 126h156q16 0 16 16v196q0 16-16 16H122q-16 0-16-16V142q0-16 16-16Z" fill="${l}"/>
    <path d="M120 176h160v152q0 12-12 12H132q-12 0-12-12Z" fill="${c}"/>
    <path d="M120 176h160v22q-80 20-160 0Z" fill="${d}" opacity=".35"/>
    <rect x="148" y="222" width="104" height="72" fill="#fffdf8"/>
    <path d="M166 246h68M178 266h44" stroke="${d}" stroke-width="6" stroke-linecap="round"/>
    <path d="M118 146v180" stroke="#fff" stroke-width="7" stroke-linecap="round" opacity=".6"/>`,
};

export function illustration(type, hex) {
  if (!Object.hasOwn(DRAW, type)) return null;
  const c = `#${hex}`;
  const light = parseInt(hex.slice(0, 2), 16) + parseInt(hex.slice(2, 4), 16) + parseInt(hex.slice(4, 6), 16) > 560;
  const body = DRAW[type](c, mix(hex, 0, light ? 0.16 : 0.32), mix(hex, 255, light ? 0.6 : 0.5));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" width="800" height="800">${body}</svg>`;
}
