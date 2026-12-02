// Shared design tokens and SVG helpers for build.mjs and live.mjs (Node built-ins only).

export const SANS = 'ui-sans-serif,system-ui,-apple-system,"Segoe UI",Helvetica,Arial,sans-serif';
export const MONO = 'ui-monospace,SFMono-Regular,"SF Mono",Menlo,Consolas,"Liberation Mono",monospace';

// Theme palettes. bg matches GitHub's page background so node fills hide the wires behind them.
export const THEMES = {
  light: {
    bg: '#ffffff', fg: '#1f2328', muted: '#59636e', faint: '#818b98', line: '#d1d9e0', track: '#eef1f4',
    games: '#bc4c00', telemetry: '#bf3989', pipelines: '#8250df', agents: '#0969da', devs: '#1a7f37',
    rbc: '#0969da', shiloh: '#8250df', boltable: '#1b7c83', brock: '#cf222e', live: '#1a7f37',
  },
  dark: {
    bg: '#0d1117', fg: '#f0f6fc', muted: '#9198a1', faint: '#6e7681', line: '#30363d', track: '#1c2129',
    games: '#ffa657', telemetry: '#f778ba', pipelines: '#bc8cff', agents: '#58a6ff', devs: '#3fb950',
    rbc: '#58a6ff', shiloh: '#bc8cff', boltable: '#39c5cf', brock: '#ff7b72', live: '#3fb950',
  },
};

export const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const r = n => Number(n.toFixed(2));

// Conservative text width estimate (system fonts differ per OS, so we over-estimate).
export const textWidth = (s, size, mono = false) => [...String(s)].length * size * (mono ? 0.61 : 0.56);

export function text(x, y, s, { size = 14, fill, mono = false, weight, anchor, cls = '', ls, extra = '' } = {}) {
  return `<text x="${r(x)}" y="${r(y)}" font-size="${size}" fill="${fill}" class="${mono ? 'm' : 's'}${cls ? ' ' + cls : ''}"${weight ? ` font-weight="${weight}"` : ''}${anchor ? ` text-anchor="${anchor}"` : ''}${ls != null ? ` letter-spacing="${ls}"` : ''}${extra}>${esc(s)}</text>`;
}

// Length of a path made of M/L/H/V/C/Q commands (absolute only), sampled for curves.
export function pathLength(d) {
  const tok = d.match(/[MLHVCQ]|-?\d*\.?\d+/g); let i = 0, x = 0, y = 0, len = 0, cmd = 'M';
  const num = () => +tok[i++];
  while (i < tok.length) {
    if (/[A-Z]/.test(tok[i])) cmd = tok[i++];
    if (cmd === 'M') { x = num(); y = num(); cmd = 'L'; }
    else if (cmd === 'L') { const nx = num(), ny = num(); len += Math.hypot(nx - x, ny - y); x = nx; y = ny; }
    else if (cmd === 'H') { const nx = num(); len += Math.abs(nx - x); x = nx; }
    else if (cmd === 'V') { const ny = num(); len += Math.abs(ny - y); y = ny; }
    else if (cmd === 'C' || cmd === 'Q') {
      const pts = [[x, y]]; const n = cmd === 'C' ? 3 : 2;
      for (let k = 0; k < n; k++) pts.push([num(), num()]);
      let px = x, py = y;
      for (let s = 1; s <= 48; s++) {
        const t = s / 48; let q = pts.map(p => p.slice());
        while (q.length > 1) q = q.slice(1).map((p, j) => [q[j][0] + (p[0] - q[j][0]) * t, q[j][1] + (p[1] - q[j][1]) * t]);
        len += Math.hypot(q[0][0] - px, q[0][1] - py); px = q[0][0]; py = q[0][1];
      }
      x = px; y = py;
    } else throw Error('pathLength: unsupported ' + cmd);
  }
  return len;
}

// A stylesheet collector. Every animated element gets a class; keyframes are de-duplicated.
export function sheet() {
  const rules = new Map();
  return {
    add(name, css) { rules.set(name, css); return name; },
    // Packets: a dash pattern of period P that slides one period per cycle -> seamless loop.
    flow(period) { return this.add('f' + period, `@keyframes f${period}{from{stroke-dashoffset:${period}}to{stroke-dashoffset:0}}`) && 'f' + period; },
    css() { return [...rules.values()].join(''); },
  };
}

// Packets travelling along path d. Base state (no animation) is a static, still-legible dotted wire.
// comet: optional [[length, opacity], ...] trail segments behind each packet head (same period, so they travel together).
export function packets(st, d, { stroke, period = 120, dash = 0.1, dur = 2.4, delay = 0, width = 4, glow = true, opacity = 1, comet = null } = {}) {
  const P = Math.round(period); const kf = st.flow(P);
  const style = `animation:${kf} ${dur}s linear ${delay}s infinite`;
  const da = `${dash} ${r(P - dash)}`;
  // A dash of length T pushed back by T ends exactly at the head. Back by T == forward by P-T, i.e. a negative delay.
  const trail = (comet || []).map(([T, o]) => `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${r(width * 0.8)}" stroke-linecap="round" stroke-dasharray="${T} ${r(P - T)}" stroke-dashoffset="${T}" opacity="${r(o * opacity)}" class="anim" style="animation:${kf} ${dur}s linear ${r(delay - (P - T) / P * dur)}s infinite"/>`).join('');
  return trail + (glow ? `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${width * 3}" stroke-linecap="round" stroke-dasharray="${da}" opacity="${0.16 * opacity}" class="anim" style="${style}"/>` : '') +
    `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-dasharray="${da}" opacity="${opacity}" class="anim" style="${style}"/>`;
}

// --still (argv) renders the reduced-motion state unconditionally, for screenshots. Rebuild without it before committing.
export const STILL = process.argv.includes('--still');
export const EASE = 'cubic-bezier(.16,.84,.24,1)';

export function svgDoc(W, H, body, st, { title, reduce = '' } = {}) {
  const off = `*{animation:none!important}${reduce}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" fill="none" role="img">` +
    (title ? `<title>${esc(title)}</title>` : '') +
    `<style>text{font-family:${SANS}}.s{font-family:${SANS}}.m{font-family:${MONO}}.anim{transform-box:fill-box}${st.css()}` +
    // Reduced motion: every animation off. Base (un-animated) styles are always the final, fully visible state.
    (STILL ? off : `@media (prefers-reduced-motion:reduce){${off}}`) + `</style>${body}</svg>\n`;
}

// Variant helper: name -> [{file, dark, narrow}]
export const VARIANTS = [
  { suffix: '', dark: false, narrow: false },
  { suffix: '-dark', dark: true, narrow: false },
  { suffix: '-narrow', dark: false, narrow: true },
  { suffix: '-narrow-dark', dark: true, narrow: true },
];


// Keyframe registry for one-off animations: anim('from{...}', '.8s ease .2s both') -> class name. One per SVG.
export function animator(prefix = 'a') {
  let n = 0; const css = [];
  const anim = (frames, timing, extra = '') => { const id = prefix + n++; css.push(`.${id}{animation:${id} ${timing}${extra ? ';' + extra : ''}}@keyframes ${id}{${frames}}`); return id; };
  return { anim, raw: s => css.push(s), css: () => css.join('') };
}
