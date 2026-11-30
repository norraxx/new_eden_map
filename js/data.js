// Arrays derived from the universe data D: names, positions, security, gate graph, region centres;
// LOWER/SORTED: system names for searching and alphabetical lists.

// ---------- data ----------
const N = D.sys.length;
const NAME = new Array(N), X = new Float64Array(N), Y = new Float64Array(N), SEC = new Float32Array(N),
      CON = new Int32Array(N), REG = new Int32Array(N), JOVE = new Uint8Array(N), CIDX = new Uint8Array(N);
const SECCOL = ['#8d3264', '#722020', '#bc1117', '#ce440f', '#dc6d07', '#f3fd82', '#71e554', '#60dba3', '#4ecef8', '#399aeb', '#2c75e1'];
const secDisp = s => (s > 0 && s < 0.05) ? 0.1 : Math.floor(s * 10 + 0.5) / 10;
const secIdx = s => { const d = secDisp(s); return d <= 0 ? 0 : Math.min(10, Math.round(d * 10)); };
D.sys.forEach((s, i) => {
  NAME[i] = s[0]; X[i] = s[1]; Y[i] = s[2]; SEC[i] = s[3]; CON[i] = s[4]; REG[i] = s[5]; JOVE[i] = s[6];
  CIDX[i] = secIdx(s[3]);
});
const SYSID = new Int32Array(N), STAR = new Uint8Array(N), PLAN = new Array(N), MOONS = new Int32Array(N),
      BELTS = new Int32Array(N), STAT = new Array(N);
const HGT = new Float64Array(N);   // third coordinate: jump distances are measured in 3D
D.sys.forEach((s, i) => { SYSID[i] = s[7]; STAR[i] = s[8]; PLAN[i] = s[9]; MOONS[i] = s[10]; BELTS[i] = s[11]; STAT[i] = s[12]; HGT[i] = s[13]; });
const BY_SID = new Map(); SYSID.forEach((id, i) => BY_SID.set(id, i));
const E = D.edges, M = E.length / 2;
const ADJ = Array.from({ length: N }, () => []);
const ECLS = [[], [], []];   // 0 same constellation, 1 same region, 2 between regions
for (let e = 0; e < M; e++) {
  const a = E[2 * e], b = E[2 * e + 1];
  ADJ[a].push(b); ADJ[b].push(a);
  ECLS[CON[a] === CON[b] ? 0 : REG[a] === REG[b] ? 1 : 2].push(a, b);
}
ADJ.forEach(l => l.sort((a, b) => NAME[a].localeCompare(NAME[b])));
const byName = new Map(NAME.map((n, i) => [n.toLowerCase(), i]));
const joveCount = JOVE.reduce((a, b) => a + b, 0);

// region centroids
const RC = D.regions.map(() => ({ x: 0, y: 0, n: 0 }));
for (let i = 0; i < N; i++) { const r = RC[REG[i]]; r.x += X[i]; r.y += Y[i]; r.n++; }
RC.forEach(r => { r.x /= r.n; r.y /= r.n; });
// Pochven's systems are scattered across empire space and Yasna Zakh is a single system,
// so a label at their centre would point at the wrong place
const REGION_ORDER = D.regions.map((_, i) => i).filter(i => !['Pochven', 'Yasna Zakh'].includes(D.regions[i]))
  .sort((a, b) => RC[b].n - RC[a].n);
let regionW = null;

let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
for (let i = 0; i < N; i++) {
  if (X[i] < minX) minX = X[i]; if (X[i] > maxX) maxX = X[i];
  if (Y[i] < minY) minY = Y[i]; if (Y[i] > maxY) maxY = Y[i];
}

const LOWER = NAME.map(n => n.toLowerCase());
const SORTED = NAME.map((_, i) => i).sort((a, b) => LOWER[a] < LOWER[b] ? -1 : LOWER[a] > LOWER[b] ? 1 : 0);
