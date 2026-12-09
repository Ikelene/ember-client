// What the charts of dynamic UI (PROTOCOL 18.4 `chart`) need that isn't drawing: nice ticks, number text, stacking. No imports (the node tests read it).
// "nice" ticks: about `count` steps of 1, 2, 5 x 10^n that cover [lo, hi]
export function niceTicks(lo, hi, count = 5) {
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return { min: 0, max: 1, ticks: [0, 1], step: 1 };
  if (hi === lo) { if (lo === 0) hi = 1; else { const p = Math.abs(lo) * 0.1 || 1; lo -= p; hi += p; } }
  const raw = (hi - lo) / Math.max(1, count), pow = 10 ** Math.floor(Math.log10(raw)), f = raw / pow;
  const step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * pow, min = Math.floor(lo / step + 1e-9) * step, max = Math.ceil(hi / step - 1e-9) * step, ticks = [];
  for (let v = min, i = 0; v <= max + step * 1e-6 && i < 50; v += step, i++) ticks.push(Math.abs(v) < step * 1e-9 ? 0 : Number(v.toPrecision(12)));
  return { min, max: ticks.at(-1) ?? max, ticks, step };
}
const trim = n => String(Number(n.toFixed(2)));
export function compact(n) {
  const a = Math.abs(n);
  if (a >= 1e9) return `${trim(n / 1e9)}B`;
  if (a >= 1e6) return `${trim(n / 1e6)}M`;
  if (a >= 1e4) return `${trim(n / 1e3)}k`;
  return trim(n);
}
function lengthShort(sec) { // seconds -> "3h 12m"
  const s = Math.round(Math.abs(sec)), d = Math.floor(s / 86400), h = Math.floor(s / 3600) % 24, m = Math.floor(s / 60) % 60;
  const t = d ? `${d}d${h ? ` ${h}h` : ''}` : h ? `${h}h${m ? ` ${m}m` : ''}` : m ? `${m}m${s % 60 ? ` ${s % 60}s` : ''}` : `${s}s`;
  return sec < 0 ? `-${t}` : t;
}
// format: number | percent (the value is already in percent: 42 = 42%) | duration (seconds). tick = short, for the axis
export function formatValue(v, format, tick = false) {
  if (format === 'duration') return lengthShort(v);
  const base = tick ? compact(v) : Number(v.toFixed(2)).toLocaleString();
  return format === 'percent' ? `${base}%` : base;
}
// the range the axis must cover, and for stacked series the [from, to] of every part
export function extent(series, labelCount, { stacked = false, zero = true } = {}) {
  let lo = Infinity, hi = -Infinity;
  const parts = series.map(() => Array(labelCount));
  for (let i = 0; i < labelCount; i++) {
    let pos = 0, neg = 0;
    series.forEach((s, k) => {
      const v = s.values[i];
      if (stacked) { const from = v >= 0 ? pos : neg; if (v >= 0) pos += v; else neg += v; parts[k][i] = [from, from + v]; lo = Math.min(lo, from, from + v); hi = Math.max(hi, from, from + v); }
      else { parts[k][i] = [0, v]; lo = Math.min(lo, v); hi = Math.max(hi, v); }
    });
  }
  if (!Number.isFinite(lo)) { lo = 0; hi = 1; }
  if (zero) { lo = Math.min(lo, 0); hi = Math.max(hi, 0); }
  return { lo, hi, parts };
}
// every k-th label so they don't run into each other
export const labelStep = (count, room, each) => Math.max(1, Math.ceil((count * each) / Math.max(1, room)));
