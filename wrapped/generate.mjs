// GitHub Wrapped cards for a profile README.
// Usage:
//   GITHUB_TOKEN=xxx node wrapped/generate.mjs     -> real data from the GitHub GraphQL API
//   node wrapped/generate.mjs --sample             -> dummy data, for previewing the design
// Output: wrapped/out/hero.svg, stats.svg, languages.svg

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const config = JSON.parse(readFileSync(join(here, "config.json"), "utf8"));
const year = config.year || new Date().getUTCFullYear();
const sample = process.argv.includes("--sample");

const C = {
  bg: "#111113",
  ink: "#0b0b0c",
  white: "#f5f5f2",
  muted: "#8b8b93",
  lime: "#d8f23a",
  pink: "#f472b6",
  blue: "#2b2bf0",
  orange: "#ff6a1f",
  lilac: "#c9b8ff",
};
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const DAYS_LONG = ["SUNDAYS", "MONDAYS", "TUESDAYS", "WEDNESDAYS", "THURSDAYS", "FRIDAYS", "SATURDAYS"];

// ---------- data ----------

async function fetchData() {
  const token = process.env.GH_PAT || process.env.GITHUB_TOKEN;
  if (!token) throw new Error("Set GITHUB_TOKEN (or GH_PAT), or run with --sample");
  const now = new Date();
  const from = new Date(Date.UTC(year, 0, 1));
  const endOfYear = new Date(Date.UTC(year, 11, 31, 23, 59, 59));
  const to = now < endOfYear ? now : endOfYear;
  const query = `query($login:String!,$from:DateTime!,$to:DateTime!){
    user(login:$login){
      contributionsCollection(from:$from,to:$to){
        contributionCalendar{ totalContributions weeks{ contributionDays{ date contributionCount } } }
      }
      repositories(ownerAffiliations:OWNER,isFork:false,privacy:PUBLIC,first:100){
        totalCount
        nodes{ stargazerCount languages(first:10,orderBy:{field:SIZE,direction:DESC}){ edges{ size node{ name color } } } }
      }
    }
  }`;
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: { Authorization: `bearer ${token}`, "Content-Type": "application/json", "User-Agent": "github-wrapped-readme" },
    body: JSON.stringify({ query, variables: { login: config.username, from: from.toISOString(), to: to.toISOString() } }),
  });
  const json = await res.json();
  if (json.errors || !json.data?.user) throw new Error(JSON.stringify(json.errors || json));
  const u = json.data.user;
  const days = u.contributionsCollection.contributionCalendar.weeks
    .flatMap((w) => w.contributionDays)
    .filter((d) => d.date.startsWith(String(year)))
    .map((d) => ({ date: d.date, count: d.contributionCount }));
  const langs = {};
  let stars = 0;
  for (const r of u.repositories.nodes) {
    stars += r.stargazerCount;
    for (const e of r.languages.edges) {
      langs[e.node.name] ??= { size: 0, color: e.node.color };
      langs[e.node.name].size += e.size;
    }
  }
  return { days, stars, repos: u.repositories.totalCount, langs, today: to.toISOString().slice(0, 10) };
}

function sampleData() {
  // Deterministic dummy numbers, only for previewing the layout.
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const days = [];
  const end = new Date(Date.UTC(year, 11, 21));
  for (let d = new Date(Date.UTC(year, 0, 1)); d <= end; d.setUTCDate(d.getUTCDate() + 1)) {
    const busy = [2, 3, 4, 7, 9, 10, 11].includes(d.getUTCMonth());
    const count = rnd() < (busy ? 0.55 : 0.25) ? Math.ceil(rnd() * (busy ? 9 : 4)) : 0;
    days.push({ date: d.toISOString().slice(0, 10), count });
  }
  const langs = {
    TypeScript: { size: 520000, color: "#3178c6" },
    PHP: { size: 260000, color: "#4F5D95" },
    Dart: { size: 180000, color: "#00B4AB" },
    JavaScript: { size: 90000, color: "#f1e05a" },
    CSS: { size: 40000, color: "#663399" },
    Python: { size: 20000, color: "#3572A5" },
  };
  return { days, stars: 12, repos: 26, langs, today: end.toISOString().slice(0, 10) };
}

function summarize({ days, stars, repos, langs, today }) {
  const total = days.reduce((s, d) => s + d.count, 0);
  const months = Array(12).fill(0);
  const weekdays = Array(7).fill(0);
  for (const d of days) {
    const dt = new Date(d.date + "T00:00:00Z");
    months[dt.getUTCMonth()] += d.count;
    weekdays[dt.getUTCDay()] += d.count;
  }
  let longest = 0, run = 0;
  for (const d of days) {
    run = d.count > 0 ? run + 1 : 0;
    longest = Math.max(longest, run);
  }
  const past = days.filter((d) => d.date <= today);
  let i = past.length - 1;
  if (i >= 0 && past[i].count === 0) i--; // today not counted yet is fine
  let current = 0;
  for (; i >= 0 && past[i].count > 0; i--) current++;
  const bestMonth = months.indexOf(Math.max(...months));
  const bestDay = weekdays.indexOf(Math.max(...weekdays));
  const langList = Object.entries(langs).map(([name, v]) => ({ name, ...v })).sort((a, b) => b.size - a.size);
  const langTotal = langList.reduce((s, l) => s + l.size, 0) || 1;
  let top = langList.slice(0, 5).map((l) => ({ ...l, pct: (l.size / langTotal) * 100 }));
  const rest = langList.slice(5).reduce((s, l) => s + l.size, 0);
  if (rest > 0) top.push({ name: "Other", color: "#6b6b73", size: rest, pct: (rest / langTotal) * 100 });
  return { total, months, longest, current, bestMonth, bestMonthCount: months[bestMonth], bestDay, bestDayCount: weekdays[bestDay], stars, repos, langs: top };
}

// ---------- svg helpers ----------

const font = (file) => readFileSync(join(here, "fonts", file)).toString("base64");
const FONTS = `@font-face{font-family:'AB';src:url(data:font/woff2;base64,${font("archivo-black.woff2")}) format('woff2')}
@font-face{font-family:'SM';src:url(data:font/woff2;base64,${font("space-mono-bold.woff2")}) format('woff2')}
.d{font-family:'AB','Arial Black',sans-serif}
.m{font-family:'SM',ui-monospace,monospace;font-weight:700;letter-spacing:.12em;text-transform:uppercase}
.grow{transform-box:fill-box;transform-origin:50% 100%;animation:grow .9s cubic-bezier(.2,.9,.3,1.2) both}
.pop{transform-box:fill-box;transform-origin:center;animation:pop .7s cubic-bezier(.2,.9,.3,1.4) both}
.spin{transform-box:fill-box;transform-origin:center;animation:twinkle 3s ease-in-out infinite}
@keyframes grow{from{transform:scaleY(0)}}
@keyframes pop{from{transform:scale(0)}}
@keyframes twinkle{0%,100%{transform:scale(1) rotate(0)}50%{transform:scale(.75) rotate(45deg)}}
@media (prefers-reduced-motion:reduce){.grow,.pop,.spin{animation:none}}${process.env.NO_ANIM ? '.grow,.pop,.spin{animation:none!important}' : ''}`;

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const fmt = (n) => n.toLocaleString("en-US");
// Archivo Black is wide: roughly 0.74em per character.
const fit = (text, max, width) => Math.min(max, Math.floor(width / (String(text).length * 0.74)));

const svg = (w, h, title, body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(title)}">
<title>${esc(title)}</title>
<style>${FONTS}</style>
<rect width="${w}" height="${h}" rx="28" fill="${C.bg}"/>
${body}
</svg>
`;

const sparkle = (cx, cy, r, color, cls = "spin") =>
  `<path class="${cls}" fill="${color}" d="M${cx} ${cy - r} C${cx + r * 0.12} ${cy - r * 0.12} ${cx + r * 0.12} ${cy - r * 0.12} ${cx + r} ${cy} C${cx + r * 0.12} ${cy + r * 0.12} ${cx + r * 0.12} ${cy + r * 0.12} ${cx} ${cy + r} C${cx - r * 0.12} ${cy + r * 0.12} ${cx - r * 0.12} ${cy + r * 0.12} ${cx - r} ${cy} C${cx - r * 0.12} ${cy - r * 0.12} ${cx - r * 0.12} ${cy - r * 0.12} ${cx} ${cy - r}Z"/>`;

// "story" progress bar across the top
const storyBar = (w, active) => {
  const n = 5, gap = 8, x0 = 32, len = (w - 64 - gap * (n - 1)) / n;
  return Array.from({ length: n }, (_, i) =>
    `<rect x="${x0 + i * (len + gap)}" y="22" width="${len}" height="4" rx="2" fill="${i < active ? C.white : "#33333a"}"/>`).join("");
};

// ---------- cards ----------

function hero(s) {
  const W = 840, H = 400;
  const name = `${config.name}\u2019s`;
  return svg(W, H, `${config.name}'s ${year} GitHub Wrapped`, `
${storyBar(W, 1)}
<text x="40" y="78" class="m" font-size="13" fill="${C.lime}">GitHub Wrapped · @${esc(config.username)}</text>
<text x="38" y="${78 + 70}" class="d" font-size="${fit(name, 66, 470)}" fill="${C.white}">${esc(name)}</text>
<text x="38" y="${78 + 140}" class="d" font-size="66" fill="${C.lime}">${year}</text>
<text x="38" y="${78 + 210}" class="d" font-size="66" fill="${C.white}">Wrapped</text>
<text x="40" y="340" font-family="Helvetica,Arial,sans-serif" font-size="17" font-weight="600" fill="#c9c9cf">${esc(config.tagline)}</text>
<g transform="translate(560 54)">
  <circle class="pop" cx="150" cy="96" r="92" fill="${C.lime}"/>
  <g class="pop" style="animation-delay:.15s"><rect x="18" y="150" width="104" height="104" rx="22" fill="${C.blue}" transform="rotate(-14 70 202)"/></g>
  <path class="pop" style="animation-delay:.3s" d="M248 140 V300 H108 C108 214 168 150 248 140Z" fill="${C.pink}"/>
  ${sparkle(150, 160, 26, C.white)}
</g>`);
}

function stats(s) {
  const W = 840, H = 520, g = 16, pad = 24;
  // contributions card
  const cW = 508, cH = 252;
  const maxM = Math.max(...s.months, 1);
  const barW = 26, barGap = (cW - 2 * pad - 12 * barW) / 11, barBase = cH - 40, barMax = 76;
  const bars = s.months.map((m, i) => {
    const h = Math.max(4, (m / maxM) * barMax);
    const x = pad + i * (barW + barGap);
    const best = i === s.bestMonth;
    return `<rect class="grow" style="animation-delay:${(i * 0.05).toFixed(2)}s" x="${x.toFixed(1)}" y="${(barBase - h).toFixed(1)}" width="${barW}" height="${h.toFixed(1)}" rx="5" fill="${C.ink}" fill-opacity="${best ? 1 : 0.28}"/>
<text x="${(x + barW / 2).toFixed(1)}" y="${cH - 18}" text-anchor="middle" class="m" font-size="10" fill="${C.ink}" fill-opacity=".6">${MONTHS[i][0]}</text>`;
  }).join("");
  const contrib = `<g transform="translate(${pad} ${pad})">
<rect width="${cW}" height="${cH}" rx="22" fill="${C.lime}"/>
<text x="${pad}" y="40" class="m" font-size="12" fill="${C.ink}">Contributions</text>
<text x="${pad - 3}" y="112" class="d" font-size="${fit(fmt(s.total), 76, 300)}" fill="${C.ink}">${fmt(s.total)}</text>
${bars}
</g>`;

  // streak card
  const sx = pad + cW + g, sW = W - sx - pad;
  const streak = `<g transform="translate(${sx} ${pad})">
<rect width="${sW}" height="${cH}" rx="22" fill="${C.pink}"/>
<text x="${pad}" y="40" class="m" font-size="12" fill="${C.ink}">Longest streak</text>
<text x="${pad - 3}" y="150" class="d" font-size="${fit(s.longest, 96, sW - 2 * pad)}" fill="${C.ink}">${s.longest}</text>
<text x="${pad}" y="186" font-family="Helvetica,Arial,sans-serif" font-size="18" font-weight="700" fill="${C.ink}">day${s.longest === 1 ? "" : "s"} in a row</text>
<text x="${pad}" y="${cH - 22}" class="m" font-size="10" fill="${C.ink}" fill-opacity=".7">Current streak: ${s.current} day${s.current === 1 ? "" : "s"}</text>
</g>`;

  // row 2
  const y2 = pad + cH + g, h2 = H - y2 - pad, w2 = (W - 2 * pad - 2 * g) / 3;
  const small = (i, fill, label, big, sub, ink, extra = "") => {
    const x = pad + i * (w2 + g);
    return `<g transform="translate(${x.toFixed(1)} ${y2})">
<rect width="${w2.toFixed(1)}" height="${h2}" rx="22" fill="${fill}"/>
<text x="${pad}" y="40" class="m" font-size="12" fill="${ink}">${label}</text>
<text x="${pad - 2}" y="${h2 - 62}" class="d" font-size="${fit(big, 64, w2 - 2 * pad)}" fill="${ink}">${esc(big)}</text>
<text x="${pad}" y="${h2 - 26}" class="m" font-size="10" fill="${ink}" fill-opacity=".7">${sub}</text>
${extra}
</g>`;
  };
  const row2 =
    small(0, C.lilac, "Best month", MONTHS[s.bestMonth], `${fmt(s.bestMonthCount)} contributions`, C.ink) +
    small(1, C.orange, "Best day", DAYS[s.bestDay], `${fmt(s.bestDayCount)} on ${DAYS_LONG[s.bestDay]}`, C.ink) +
    small(2, C.blue, "Stars", fmt(s.stars), `Across ${s.repos} public repos`, C.white, sparkle(w2 - 44, 42, 18, C.lime));

  return svg(W, H, `${year} stats: ${s.total} contributions, longest streak ${s.longest} days`, contrib + streak + row2);
}

function languages(s) {
  const W = 840, pad = 32, barY = 64, barH = 22, barW = W - 2 * pad;
  let x = pad;
  const segs = s.langs.map((l, i) => {
    const w = Math.max(3, (l.pct / 100) * barW);
    const r = `<rect x="${x.toFixed(1)}" y="${barY}" width="${w.toFixed(1)}" height="${barH}" fill="${l.color || "#888"}"/>`;
    x += w;
    return r;
  }).join("");
  const cols = 3, colW = barW / cols;
  const legend = s.langs.map((l, i) => {
    const lx = pad + (i % cols) * colW, ly = 128 + Math.floor(i / cols) * 30;
    return `<circle cx="${lx + 7}" cy="${ly - 5}" r="7" fill="${l.color || "#888"}"/>
<text x="${lx + 22}" y="${ly}" font-family="Helvetica,Arial,sans-serif" font-size="15" font-weight="700" fill="${C.white}">${esc(l.name)}</text>
<text x="${lx + colW - 24}" y="${ly}" text-anchor="end" class="m" font-size="12" fill="${C.muted}">${l.pct.toFixed(1)}%</text>`;
  }).join("");
  const H = 128 + Math.ceil(s.langs.length / cols) * 30 + 12;
  const topName = s.langs[0]?.name || "";
  return svg(W, H, `Top languages: ${s.langs.map((l) => l.name).join(", ")}`, `
<text x="${pad}" y="44" class="m" font-size="12" fill="${C.white}">Top languages</text>
<text x="${W - pad}" y="48" text-anchor="end" class="d" font-size="24" fill="${C.lime}">${esc(topName)}</text>
<clipPath id="bar"><rect x="${pad}" y="${barY}" width="${barW}" height="${barH}" rx="11"/></clipPath>
<g clip-path="url(#bar)">${segs}</g>
${legend}`);
}

// ---------- main ----------

const raw = sample ? sampleData() : await fetchData();
const s = summarize(raw);
const out = join(here, "out");
mkdirSync(out, { recursive: true });
writeFileSync(join(out, "hero.svg"), hero(s));
writeFileSync(join(out, "stats.svg"), stats(s));
writeFileSync(join(out, "languages.svg"), languages(s));
console.log(`Wrapped ${year}${sample ? " (SAMPLE DATA)" : ""}:`, JSON.stringify({ ...s, langs: s.langs.map((l) => `${l.name} ${l.pct.toFixed(1)}%`) }));
