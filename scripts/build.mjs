// Builds every hand-designed SVG in assets/ (light, dark, narrow, narrow-dark).
// Node built-ins only. Run from the repo root:  node scripts/build.mjs
// --still renders the reduced-motion state unconditionally (for screenshots); rebuild without it before committing.
import { writeFile, readFile, mkdir } from 'node:fs/promises';
import { THEMES, VARIANTS, STILL, EASE, text, packets, sheet, animator, svgDoc, pathLength, textWidth, esc, r } from './lib.mjs';

const ASSETS = new URL('../assets/', import.meta.url);
const warn = m => console.warn('WARN', m);
const fit = (s, size, max, mono, where) => { const w = textWidth(s, size, mono); if (w > max) warn(`${where}: "${s}" ~${Math.round(w)}px > ${max}px`); };

// =====================================================================================
// CONTENT. Every fact here must come from the verified content sheet. See MAINTENANCE.md.
// =====================================================================================
const HERO_LABEL = { wide: 'SWE @ RBC  ·  CS @ BROCKU  ·  TORONTO', narrow: 'SWE @ RBC · CS @ BROCKU' };
const PHRASES = ['AI agents at bank scale', 'Netcode for a 28M+ visit game', 'Physics-informed neural nets'];
const STAGES = [
  { key: 'games', label: 'Games', sub: 'Roblox · Luau' },
  { key: 'telemetry', label: 'Telemetry', sub: '2M+ req / month' },
  { key: 'pipelines', label: 'Pipelines', sub: 'BigQuery · Snowflake' },
  { key: 'agents', label: 'AI agents', sub: 'MCP · TypeScript' },
  { key: 'devs', label: 'Developers', sub: '40+ apps, 1 router' },
];
// Metric strips: 3 cells each. viz types are the cases in viz() below.
const STRIPS = {
  'stage-rbc': { color: 'rbc', cells: [
    { viz: 'shrink', value: '7h → 30m', label: 'nightly scan of 300k+ repos' },
    { viz: 'fanout', value: '40+ apps', label: 'behind one event router', vw: 150 },
    { viz: 'grid', value: '2,000+', label: 'agentic repos catalogued', vw: 200 },
  ] },
  'stage-shiloh': { color: 'shiloh', cells: [
    { viz: 'grow', value: '+62.5%', label: 'payer conversion' },
    { viz: 'tiles', value: '60 levels', label: 'procedural, from 20 elements' },
    { viz: 'line', value: '4.4M+', label: 'visits, Escape The Labryn', vw: 180 },
  ] },
  'stage-boltable': { color: 'boltable', cells: [
    { viz: 'fanin', value: '2M+ req/mo', label: 'telemetry from 300+ servers', vw: 150 },
    { viz: 'pass', value: '28M+', label: 'visits, GOAL CLASH netcode', vw: 140 },
    { viz: 'dots', value: '15', label: 'live titles, releases run' },
  ] },
  'education': { color: 'brock', cells: [
    { viz: 'ring', value: '3.89', label: "Major GPA · Dean's Honour List" },
    { viz: 'line', value: '$36K', label: 'scholarships · 4 years', vw: 150 },
    { viz: 'grid', value: '900+', label: 'CS Club · exec & dev lead', vw: 170 },
  ] },
};
// Project graph. glyph = key in GLYPHS (animated icons). hook = the one-line "what is it" (keep ≤ ~32 chars).
const PROJECTS = [
  { glyph: 'pinn', title: 'PINN research', metric: '0.0036 °C mean RMSE', hook: 'cooling ODE, no temp data', color: 'pipelines' },
  { glyph: 'csc', title: 'Brock CSC portal', metric: 'revocation 1 day → 15s', hook: 'led the dev team · brockcsc.ca', color: 'brock' },
  { glyph: 'ar', title: 'Git Out of Town', metric: '26-hour AR build', hook: 'paint real walls in AR', color: 'games' },
  { glyph: 'storefront', title: 'Storefront Lab', metric: '3 shopper agents > 8/10', hook: 'AI shoppers rate each redesign', color: 'agents' },
  { glyph: 'knapsack', title: 'Parallel Knapsack', metric: 'first OpenMPI version', hook: 'when does parallelism pay off?', color: 'telemetry' },
  { glyph: 'arc', title: 'ARC-AGI synthesis', metric: 'BFS · GBFS · A* search', hook: 'search over grid programs', color: 'devs' },
];

// ---------- stage icons (24x24 grid, stroked) ----------
const ICONS = {
  games: '<path d="M7 8h10a5 5 0 0 1 5 5v1.5a2.8 2.8 0 0 1-5 1.7L15.5 14h-7L7 16.2a2.8 2.8 0 0 1-5-1.7V13a5 5 0 0 1 5-5Z"/><path d="M7.5 10.5v3M6 12h3M16 11.2h.01M18 13h.01"/>',
  telemetry: '<path d="M2 12h4l2.5-6 4 12 3-8 1.5 2H22"/>',
  pipelines: '<ellipse cx="12" cy="5.5" rx="7.5" ry="2.8"/><path d="M4.5 5.5v13c0 1.5 3.4 2.8 7.5 2.8s7.5-1.3 7.5-2.8v-13M4.5 12c0 1.5 3.4 2.8 7.5 2.8s7.5-1.3 7.5-2.8"/>',
  agents: '<path d="M12 2.5v3M7 6h10a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V9a3 3 0 0 1 3-3Z"/><path d="M9.5 11.5h.01M14.5 11.5h.01M9.5 15h5"/>',
  devs: '<rect x="2.5" y="4.5" width="19" height="15" rx="3"/><path d="m7 10 3 2-3 2M12.5 15H17"/>',
};
const icon = (name, cx, cy, color, scale = 1) =>
  `<g transform="translate(${r(cx - 12 * scale)} ${r(cy - 12 * scale)}) scale(${scale})" stroke="${color}" stroke-width="${r(1.6 / scale)}" stroke-linecap="round" stroke-linejoin="round" fill="none">${ICONS[name]}</g>`;

// =====================================================================================
// HERO: kinetic name reveal + rotating tagline + dotted orb, then the system pipeline.
// =====================================================================================
function hero({ dark, narrow }) {
  const p = THEMES[dark ? 'dark' : 'light'], st = sheet(), A = animator('h');
  const G = STAGES.map(s => p[s.key]);           // five stage colours, orange -> green
  const NG = [p.telemetry, p.pipelines, p.agents]; // name gradient: the cool middle of the pipeline
  const orbO = dark ? 0.22 : 0.15;
  const W = narrow ? 340 : 846;
  const s = narrow
    ? { lab: 14, labY: 22, fs: 62, y1: 96, y2: 160, ry: 204, rfs: 18, sy: [202, 223, 244], sfs: 15, orb: [282, 92, 60], orb2: [270, 160, 32], field: [236, 28, 340, 168], ls: -2.4 }
    : { lab: 14, labY: 30, fs: 90, y1: 124, y2: 212, ry: 266, rfs: 22, sy: [266], sfs: 17, orb: [680, 150, 140], orb2: [574, 214, 96], field: [500, 0, 846, 290], ls: -3.6 };
  const labIn = A.anim(`from{opacity:0;transform:translateY(6px)}`, `.8s ${EASE} .05s both`);
  const rise1 = A.anim(`from{transform:translateY(${r(s.fs * 1.15)}px)}`, `1.1s ${EASE} .15s both`);
  const rise2 = A.anim(`from{transform:translateY(${r(s.fs * 1.15)}px)}`, `1.1s ${EASE} .32s both`);
  const flow = A.anim(`from{transform:translateX(0)}to{transform:translateX(-520px)}`, `14s linear infinite`);
  const drift = A.anim(`from{transform:translate(-26px,14px)}`, `16s ease-in-out infinite alternate`);
  const drift2 = A.anim(`from{transform:translate(22px,-12px)}`, `19s ease-in-out infinite alternate`);
  const arrowIn = A.anim(`from{opacity:0;transform:translateX(-10px)}`, `.7s ${EASE} .5s both`);
  A.raw(`@keyframes beat{0%,100%{opacity:1}50%{opacity:.25}}.beat{animation:beat 2.4s ease-in-out infinite}`);
  // Rotating tagline: three phrases share one cycle, each visible for a third of it.
  const per = 3.2, cyc = per * PHRASES.length, start = 0.6;
  A.raw(`.rot{opacity:0}.stk{display:none}@keyframes rot{0%{opacity:0;transform:translateY(${s.rfs}px)}4%,29%{opacity:1;transform:none}33.3%,100%{opacity:0;transform:translateY(-${s.rfs}px)}}`);
  PHRASES.forEach((_, i) => A.raw(`.r${i}{animation:rot ${cyc}s ${EASE} ${r(start + i * per)}s infinite both}`));
  // Ripple field: dots tinted with the stage gradient; a ring of brightness travels out from the orb every 6s.
  const [fx0, fy0, fx1, fy1] = s.field, sp = narrow ? 14 : 16;
  A.raw(`.rp{animation:rp 6s ease-in-out infinite;transform-box:fill-box;transform-origin:center}@keyframes rp{0%,26%,100%{opacity:.42;transform:scale(1)}8%{opacity:1;transform:scale(1.9)}}`);
  const buckets = new Set(); let field = '';
  for (let y = fy0 + sp / 2; y < fy1; y += sp) for (let x = fx0 + sp / 2; x < fx1; x += sp) {
    const b = Math.round(Math.hypot(x - s.orb[0], y - s.orb[1]) / sp); buckets.add(b);
    field += `<circle class="rp q${b}" cx="${r(x)}" cy="${r(y)}" r="${narrow ? 1.1 : 1.3}" fill="url(#fg)" opacity=".42"/>`;
  }
  for (const b of buckets) A.raw(`.q${b}{animation-delay:${r(1.2 + b * 0.13)}s}`);
  const tx = narrow ? 28 : 36, ay = s.ry - s.rfs * 0.34;
  const label = narrow ? HERO_LABEL.narrow : HERO_LABEL.wide;
  fit(label, s.lab, W - 20, true, 'hero label');
  PHRASES.forEach(ph => fit(ph, s.rfs, W - tx - 4, false, 'hero phrase'));

  let body = `<defs>
<radialGradient id="o1"><stop offset="0" stop-color="${p.agents}" stop-opacity="${r(orbO * 2.2)}"/><stop offset=".55" stop-color="${p.pipelines}" stop-opacity="${orbO}"/><stop offset="1" stop-color="${p.pipelines}" stop-opacity="0"/></radialGradient>
<radialGradient id="o2"><stop offset="0" stop-color="${p.telemetry}" stop-opacity="${r(orbO * 1.4)}"/><stop offset="1" stop-color="${p.telemetry}" stop-opacity="0"/></radialGradient>
<radialGradient id="fade" cx="${s.orb[0]}" cy="${s.orb[1]}" r="${r(s.orb[2] * (narrow ? 1.05 : 1.35))}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#000"/></radialGradient>
<mask id="dm"><rect width="${W}" height="${fy1}" fill="url(#fade)"/></mask>
<linearGradient id="fg" gradientUnits="userSpaceOnUse" x1="${fx0}" y1="${fy0}" x2="${fx1}" y2="${fy1}">${G.map((c, i) => `<stop offset="${i / 4}" stop-color="${c}"/>`).join('')}</linearGradient>
<linearGradient id="gn" x1="0" x2="520" y1="0" y2="0" gradientUnits="userSpaceOnUse" spreadMethod="repeat"><stop offset="0" stop-color="${NG[0]}"/><stop offset=".33" stop-color="${NG[1]}"/><stop offset=".66" stop-color="${NG[2]}"/><stop offset="1" stop-color="${NG[0]}"/></linearGradient>
<linearGradient id="gl" x1="0" x2="1"><stop offset="0" stop-color="${NG[0]}"/><stop offset="1" stop-color="${NG[2]}"/></linearGradient>
<clipPath id="l1"><rect x="0" y="${r(s.y1 - s.fs * 0.95)}" width="${W}" height="${r(s.fs * 1.22)}"/></clipPath>
<clipPath id="l2"><rect x="0" y="${r(s.y2 - s.fs * 0.95)}" width="${W}" height="${r(s.fs * 1.22)}"/></clipPath>
<clipPath id="gt"><text x="-4" y="${s.y2}" font-size="${s.fs}" font-weight="800" letter-spacing="${s.ls}">Gandhi</text></clipPath>
<clipPath id="rl"><rect x="0" y="${r(s.ry - s.rfs * 1.15)}" width="${W}" height="${r(s.rfs * 1.6)}"/></clipPath>
<linearGradient id="g" gradientUnits="userSpaceOnUse" ${narrow ? 'x1="0" y1="280" x2="0" y2="488"' : 'x1="85" y1="0" x2="761" y2="0"'}>${G.map((c, i) => `<stop offset="${i / 4}" stop-color="${c}"/>`).join('')}</linearGradient>
</defs>
<g class="${drift}"><circle cx="${s.orb[0]}" cy="${s.orb[1]}" r="${s.orb[2]}" fill="url(#o1)"/></g>
<g class="${drift2}"><circle cx="${s.orb2[0]}" cy="${s.orb2[1]}" r="${s.orb2[2]}" fill="url(#o2)"/></g>
<g mask="url(#dm)">${field}</g>
<g class="${labIn}"><circle cx="5" cy="${s.labY - 5}" r="4" fill="${p.devs}" class="beat"/><text class="m" x="17" y="${s.labY}" font-size="${s.lab}" letter-spacing="${narrow ? 0.6 : 2}" fill="${p.muted}">${esc(label)}</text></g>
<g clip-path="url(#l1)"><text class="${rise1}" x="-4" y="${s.y1}" font-size="${s.fs}" font-weight="800" letter-spacing="${s.ls}" fill="${p.fg}">Alaqmar</text></g>
<g clip-path="url(#l2)"><g class="${rise2}"><g clip-path="url(#gt)"><rect class="${flow}" x="-8" y="${r(s.y2 - s.fs)}" width="${W + 1100}" height="${r(s.fs * 1.2)}" fill="url(#gn)"/></g></g></g>
<path class="${arrowIn}" d="M2 ${r(ay)}h${narrow ? 15 : 20}m-6 -6 6 6-6 6" stroke="url(#gl)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
<g clip-path="url(#rl)" font-size="${s.rfs}" font-weight="500" fill="${p.fg}">${PHRASES.map((ph, i) => `<text class="rot r${i}" x="${tx}" y="${s.ry}">${esc(ph)}</text>`).join('')}</g>
<g class="stk" font-size="${s.sfs}" font-weight="500" fill="${p.fg}">${narrow ? PHRASES.map((ph, i) => `<text x="${tx}" y="${s.sy[i]}">${esc(ph)}</text>`).join('') : `<text x="${tx}" y="${s.sy[0]}">${PHRASES.map(esc).join(`<tspan fill="${p.muted}">  ·  </tspan>`)}</text>`}</g>`;

  // ---- the pipeline: the same system diagram as v2, sitting under the name ----
  st.add('draw', '@keyframes draw{from{stroke-dashoffset:var(--l)}to{stroke-dashoffset:0}}');
  st.add('ripple', `@keyframes ripple{0%{opacity:.55;transform:scale(1)}70%,100%{opacity:0;transform:scale(${narrow ? 1.4 : 1.6})}}.rip{transform-origin:center;animation:ripple 5s ease-out infinite}`);
  st.add('rise', `@keyframes rise{from{opacity:0;transform:translateY(10px)}}.in{animation:rise .8s ${EASE} both}`);
  const dl = v => ` style="animation-delay:${v}s"`;
  let H;
  if (!narrow) {
    const cy = 340, xs = STAGES.map((_, i) => 846 * (i + 0.5) / 5), R = 25; H = 432;
    const wire = `M${r(xs[0])} ${cy}H${r(xs[4])}`, L = Math.round(xs[4] - xs[0]);
    body += `<path d="${wire}" stroke="${p.line}" stroke-width="1.5" stroke-dasharray="${L}" class="anim" style="--l:${L};animation:draw 1.4s cubic-bezier(.4,0,.2,1) .7s both"/>`;
    body += `<g class="in"${dl(1.5)}>${packets(st, wire, { stroke: 'url(#g)', period: 113, dur: 2.6, width: 5, comet: [[14, 0.6], [30, 0.3], [52, 0.13]] })}</g>`;
    STAGES.forEach((sg, i) => {
      const x = xs[i], c = p[sg.key];
      fit(sg.sub, 13, 160, true, 'hero sub');
      body += `<g class="in"${dl(r(0.75 + i * 0.12))}>` +
        `<circle cx="${r(x)}" cy="${cy}" r="${R}" stroke="${c}" stroke-width="1.5" opacity="0" class="anim rip" style="animation-delay:${r(2.2 + i * 0.45)}s"/>` +
        `<circle cx="${r(x)}" cy="${cy}" r="${R}" fill="${p.bg}" stroke="${c}" stroke-width="1.5"/>` +
        `<circle cx="${r(x)}" cy="${cy}" r="${R - 5}" fill="${c}" opacity=".1"/>` + icon(sg.key, x, cy, c, 0.95) +
        text(x, cy + R + 25, sg.label, { size: 16, fill: p.fg, weight: 600, anchor: 'middle' }) +
        text(x, cy + R + 45, sg.sub, { size: 13, fill: p.muted, mono: true, anchor: 'middle' }) + '</g>';
    });
  } else {
    const x = 26, ys = STAGES.map((_, i) => 280 + i * 52), R = 18; H = ys[4] + R + 22;
    const wire = `M${x} ${ys[0]}V${ys[4]}`, L = ys[4] - ys[0];
    body += `<path d="${wire}" stroke="${p.line}" stroke-width="1.5" stroke-dasharray="${L}" class="anim" style="--l:${L};animation:draw 1.2s cubic-bezier(.4,0,.2,1) .7s both"/>`;
    body += `<g class="in"${dl(1.4)}>${packets(st, wire, { stroke: 'url(#g)', period: 52, dur: 2.2, width: 4.5, comet: [[9, 0.6], [18, 0.3], [28, 0.13]] })}</g>`;
    STAGES.forEach((sg, i) => {
      const y = ys[i], c = p[sg.key];
      fit(sg.label + sg.sub, 15, 280, false, 'hero narrow row');
      body += `<g class="in"${dl(r(0.75 + i * 0.1))}>` +
        `<circle cx="${x}" cy="${y}" r="${R}" stroke="${c}" stroke-width="1.5" opacity="0" class="anim rip" style="animation-delay:${r(2 + i * 0.45)}s"/>` +
        `<circle cx="${x}" cy="${y}" r="${R}" fill="${p.bg}" stroke="${c}" stroke-width="1.5"/>` +
        `<circle cx="${x}" cy="${y}" r="${R - 4}" fill="${c}" opacity=".1"/>` + icon(sg.key, x, y, c, 0.7) +
        text(x + 32, y + 5.5, sg.label, { size: 16, fill: p.fg, weight: 600 }) +
        text(x + 128, y + 5, sg.sub, { size: 14, fill: p.muted, mono: true }) + '</g>';
    });
  }
  st.add('hero-a', A.css());
  return svgDoc(W, H, body, st, { reduce: '.rot{display:none}.stk{display:inline}' });
}

// ---------- METRIC STRIPS (experience + education) ----------
// Each cell: a tiny animated visual + a value + a label. Visual resting state = the final state.
// "Replay" loop: appear at the start value, ease to the final value, rest there, fade, repeat.
// The element's base (un-animated) state is the final value, so reduced motion shows the result.
function replay(st, name, prop, from, to) {
  // Rests on the final value for most of the loop, eases back to the "before" value, then plays forward again.
  // No opacity changes, so nothing fades out (the ring rewinds only to 40%); the static attribute equals `to` for reduced motion.
  st.add(name, `@keyframes ${name}{0%,56%{${prop}:${to}}64%,70%{${prop}:${from}}88%,100%{${prop}:${to}}}`);
  return `animation:${name} 10s ease-in-out infinite`;
}
function viz(st, type, x, y, w, h, c, p, seed = 1) {
  const mid = y + h / 2; let out = '';
  const anim = (name, kf) => st.add(name, kf);
  switch (type) {
    case 'shrink': { // 7h -> 30m: the bar collapses to 30/420 of its length
      const k = 30 / 420, d = `M${r(x + 4)} ${r(mid)}H${r(x + w - 4)}`, L = w - 8;
      out += `<path d="${d}" stroke="${p.track}" stroke-width="8" stroke-linecap="round"/>`;
      out += `<path d="${d}" stroke="${c}" stroke-width="8" stroke-linecap="round" stroke-dasharray="${r(L)} ${r(L * 2)}" stroke-dashoffset="${r(L * (1 - k))}" style="${replay(st, 'shrink', 'stroke-dashoffset', 0, r(L * (1 - k)))}"/>`;
      break;
    }
    case 'grow': { // +62.5%: before (track) vs after (colour)
      const L = (w - 8) * 0.6, d1 = `M${r(x + 4)} ${r(mid - 6)}h${r(L)}`, d2 = `M${r(x + 4)} ${r(mid + 6)}h${r(L * 1.625)}`, L2 = L * 1.625;
      out += `<path d="${d1}" stroke="${p.faint}" stroke-width="7" stroke-linecap="round" opacity=".45"/>`;
      out += `<path d="${d2}" stroke="${c}" stroke-width="7" stroke-linecap="round" stroke-dasharray="${r(L2)} ${r(L2 * 2)}" style="${replay(st, 'grow', 'stroke-dashoffset', r(L2 - L), 0)}"/>`;
      break;
    }
    case 'fanout': case 'fanin': { // one router to many apps / many servers to one API
      const n = 7, hub = type === 'fanout' ? [x + 6, mid] : [x + w - 6, mid];
      const ends = Array.from({ length: n }, (_, i) => [type === 'fanout' ? x + w - 4 : x + 4, y + 2 + i * (h - 4) / (n - 1)]);
      ends.forEach(([ex, ey], i) => {
        const [ax, ay, bx, by] = type === 'fanout' ? [hub[0], hub[1], ex, ey] : [ex, ey, hub[0], hub[1]];
        const d = `M${r(ax)} ${r(ay)}C${r((ax + bx) / 2)} ${r(ay)} ${r((ax + bx) / 2)} ${r(by)} ${r(bx)} ${r(by)}`;
        const L = pathLength(d);
        out += `<path d="${d}" stroke="${p.line}" stroke-width="1"/>`;
        out += packets(st, d, { stroke: c, period: Math.round(L + 20), dur: 2.8, delay: -((i * 1.37 * seed) % 2.8), width: 2.5, glow: false });
        out += `<circle cx="${r(ex)}" cy="${r(ey)}" r="2" fill="${p.faint}"/>`;
      });
      out += `<circle cx="${r(hub[0])}" cy="${r(hub[1])}" r="5" fill="${p.bg}" stroke="${c}" stroke-width="1.5"/>`;
      break;
    }
    case 'grid': { // many repos / members: a dot matrix with a slow sweep
      const cols = Math.floor(w / 9), rows = 4, gy = (h - 4) / (rows - 1);
      anim('sweep', '@keyframes sweep{0%,100%{opacity:1}12%{opacity:.25}}');
      for (let cI = 0; cI < cols; cI++) for (let rI = 0; rI < rows; rI++)
        out += `<circle cx="${r(x + 3 + cI * 9)}" cy="${r(y + 2 + rI * gy)}" r="2" fill="${c}" class="anim" style="animation:sweep 6s ease-in-out ${r(cI * 0.12 + rI * 0.05)}s infinite"/>`;
      break;
    }
    case 'tiles': { // procedural levels: tiles recolour in a seeded pattern
      const cols = Math.floor(w / 11), rows = 3; let s = 7;
      const rnd = () => (s = (s * 9301 + 49297) % 233280) / 233280;
      anim('tile', '@keyframes tile{0%,100%{opacity:1}40%{opacity:.2}}');
      for (let cI = 0; cI < cols; cI++) for (let rI = 0; rI < rows; rI++) {
        const o = [1, 0.55, 0.3][Math.floor(rnd() * 3)], moving = rnd() > 0.5, dl = r(rnd() * 5);
        out += `<rect x="${r(x + cI * 11)}" y="${r(y + 3 + rI * 11)}" width="8" height="8" rx="2" fill="${c}" fill-opacity="${o}"${moving ? ` class="anim" style="animation:tile 5s ease-in-out ${dl}s infinite"` : ''}/>`;
      }
      break;
    }
    case 'line': { // flow of visits along a gentle wave
      const A = h * 0.45, q = w / 4;
      const dd = `M${r(x)} ${r(mid)}C${r(x + q)} ${r(mid - A)} ${r(x + q)} ${r(mid + A)} ${r(x + 2 * q)} ${r(mid)}C${r(x + 3 * q)} ${r(mid - A)} ${r(x + 3 * q)} ${r(mid + A)} ${r(x + w)} ${r(mid)}`;
      out += `<path d="${dd}" stroke="${p.line}" stroke-width="1.5"/>` + packets(st, dd, { stroke: c, period: 46, dur: 1.8, width: 3.5 });
      break;
    }
    case 'pass': { // ball ownership handed between two clients
      const a = x + 10, b = x + w - 10, n = 40, frames = [];
      for (let i = 0; i <= n; i++) {
        const t = i / n, u = t < 0.5 ? t * 2 : 2 - t * 2; const e = u * u * (3 - 2 * u);
        frames.push(`${r(t * 100)}%{transform:translate(${r((b - a) * e)}px,${r(-Math.sin(e * Math.PI) * (h * 0.55))}px)}`);
      }
      anim('pass', `@keyframes pass{${frames.join('')}}.pass{animation:pass 3.2s linear infinite}`);
      anim('own', '@keyframes ownA{0%,20%,80%,100%{opacity:1}35%,65%{opacity:.25}}@keyframes ownB{0%,20%,80%,100%{opacity:.25}35%,65%{opacity:1}}');
      out += `<path d="M${a} ${mid + 8}Q${(a + b) / 2} ${r(mid + 8 - h * 1.1)} ${b} ${mid + 8}" stroke="${p.line}" stroke-width="1" stroke-dasharray="2 4"/>`;
      out += `<rect x="${a - 9}" y="${mid + 10}" width="18" height="6" rx="3" fill="${c}" class="anim" style="animation:ownA 3.2s linear infinite"/>`;
      out += `<rect x="${b - 9}" y="${mid + 10}" width="18" height="6" rx="3" fill="${c}" opacity=".25" class="anim" style="animation:ownB 3.2s linear infinite"/>`;
      out += `<circle cx="${a}" cy="${mid + 3}" r="4.5" fill="${c}" class="anim pass"/>`;
      break;
    }
    case 'dots': { // 15 live titles, a release wave across them
      const n = 15, gap = Math.min(16, w / n);
      anim('wave', '@keyframes wave{0%,100%{transform:scale(1)}10%{transform:scale(1.7)}20%{transform:scale(1)}}.wave{transform-origin:center}');
      const dr = r(Math.min(3.5, gap * 0.3)); // keep dots apart at 84px wide (phone), even at the wave's 1.7x peak
      for (let i = 0; i < n; i++) out += `<circle cx="${r(x + 5 + i * gap)}" cy="${r(mid)}" r="${dr}" fill="${c}" class="anim wave" style="animation:wave 4s ease-in-out ${r(i * 0.12)}s infinite"/>`;
      break;
    }
    case 'ring': { // GPA 3.89 / 4.0
      const R = h / 2 - 2, cx = x + R + 2, C = 2 * Math.PI * R, f = 3.89 / 4;
      out += `<circle cx="${r(cx)}" cy="${r(mid)}" r="${r(R)}" stroke="${p.track}" stroke-width="5"/>`;
      out += `<circle cx="${r(cx)}" cy="${r(mid)}" r="${r(R)}" stroke="${c}" stroke-width="5" stroke-linecap="round" stroke-dasharray="${r(C)}" stroke-dashoffset="${r(C * (1 - f))}" transform="rotate(-90 ${r(cx)} ${r(mid)})" style="${replay(st, 'ring', 'stroke-dashoffset', r(C * 0.6), r(C * (1 - f)))}"/>`;
      break;
    }
    default: throw Error('viz ' + type);
  }
  return out;
}

function strip(cells, color, { dark, narrow }) {
  const p = THEMES[dark ? 'dark' : 'light'], st = sheet(), c = p[color];
  let body = '', W, H;
  if (!narrow) {
    W = 846; const cw = W / cells.length; H = 120;
    cells.forEach((cell, i) => {
      const x0 = i * cw, vw = Math.min(cw - 40, cell.vw || 200);
      fit(cell.label, 14, cw - 16, false, 'strip label'); fit(cell.value, 28, cw - 16, true, 'strip value');
      body += viz(st, cell.viz, x0, 8, vw, 34, c, p, i + 1);
      body += text(x0, 80, cell.value, { size: 28, fill: c, mono: true, weight: 700, ls: -0.5 });
      body += text(x0, 103, cell.label, { size: 14, fill: p.muted });
    });
  } else {
    W = 340; const rh = 68; H = cells.length * rh + 4;
    cells.forEach((cell, i) => {
      const y0 = i * rh;
      fit(cell.label, 14, 236, false, 'strip narrow label');
      body += viz(st, cell.viz, 0, y0 + 14, 84, 30, c, p, i + 1);
      body += text(104, y0 + 28, cell.value, { size: 22, fill: c, mono: true, weight: 700, ls: -0.4 });
      body += text(104, y0 + 50, cell.label, { size: 14, fill: p.muted });
    });
  }
  return svgDoc(W, H, body, st);
}

// =====================================================================================
// PROJECT ICONS (from the Kinetic concept). 48x48 box. t.g = 3 colours, t.line / t.track / t.muted / t.fg.
// A = animator for the whole SVG; gid = this icon's gradient id.
// =====================================================================================
const GLYPHS = {
  pinn(A, t, gid) { // a sample point riding Newton's cooling curve
    const P = [[6, 8], [16, 26], [26, 35], [44, 40]];
    const bz = u => [0, 1].map(k => (1 - u) ** 3 * P[0][k] + 3 * (1 - u) ** 2 * u * P[1][k] + 3 * (1 - u) * u * u * P[2][k] + u ** 3 * P[3][k]);
    const frames = Array.from({ length: 21 }, (_, i) => { const u = i / 20, [x, y] = bz(u); const op = i === 0 || i === 20 ? 0 : 1; return `${r(u * 90)}%{transform:translate(${r(x - 44)}px,${r(y - 40)}px);opacity:${op}}`; }).join('') + `100%{transform:translate(-38px,-32px);opacity:0}`;
    const ride = A.anim(frames, `6s linear 1s infinite`);
    return `<path d="M5 4v39h40" stroke="${t.line}" stroke-width="1.5" stroke-linecap="round"/><path d="M6 8C16 26 26 35 44 40" stroke="url(#${gid})" stroke-width="2.4" stroke-linecap="round"/><circle class="${ride}" cx="44" cy="40" r="3.4" fill="${t.fg}"/>`;
  },
  ar(A, t) { // paint blobs landing on a wall, then the wall resets
    const blobs = [[16, 18, 6, 0], [29, 15, 4.5, 1], [24, 28, 7, 2], [36, 29, 4, 0], [13, 32, 3.5, 1]];
    return `<rect x="4" y="6" width="40" height="36" rx="4" stroke="${t.line}" stroke-width="1.5"/>` + blobs.map(([x, y, rr, c], i) => {
      const a = 4 + i * 8;
      const k = A.anim(`0%,${a}%{opacity:0;transform:scale(.2)}${a + 6}%,90%{opacity:.95;transform:scale(1)}97%,100%{opacity:0;transform:scale(1)}`, `7s ${EASE} -3s infinite`, 'transform-box:fill-box;transform-origin:center');
      return `<circle class="${k}" cx="${x}" cy="${y}" r="${rr}" fill="${t.g[c]}" opacity=".95"/>`;
    }).join('');
  },
  storefront(A, t) { // three shopper agents scoring a redesign past the 8/10 line
    const bars = [[8, 26], [20, 31], [32, 28]];
    return `<path d="M3 17h42" stroke="${t.muted}" stroke-width="1.2" stroke-dasharray="2 3"/>` + bars.map(([x, h], i) => {
      const k = A.anim(`0%{transform:scaleY(.35)}40%,80%{transform:scaleY(1)}100%{transform:scaleY(.35)}`, `6s ${EASE} ${r(0.6 + i * 0.25)}s infinite`, 'transform-box:fill-box;transform-origin:50% 100%');
      return `<rect class="${k}" x="${x}" y="${43 - h}" width="8" height="${h}" rx="2" fill="${t.g[i]}"/>`;
    }).join('') + `<path d="M4 43.5h40" stroke="${t.line}" stroke-width="1.5" stroke-linecap="round"/>`;
  },
  csc(A, t, gid) { // a lock that fails closed
    const k = A.anim(`0%,8%{transform:translateY(0)}18%,52%{transform:translateY(-6px)}62%,100%{transform:translateY(0)}`, `5s ${EASE} 1s infinite`);
    return `<path class="${k}" d="M16 23v-6a8 8 0 0 1 16 0v6" stroke="${t.muted}" stroke-width="2" stroke-linecap="round"/><rect x="10" y="22" width="28" height="21" rx="4" fill="url(#${gid})"/><circle cx="24" cy="31" r="2.6" fill="${t.bg}"/><path d="M24 33v4" stroke="${t.bg}" stroke-width="2" stroke-linecap="round"/>`;
  },
  knapsack(A, t) { // four workers moving through branches in parallel
    return [10, 19, 28, 37].map((y, i) => {
      const k = A.anim(`from{stroke-dashoffset:20}to{stroke-dashoffset:0}`, `${[2.6, 3.4, 2.9, 3.8][i]}s linear infinite`);
      return `<path d="M5 ${y}h38" stroke="${t.line}" stroke-width="1.5" stroke-linecap="round"/><path class="${k}" d="M5 ${y}h38" stroke="${t.g[i % 3]}" stroke-width="2.4" stroke-linecap="round" stroke-dasharray="8 12"/>`;
    }).join('');
  },
  arc(A, t) { // a grid-transformation program applied step by step (rotations)
    const on = [[0, 0, 0], [0, 1, 0], [1, 1, 2]];
    const k = A.anim(`0%,18%{transform:rotate(0)}25%,43%{transform:rotate(90deg)}50%,68%{transform:rotate(180deg)}75%,93%{transform:rotate(270deg)}100%{transform:rotate(360deg)}`, `9s ${EASE} 1s infinite`, 'transform-box:fill-box;transform-origin:center');
    let cells = '';
    for (let rr = 0; rr < 3; rr++) for (let c = 0; c < 3; c++) {
      const v = [[1, 1, 0], [0, 1, 0], [0, 1, 1]][rr][c];
      cells += `<rect x="${6 + c * 13}" y="${6 + rr * 13}" width="10" height="10" rx="2" fill="${v ? t.g[on[rr][c]] : t.track}" ${v ? '' : `stroke="${t.line}"`}/>`;
    }
    return `<g class="${k}">${cells}</g>`;
  },
};
const RING = ['games', 'telemetry', 'pipelines', 'agents', 'devs'];
// Icon palette: the project's own colour first, then its two neighbours on the pipeline.
function glyphPalette(p, color) {
  const i = Math.max(0, RING.indexOf(color));
  return { ...p, g: [p[color], p[RING[(i + 1) % 5]], p[RING[(i + 2) % 5]]] };
}
// An icon tile: rounded square on the page bg, outlined in the project colour, the animated glyph inside.
function tile(A, p, pr, i, cx, cy, size) {
  const c = p[pr.color], t = glyphPalette(p, pr.color), gid = `gg${i}`, k = size * 0.72 / 48;
  return `<linearGradient id="${gid}" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stop-color="${t.g[0]}"/><stop offset="1" stop-color="${t.g[1]}"/></linearGradient>` +
    `<rect x="${r(cx - size / 2)}" y="${r(cy - size / 2)}" width="${size}" height="${size}" rx="${r(size * 0.26)}" fill="${p.bg}" stroke="${c}" stroke-width="1.5"/>` +
    `<rect x="${r(cx - size / 2 + 3)}" y="${r(cy - size / 2 + 3)}" width="${size - 6}" height="${size - 6}" rx="${r(size * 0.22)}" fill="${c}" opacity=".07"/>` +
    `<g transform="translate(${r(cx - 24 * k)} ${r(cy - 24 * k)}) scale(${r(k)})">${GLYPHS[pr.glyph](A, t, gid)}</g>`;
}

// ---------- PROJECT GRAPH: hub and spokes, each spoke ends in an animated icon tile ----------
function projects({ dark, narrow }) {
  const p = THEMES[dark ? 'dark' : 'light'], st = sheet(), A = animator('g');
  st.add('orbit', '@keyframes orbit{to{stroke-dashoffset:-60}}');
  st.add('halo', '@keyframes halo{0%{opacity:.5;transform:scale(1)}100%{opacity:0;transform:scale(1.5)}}.halo{transform-origin:center;animation:halo 3.6s ease-out infinite}');
  let body = '', W, H;
  if (!narrow) {
    W = 846; H = 376; const hub = [423, 188], ys = [62, 188, 314], S = 58;
    body += `<ellipse cx="${hub[0]}" cy="${hub[1]}" rx="120" ry="92" stroke="${p.line}" stroke-dasharray="2 8" class="anim" style="animation:orbit 12s linear infinite"/>`;
    PROJECTS.forEach((pr, i) => {
      const left = i < 3, y = ys[i % 3], dx = left ? 270 : 576, c = p[pr.color];
      const d = `M${hub[0]} ${hub[1]}C${left ? 370 : 476} ${hub[1]} ${left ? 330 : 516} ${y} ${dx} ${y}`;
      const L = pathLength(d);
      body += `<path d="${d}" stroke="${p.line}" stroke-width="1.5"/>`;
      body += packets(st, d, { stroke: c, period: Math.round(L + 40), dur: 3.4, delay: -i * 0.9, width: 3.5 });
      body += `<rect x="${dx - S / 2}" y="${y - S / 2}" width="${S}" height="${S}" rx="${r(S * 0.26)}" stroke="${c}" stroke-width="1.5" opacity="0" class="anim halo" style="animation-delay:${r(3.4 - ((i * 0.9) % 3.4))}s"/>`;
      body += tile(A, p, pr, i, dx, y, S);
      const tx = left ? dx - S / 2 - 16 : dx + S / 2 + 16, a = left ? 'end' : 'start';
      fit(pr.title, 17, 225, false, 'proj'); fit(pr.metric, 14, 225, true, 'proj metric'); fit(pr.hook, 13.5, 228, false, 'proj hook');
      body += text(tx, y - 12, pr.title, { size: 17, fill: p.fg, weight: 600, anchor: a });
      body += text(tx, y + 9, pr.metric, { size: 14, fill: c, mono: true, anchor: a });
      body += text(tx, y + 30, pr.hook, { size: 13.5, fill: p.muted, anchor: a });
    });
    body += `<circle cx="${hub[0]}" cy="${hub[1]}" r="34" fill="${p.bg}" stroke="${p.line}" stroke-width="1.5"/>`;
    body += `<circle cx="${hub[0]}" cy="${hub[1]}" r="28" fill="${p.fg}" opacity=".05"/>`;
    body += text(hub[0], hub[1] + 6, '{ }', { size: 18, fill: p.fg, mono: true, anchor: 'middle', weight: 600 });
  } else {
    W = 340; const rh = 84, S = 46, x = 10, top = 12; H = 44 + PROJECTS.length * rh - 22;
    const ys = PROJECTS.map((_, i) => 44 + i * rh + 12), bottom = ys[ys.length - 1];
    const trunk = `M${x} ${top}V${bottom}`;
    body += `<path d="${trunk}" stroke="${p.line}" stroke-width="1.5"/>`;
    body += packets(st, trunk, { stroke: p.fg, period: rh, dur: 2.6, width: 3.5, opacity: 0.55 });
    body += `<circle cx="${x}" cy="${top}" r="6" fill="${p.bg}" stroke="${p.fg}" stroke-width="1.5"/>` + text(x + 16, top + 5, 'github.com/alaqmarg', { size: 14, fill: p.muted, mono: true });
    PROJECTS.forEach((pr, i) => {
      const y = ys[i], c = p[pr.color], cx = x + 18 + S / 2;
      body += `<path d="M${x} ${y}H${x + 18}" stroke="${p.line}" stroke-width="1.5"/>`;
      body += tile(A, p, pr, i, cx, y, S);
      const tx = cx + S / 2 + 12;
      fit(pr.hook, 14, W - tx, false, 'proj narrow hook'); fit(pr.metric, 14, W - tx, true, 'proj narrow metric');
      body += text(tx, y - 12, pr.title, { size: 17, fill: p.fg, weight: 600 });
      body += text(tx, y + 9, pr.metric, { size: 14, fill: c, mono: true });
      body += text(tx, y + 29, pr.hook, { size: 14, fill: p.muted });
    });
  }
  st.add('glyph-a', A.css());
  return svgDoc(W, H, body, st);
}

// ---------- OFF THE CLOCK: radar scope + Sea of Thieves ----------
const sot = (await readFile(new URL('brands/sea-of-thieves-logo.png', ASSETS))).toString('base64');
function offClock({ dark, narrow }) {
  const p = THEMES[dark ? 'dark' : 'light'], st = sheet(), c = p.devs, sea = p.agents;
  st.add('sweep', '@keyframes rot{to{transform:rotate(360deg)}}.rot{transform-box:view-box;animation:rot 6s linear infinite}');
  st.add('blip', '@keyframes blip{0%{opacity:1}60%,100%{opacity:.25}}');
  st.add('bob', '@keyframes bob{0%,100%{transform:translateY(0) rotate(-2deg)}50%{transform:translateY(-3px) rotate(2deg)}}.bob{transform-box:fill-box;transform-origin:center bottom;animation:bob 5s ease-in-out infinite}');
  st.add('drift', '@keyframes drift{to{transform:translateX(-24px)}}.drift{animation:drift 4s linear infinite}');
  const radar = (cx, cy, R) => {
    let s = `<g stroke="${p.line}" stroke-width="1">${[1, 0.66, 0.33].map(k => `<circle cx="${cx}" cy="${cy}" r="${r(R * k)}"/>`).join('')}<path d="M${cx - R} ${cy}H${cx + R}M${cx} ${cy - R}V${cy + R}"/></g>`;
    s += `<defs><linearGradient id="beam" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${c}" stop-opacity="0"/><stop offset="1" stop-color="${c}" stop-opacity=".35"/></linearGradient><clipPath id="scope"><circle cx="${cx}" cy="${cy}" r="${R}"/></clipPath></defs>`;
    s += `<g clip-path="url(#scope)"><g class="rot" style="transform-origin:${cx}px ${cy}px"><path d="M${cx} ${cy}L${cx} ${cy - R}A${R} ${R} 0 0 1 ${r(cx + R * Math.sin(Math.PI / 4))} ${r(cy - R * Math.cos(Math.PI / 4))}Z" fill="url(#beam)"/><path d="M${cx} ${cy}V${cy - R}" stroke="${c}" stroke-width="1.5" transform="rotate(45 ${cx} ${cy})"/></g></g>`;
    [[0.55, 70], [0.8, 160], [0.4, 250], [0.7, 320]].forEach(([k, deg]) => {
      const a = deg * Math.PI / 180, bx = cx + Math.sin(a) * R * k, by = cy - Math.cos(a) * R * k;
      const d = r(((deg - 45 + 360) % 360) / 360 * 6);
      s += `<circle cx="${r(bx)}" cy="${r(by)}" r="2.8" fill="${c}" class="anim" style="animation:blip 6s linear ${d}s infinite"/>`;
    });
    return s + `<circle cx="${cx}" cy="${cy}" r="2" fill="${c}"/>`;
  };
  const ship = (x, y) => `<g transform="translate(${x} ${y})"><g class="anim bob"><path d="M-20 11h40l-6 7h-27Z" fill="${p.fg}"/><path d="M0 10V-23" stroke="${p.fg}" stroke-width="1.4"/><path d="M-3-18-19 7h16Z" fill="${p.games}"/><path d="M4-11 17 7H4Z" fill="${p.pipelines}"/></g>` +
    `<clipPath id="sea"><rect x="-30" y="19" width="60" height="12"/></clipPath><g clip-path="url(#sea)"><path class="anim drift" d="M-30 25${Array.from({ length: 6 }, () => 'q6-3 12 0t12 0').join('')}" stroke="${sea}" stroke-width="1.5" opacity=".7"/></g></g>`;
  const ink = dark ? ['.94', '.96', '.99'] : ['.12', '.14', '.16'];
  // The publisher PNG has a dark backing; alpha is re-derived from luminance so only the letters remain, inked to the theme.
  const logo = (x, y, w) => `<defs><filter id="ink" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="0 0 0 0 ${ink[0]} 0 0 0 0 ${ink[1]} 0 0 0 0 ${ink[2]} .333 .333 .333 0 0" result="l"/><feComponentTransfer in="l" result="i"><feFuncA type="linear" slope="1.6" intercept="-.4"/></feComponentTransfer><feComposite in="i" in2="SourceGraphic" operator="in"/></filter></defs><svg x="${x}" y="${y}" width="${w}" height="${r(w * 168 / 590)}" viewBox="38 93 590 168"><image width="640" height="360" href="data:image/png;base64,${sot}" filter="url(#ink)"/></svg>`;
  let body = '', W, H;
  if (!narrow) {
    W = 846; H = 132;
    body += radar(60, 66, 58);
    body += text(146, 52, 'VATSIM UK', { size: 20, fill: p.fg, weight: 650 });
    body += text(146, 78, 'S2 rating, virtual ATC', { size: 15, fill: p.muted });
    body += text(146, 102, 'on the controlling side of the radio', { size: 13, fill: c, mono: true });
    body += ship(500, 58);
    body += logo(546, 24, 176);
    body += text(548, 104, 'Still a favourite.', { size: 15, fill: p.muted });
  } else {
    W = 340; H = 232;
    body += radar(50, 54, 48);
    body += text(116, 36, 'VATSIM UK', { size: 19, fill: p.fg, weight: 650 });
    body += text(116, 60, 'S2 rating, virtual ATC', { size: 15, fill: p.muted });
    body += text(116, 84, 'on the controlling side', { size: 14, fill: c, mono: true });
    body += text(116, 103, 'of the radio', { size: 14, fill: c, mono: true });
    body += ship(40, 176);
    body += logo(96, 146, 168);
    body += text(98, 222, 'Still a favourite.', { size: 15, fill: p.muted });
    fit('on the controlling side', 14, 222, true, 'offclock narrow mono');
  }
  return svgDoc(W, H, body, st);
}

// ---------- write everything ----------
await mkdir(ASSETS, { recursive: true });
const jobs = { hero, projects, 'off-clock': offClock };
for (const [name, def] of Object.entries(STRIPS)) jobs[name] = v => strip(def.cells, def.color, v);
let total = 0;
for (const [name, fn] of Object.entries(jobs)) for (const v of VARIANTS) {
  const svg = fn(v); total += svg.length;
  await writeFile(new URL(`${name}${v.suffix}.svg`, ASSETS), svg, 'utf8');
  console.log(`${name}${v.suffix}.svg ${(svg.length / 1024).toFixed(1)} KB`);
}
console.log(`total ${(total / 1024).toFixed(0)} KB${STILL ? ' (STILL: reduced-motion render, rebuild before committing)' : ''}`);
