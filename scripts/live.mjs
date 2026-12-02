// Renders assets/live/status*.svg from public GitHub data (contribution calendar, recent activity in public repos incl. org repos, languages).
// Node built-ins only (global fetch). Needs GITHUB_TOKEN. On any failure it logs and exits 0, keeping the previous files.
// Output is deterministic (no "generated at" stamps, absolute dates) so the Action only commits when data changes.
import { writeFile, mkdir } from 'node:fs/promises';
import { THEMES, VARIANTS, text, svgDoc, sheet, textWidth, esc, r } from './lib.mjs';

const LOGIN = process.env.PROFILE_LOGIN || 'alaqmarg';
const OUT = new URL('../assets/live/', import.meta.url);
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const QUERY = `query($login:String!){user(login:$login){
  contributionsCollection{contributionCalendar{totalContributions weeks{firstDay contributionDays{contributionCount}}}
    commitContributionsByRepository(maxRepositories:50){repository{nameWithOwner name owner{login} isPrivate isFork pushedAt description stargazerCount primaryLanguage{name color} languages(first:10,orderBy:{field:SIZE,direction:DESC}){edges{size node{name color}}}} contributions(first:1,orderBy:{field:OCCURRED_AT,direction:DESC}){totalCount nodes{occurredAt}}}}
  recent:repositories(first:12,privacy:PUBLIC,isFork:false,ownerAffiliations:OWNER,orderBy:{field:PUSHED_AT,direction:DESC}){nodes{name description pushedAt stargazerCount primaryLanguage{name color}}}
  all:repositories(first:100,privacy:PUBLIC,isFork:false,ownerAffiliations:OWNER){nodes{languages(first:10,orderBy:{field:SIZE,direction:DESC}){edges{size node{name color}}}}}
}}`;

async function fetchData() {
  const token = process.env.GITHUB_TOKEN;
  if (!token) throw Error('GITHUB_TOKEN is not set');
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { Authorization: `bearer ${token}`, 'Content-Type': 'application/json', 'User-Agent': 'profile-live-svg' },
    body: JSON.stringify({ query: QUERY, variables: { login: LOGIN } }),
    signal: AbortSignal.timeout(30000),
  });
  if (!res.ok) throw Error(`GitHub API HTTP ${res.status}`);
  const json = await res.json();
  if (json.errors?.length) throw Error('GraphQL errors: ' + json.errors.map(e => e.message).join('; '));
  const u = json.data?.user;
  if (!u?.contributionsCollection?.contributionCalendar?.weeks?.length) throw Error('No user/calendar in response');
  return u;
}

const clean = s => (s || '').replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}\u{1F3FB}-\u{1F3FF}]/gu, '').replace(/\s+/g, ' ').trim();
// Truncate to fit, preferring a word boundary.
const clip = (s, size, max, mono) => {
  if (textWidth(s, size, mono) <= max) return s;
  let t = s; while (t && textWidth(t + '…', size, mono) > max) t = t.slice(0, -1);
  // Cut back to the last whole word, then drop a dangling short word ("A", "C++").
  if (!/\s/.test(s[t.length] || ' ')) { const sp = t.lastIndexOf(' '); if (sp > t.length * 0.6) t = t.slice(0, sp); }
  while (/\s+\S{1,3}$/.test(t)) t = t.replace(/\s+\S{1,3}$/, '');
  return t.replace(/[\s,.;:–+-]+$/, '') + '…';
};
// Markup, notebooks and build/config files are left out of the language mix so it reflects code.
const MARKUP = new Set(['HTML', 'CSS', 'SCSS', 'Less', 'Jupyter Notebook', 'Markdown', 'MDX', 'TeX', 'Dockerfile', 'Makefile', 'Shell', 'PLpgSQL']);
// Dates are shown in the owner's time zone, so a late-evening push lands on the right day.
const TZ = process.env.PROFILE_TZ || 'America/Toronto';
const fmtDate = iso => new Intl.DateTimeFormat('en-US', { timeZone: TZ, month: 'short', day: 'numeric' }).format(new Date(iso));

function model(u) {
  const cal = u.contributionsCollection.contributionCalendar;
  const weeks = cal.weeks.map(w => ({ first: w.firstDay, n: w.contributionDays.reduce((a, d) => a + d.contributionCount, 0) }));
  // The 4 public repos with the most recent activity by this user: repos they own (by last push) plus any
  // public repo they committed to, including organisation repos (by their latest commit). Private repos,
  // forks and the profile repo itself (pushed daily by the bot) are never listed.
  const isProfile = r => r.nameWithOwner ? r.nameWithOwner.toLowerCase() === `${LOGIN}/${LOGIN}`.toLowerCase() : r.name.toLowerCase() === LOGIN.toLowerCase();
  const seen = new Map();
  const add = (key, repo, at, ownerLogin) => {
    const prev = seen.get(key);
    if (!prev || at > prev.at) seen.set(key, { repo, at, ownerLogin });
  };
  for (const n of u.recent.nodes) if (!isProfile(n)) add(`${LOGIN}/${n.name}`.toLowerCase(), n, n.pushedAt, LOGIN);
  for (const c of u.contributionsCollection.commitContributionsByRepository || []) {
    const r = c.repository, at = c.contributions.nodes[0]?.occurredAt;
    if (!r || !at || r.isPrivate || r.isFork || isProfile(r)) continue;
    add(r.nameWithOwner.toLowerCase(), r, at, r.owner.login);
  }
  const recent = [...seen.values()].sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, 4).map(({ repo: n, at, ownerLogin }) => ({
    name: ownerLogin.toLowerCase() === LOGIN.toLowerCase() ? n.name : `${ownerLogin}/${n.name}`,
    desc: clean(n.description), date: fmtDate(at), lang: n.primaryLanguage?.name || '', color: n.primaryLanguage?.color || '#8b949e', stars: n.stargazerCount,
  }));
  // Language mix: each public repo the owner committed to in the last year (org repos included; private repos,
  // forks and the profile repo excluded) contributes its language shares weighted by the owner's commit count.
  // Raw byte totals let one large repo dominate; commit weighting tracks where the work actually went.
  // Falls back to byte totals across owned public repos if there are no commit contributions.
  const langs = new Map();
  const addLang = (node, size) => {
    const cur = langs.get(node.name) || { name: node.name, color: node.color || '#8b949e', size: 0 };
    cur.size += size; langs.set(node.name, cur);
  };
  const worked = (u.contributionsCollection.commitContributionsByRepository || [])
    .filter(c => c.repository && !c.repository.isPrivate && !c.repository.isFork && !isProfile(c.repository) && c.contributions.totalCount > 0);
  for (const c of worked) {
    const edges = c.repository.languages.edges.filter(e => !MARKUP.has(e.node.name));
    const bytes = edges.reduce((a, e) => a + e.size, 0);
    if (bytes) for (const e of edges) addLang(e.node, c.contributions.totalCount * e.size / bytes);
  }
  if (!langs.size) for (const repo of u.all.nodes) for (const e of repo.languages.edges) if (!MARKUP.has(e.node.name)) addLang(e.node, e.size);
  const sorted = [...langs.values()].sort((a, b) => b.size - a.size), sum = sorted.reduce((a, l) => a + l.size, 0) || 1;
  const top = sorted.slice(0, 5).map(l => ({ ...l, pct: l.size / sum }));
  const rest = 1 - top.reduce((a, l) => a + l.pct, 0);
  if (rest > 0.005) top.push({ name: 'Other', color: null, pct: rest });
  return { total: cal.totalContributions, weeks, recent, langs: top };
}

function render(m, { dark, narrow }) {
  const p = THEMES[dark ? 'dark' : 'light'], st = sheet(), c = p.live;
  st.add('beat', '@keyframes beat{0%,100%{opacity:1}50%{opacity:.25}}');
  st.add('scan', '@keyframes scan{0%,100%{opacity:1}6%{opacity:.35}}');
  st.add('ping', '@keyframes ping{0%{opacity:.6;transform:scale(1)}100%{opacity:0;transform:scale(2.6)}}.ping{transform-origin:center;animation:ping 2.8s ease-out infinite}');
  st.add('shine', '@keyframes shine{from{transform:none}to{transform:translateX(var(--w))}}');
  const W = narrow ? 340 : 846;
  const label = (x, y, s, anchor) => text(x, y, s, { size: narrow ? 14 : 13, fill: p.muted, mono: true, ls: 0.6, anchor });
  let body = '';

  // header
  body += `<circle cx="5" cy="14" r="4" fill="${c}" class="anim" style="animation:beat 2.4s ease-in-out infinite"/>`;
  body += text(17, 19, `github.com/${LOGIN}`, { size: 14, fill: p.fg, mono: true });
  if (!narrow && m.recent[0]) body += label(W, 19, `LAST PUSH ${m.recent[0].date.toUpperCase()}`, 'end');

  // contributions
  const totalStr = m.total.toLocaleString('en-US');
  let y0;
  if (!narrow) {
    body += text(0, 72, totalStr, { size: 30, fill: p.fg, mono: true, weight: 700, ls: -0.6 });
    body += text(textWidth(totalStr, 30, true) + 10, 72, 'contributions in the last year', { size: 15, fill: p.muted });
    y0 = 92;
  } else {
    body += text(0, 66, totalStr, { size: 28, fill: p.fg, mono: true, weight: 700, ls: -0.5 });
    body += text(0, 90, 'contributions in the last year', { size: 14, fill: p.muted });
    y0 = 106;
  }
  const n = m.weeks.length, gap = narrow ? 1.4 : 3, bw = (W - gap * (n - 1)) / n, BH = narrow ? 56 : 64;
  const max = Math.max(1, ...m.weeks.map(w => w.n));
  m.weeks.forEach((w, i) => {
    const k = Math.sqrt(w.n / max), h = w.n ? Math.max(4, BH * k) : 2, x = i * (bw + gap);
    const fill = w.n ? c : p.line, op = w.n ? r(0.35 + 0.65 * k) : 1;
    body += `<rect x="${r(x)}" y="${r(y0 + BH - h)}" width="${r(bw)}" height="${r(h)}" rx="${r(Math.min(2, bw / 2))}" fill="${fill}" fill-opacity="${op}"${w.n ? ` class="anim" style="animation:scan 8s ease-in-out ${r(i * 0.06)}s infinite"` : ''}/>`;
  });
  // current week marker
  const lx = (n - 1) * (bw + gap) + bw / 2;
  body += `<circle cx="${r(lx)}" cy="${y0 + BH + 8}" r="2.5" fill="${c}"/><circle cx="${r(lx)}" cy="${y0 + BH + 8}" r="2.5" fill="${c}" class="anim ping"/>`;
  // month ticks
  const gapMin = narrow ? 72 : 40, starts = [];
  m.weeks.forEach((w, i) => { const mo = +w.first.slice(5, 7) - 1; if (!starts.length || starts.at(-1).mo !== mo) starts.push({ mo, x: i * (bw + gap) }); });
  // A partial first month would crowd out the next label, so drop it rather than the full month.
  if (starts.length > 1 && starts[1].x - starts[0].x < gapMin) starts.shift();
  let lastX = -99;
  for (const { mo, x } of starts) if (x - lastX >= gapMin && x < W - 30) { body += text(x, y0 + BH + 28, MONTHS[mo], { size: narrow ? 14 : 13, fill: p.faint, mono: true }); lastX = x; }

  // recent pushes + languages
  const Y = y0 + BH + 70;
  const LW = narrow ? W : 490;
  body += label(0, Y, 'RECENT PUSHES');
  const rowH = 30; // one line per repo: name and push date (descriptions dropped to keep the panel light)
  m.recent.forEach((rp, i) => {
    const y = Y + 30 + i * rowH;
    body += `<circle cx="5" cy="${y - 5}" r="4.5" fill="${rp.color}"/>`;
    if (i === 0) body += `<circle cx="5" cy="${y - 5}" r="4.5" fill="${rp.color}" class="anim ping"/>`;
    body += text(18, y, clip(rp.name, 15, LW - 80, true), { size: 15, fill: p.fg, mono: true, weight: 600 });
    body += text(LW, y, rp.date, { size: narrow ? 14 : 13, fill: p.muted, mono: true, anchor: 'end' });
  });
  const lx0 = narrow ? 0 : 540, LY = narrow ? Y + 30 + m.recent.length * rowH + 14 : Y, LWd = W - lx0;
  body += label(lx0, LY, 'LANGUAGES · BY MY COMMITS');
  const by = LY + 16;
  body += `<defs><clipPath id="bar"><rect x="${lx0}" y="${by}" width="${LWd}" height="10" rx="5"/></clipPath><linearGradient id="sh" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity="${dark ? 0.35 : 0.55}"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs><g clip-path="url(#bar)">`;
  let bx = lx0;
  m.langs.forEach((l, i) => { const w = l.pct * LWd, g = i < m.langs.length - 1 ? 2 : 0; body += `<rect x="${r(bx)}" y="${by}" width="${r(Math.max(w - g, 0))}" height="10" fill="${l.color || p.faint}"/>`; bx += w; });
  body += `<rect x="${lx0 - 80}" y="${by}" width="80" height="10" fill="url(#sh)" class="anim" style="--w:${LWd + 160}px;animation:shine 5s cubic-bezier(.5,0,.5,1) infinite"/></g>`;
  const cols = 2, colW = LWd / cols;
  m.langs.forEach((l, i) => {
    const cx = lx0 + (i % cols) * colW, y = by + 40 + Math.floor(i / cols) * 26;
    body += `<rect x="${cx}" y="${y - 10}" width="10" height="10" rx="3" fill="${l.color || p.faint}"/>`;
    body += text(cx + 18, y, l.name, { size: 14, fill: p.fg });
    body += text(cx + colW - (i % 2 === 0 ? 20 : 0), y, `${(l.pct * 100).toFixed(1)}%`, { size: 14, fill: p.muted, mono: true, anchor: 'end' });
  });
  const endLeft = Y + 30 + (m.recent.length - 1) * rowH + 10;
  const endRight = by + 40 + Math.ceil(m.langs.length / cols - 1) * 26 + 8;
  const H = Math.ceil(Math.max(narrow ? 0 : endLeft, endRight) + 4);
  return svgDoc(W, H, body, st);
}

try {
  const data = model(await fetchData());
  const files = VARIANTS.map(v => [`status${v.suffix}.svg`, render(data, v)]); // render everything before writing anything
  await mkdir(OUT, { recursive: true });
  for (const [f, svg] of files) { await writeFile(new URL(f, OUT), svg, 'utf8'); console.log(`wrote assets/live/${f} (${(svg.length / 1024).toFixed(1)} KB)`); }
  console.log(`total=${data.total} weeks=${data.weeks.length} recent=${data.recent.map(x => x.name).join(',')} langs=${data.langs.map(l => l.name).join(',')}`);
} catch (e) {
  console.error(`live.mjs: keeping previous assets (${e.message})`);
  process.exitCode = 0;
}
