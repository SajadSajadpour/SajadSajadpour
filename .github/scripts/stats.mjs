// Builds a self-hosted "activity" card (dist/stats.svg) from the GitHub GraphQL API.
// No third-party stats service, so the image never rate-limits or goes down.
// Usage: GITHUB_TOKEN=... GH_USER=... node .github/scripts/stats.mjs dist/stats.svg
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
const user = process.env.GH_USER;
const token = process.env.GITHUB_TOKEN;
const out = process.argv[2] ?? "dist/stats.svg";
if (!user || !token) throw new Error("GH_USER and GITHUB_TOKEN are required");
const query = `query($login: String!) {
  
user(login: $login) {
    
contributionsCollection {
      
contributionCalendar {
        
totalContributions
        
weeks { contributionDays { date contributionCount } }
      
}
      
totalPullRequestContributions
    
}
  
}
}`;
const res = await fetch("https://api.github.com/graphql", {
  
method: "POST",
  
headers: { Authorization: `bearer ${token}`, "Content-Type": "application/json" },
  
body: JSON.stringify({ query, variables: { login: user } }),
});
const json = await res.json();
if (!res.ok || json.errors) throw new Error(JSON.stringify(json.errors ?? json));
const cc = json.data.user.contributionsCollection;
const cal = cc.contributionCalendar;
const days = cal.weeks.flatMap((w) => w.contributionDays);
// Streaks (a streak that hasn't been extended *today yet* still counts as current).
let longest = 0, run = 0;
for (const d of days) { run = d.contributionCount > 0 ? run + 1 : 0; longest = Math.max(longest, run); }
let current = 0, i = days.length - 1;
if (i >= 0 && days[i].contributionCount === 0) i--;
for (; i >= 0 && days[i].contributionCount > 0; i--) current++;
const activeDays = days.filter((d) => d.contributionCount > 0).length;
const weekly = cal.weeks.map((w) => w.contributionDays.reduce((s, d) => s + d.contributionCount, 0)).slice(-52);
const fmt = (n) => n.toLocaleString("en-US");
// Layout
const W = 1200, H = 230;
const chart = { x: 560, y: 70, w: 600, h: 110 };
const gap = 2;
const bw = (chart.w - gap * (weekly.length - 1)) / weekly.length;
const max = Math.max(1, ...weekly);
const base = chart.y + chart.h;
const bars = weekly.map((v, k) => {
  
const h = v === 0 ? 0 : Math.max(3, (v / max) * chart.h);
  
const x = chart.x + k * (bw + gap);
  
if (h === 0) return "";
  
// rounded data-end (top), square at the baseline
  
const r = Math.min(4, bw / 2, h);
  
return `<path d="M${x.toFixed(1)} ${base} V${(base - h + r).toFixed(1)} Q${x.toFixed(1)} ${(base - h).toFixed(1)} ${(x + r).toFixed(1)} ${(base - h).toFixed(1)} H${(x + bw - r).toFixed(1)} Q${(x + bw).toFixed(1)} ${(base - h).toFixed(1)} ${(x + bw).toFixed(1)} ${(base - h + r).toFixed(1)} V${base}Z" fill="#14b8a6"><title>Week of ${cal.weeks.slice(-52)[k].contributionDays[0].date}: ${v}</title></path>`;
}).join("");
const peakIdx = weekly.indexOf(max);
const peakX = chart.x + peakIdx * (bw + gap) + bw / 2;
const peakAnchor = peakIdx > weekly.length - 6 ? "end" : peakIdx < 5 ? "start" : "middle";
const stat = (x, value, label) => `
  
<text x="${x}" y="125" class="sans" font-size="40" font-weight="700" fill="#f8fafc">${value}</text>
  
<text x="${x}" y="152" class="mono" font-size="12" fill="#94a3b8">${label}</text>`;
const updated = new Date().toISOString().slice(0, 10);
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-labelledby="t">
<title id="t">${fmt(cal.totalContributions)} contributions in the last year, current streak ${current} days, longest streak ${longest} days</title>
<defs>
<linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0b1220"/><stop offset="1" stop-color="#111c2e"/></linearGradient>
<style>
.mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace; }
.sans { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif; }
</style>
</defs>
<rect width="${W}" height="${H}" rx="18" fill="url(#bg)"/>
<rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="18" fill="none" stroke="#1f2937"/>
<text x="40" y="44" class="sans" font-size="20" font-weight="700" fill="#f8fafc">Activity</text>
${stat(40, fmt(cal.totalContributions), "contributions · last year")}
${stat(260, `${current}d`, "current streak")}
${stat(410, `${longest}d`, "longest streak")}
<text x="40" y="196" class="mono" font-size="12" fill="#64748b">${activeDays} active days · ${fmt(cc.totalPullRequestContributions)} pull requests</text>
<text x="${chart.x}" y="44" class="mono" font-size="12" fill="#94a3b8">contributions per week · last 52 weeks</text>
<g>${bars}</g>
<line x1="${chart.x}" y1="${base + 0.5}" x2="${chart.x + chart.w}" y2="${base + 0.5}" stroke="#334155"/>
<text x="${peakX}" y="${base - (max / max) * chart.h - 8}" text-anchor="${peakAnchor}" class="mono" font-size="11" fill="#cbd5e1">peak ${fmt(max)}</text>
<text x="${chart.x + chart.w}" y="${base + 22}" text-anchor="end" class="mono" font-size="11" fill="#64748b">updated ${updated}</text>
</svg>`;
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, svg);
console.log(`wrote ${out}: ${cal.totalContributions} contributions, streak ${current}/${longest}`);
