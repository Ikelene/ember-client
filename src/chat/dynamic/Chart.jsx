// Dynamic UI (PROTOCOL 18.4): `chart`, `sparkline` and `stat`. Drawn as plain SVG, no chart library: the data is all that came over the wire.
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { PluginIcon } from './icons.jsx';
import { extent, formatValue, labelStep, niceTicks } from './chartMath.js';

const TONE = { neutral: 'var(--dim)', accent: 'var(--accent)', success: '#4fae72', warning: '#d19a35', danger: '#dd5f5f' };
const PALETTE = ['var(--accent)', '#4fae72', '#d19a35', '#dd5f5f', '#5aa0d6', '#a77bd1', '#4fb3b3', '#c46fa0', '#8aa13d', '#c9794a', '#6f7fd6', '#9a9a9a'];
const colorOf = (s, i) => s.color || TONE[s.tone] || PALETTE[i % PALETTE.length];
const HEIGHT = { small: 150, medium: 230, large: 340 };
const cut = (t, n) => (t.length > n ? `${t.slice(0, n - 1)}…` : t);

function useWidth() {
  const ref = useRef(null), [w, setW] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    setW(Math.floor(el.getBoundingClientRect().width));
    if (typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(([e]) => setW(Math.floor(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

function Tip({ at, w, title, rows }) {
  return (
    <div className="dy-tip" style={{ top: Math.max(0, at.y - 8), ...(at.x > w / 2 ? { right: Math.max(0, w - at.x + 12) } : { left: at.x + 12 }) }} role="status">
      {title && <b>{title}</b>}
      {rows.map((r, i) => <div key={i}><i style={{ background: r.color }} />{r.name && <span>{r.name}</span>}<em>{r.text}</em></div>)}
    </div>
  );
}
const Legend = ({ items }) => <div className="dy-legend">{items.map((x, i) => <span key={i}><i style={{ background: x.color }} />{x.name}</span>)}</div>;

function Cartesian({ n, w }) {
  const [hover, setHover] = useState(null), svg = useRef(null);
  const { kind, labels, series, format } = n, L = labels.length, S = series.length, horizontal = kind === 'bar' && n.horizontal === true, stacked = n.stacked === true && kind !== 'line';
  const cats = horizontal ? Math.max(HEIGHT[n.height || 'medium'], Math.min(900, L * (stacked || S === 1 ? 24 : S * 9 + 12) + 40)) : HEIGHT[n.height || 'medium'];
  const H = cats, ex = useMemo(() => extent(series, L, { stacked, zero: kind !== 'line' || series.every(s => s.values.every(v => v >= 0)) }), [series, L, stacked, kind]);
  const tickText = v => formatValue(v, format, true);
  // first a rough plot size to choose the ticks, then the real margins from the tick text
  const rough = horizontal ? w - 120 : H - 40, ticks = niceTicks(ex.lo, ex.hi, Math.max(2, Math.floor(rough / (horizontal ? 70 : 38))));
  const catLeft = horizontal ? Math.min(150, Math.max(...labels.map(l => Math.min(l.length, 20))) * 6.4 + 14) : 0;
  const ml = (horizontal ? catLeft : Math.max(...ticks.ticks.map(t => tickText(t).length)) * 6.4 + 14) + (n.y_label ? 16 : 0), mr = 14, mt = 8, mb = 24 + (n.x_label ? 16 : 0);
  const pw = Math.max(40, w - ml - mr), ph = Math.max(40, H - mt - mb), vlen = horizontal ? pw : ph, clen = horizontal ? ph : pw;
  const val = v => ((v - ticks.min) / (ticks.max - ticks.min)) * vlen; // distance from the axis start along the value axis
  const band = clen / L, step = !horizontal && kind !== 'bar' && L > 1 ? clen / (L - 1) : band;
  const centre = i => (kind === 'bar' || L === 1 ? (i + 0.5) * band : i * step);
  // value-axis position -> pixel (x for horizontal bars, y otherwise)
  const vx = v => ml + val(v), vy = v => mt + ph - val(v), cx = i => ml + centre(i), cy = i => mt + centre(i);
  const skip = labelStep(L, horizontal ? ph : pw, horizontal ? 15 : Math.min(14, Math.max(...labels.map(l => l.length))) * 6 + 10);
  const move = e => {
    const r = svg.current.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top, pos = horizontal ? py - mt : px - ml;
    if (pos < 0 || pos > clen || (horizontal ? px < ml : py < mt || py > mt + ph)) { setHover(null); return; }
    const i = kind === 'bar' || L === 1 ? Math.floor(pos / band) : Math.round(pos / step);
    setHover({ i: Math.min(L - 1, Math.max(0, i)), x: px, y: py });
  };
  const rows = hover ? series.map((s, k) => ({ name: S > 1 ? s.name : n.title ? s.name : '', color: colorOf(s, k), text: formatValue(s.values[hover.i], format) })) : [];
  const d = (k, line) => series[k].values.map((v, i) => `${i ? 'L' : 'M'}${cx(i).toFixed(1)} ${vy(stacked ? ex.parts[k][i][1] : v).toFixed(1)}`).join('');
  return (
    <div className="dy-plot" onPointerLeave={() => setHover(null)}>
      <svg ref={svg} width={w} height={H} viewBox={`0 0 ${w} ${H}`} onPointerMove={move} onPointerDown={move} role="img" aria-label={n.title || 'Chart'}>
        {/* grid + value axis */}
        {ticks.ticks.map(t => (horizontal
          ? <g key={t}><line className={`dy-grid-l${t === 0 ? ' zero' : ''}`} x1={vx(t)} x2={vx(t)} y1={mt} y2={mt + ph} /><text className="dy-ax" x={vx(t)} y={H - mb + 15} textAnchor="middle">{tickText(t)}</text></g>
          : <g key={t}><line className={`dy-grid-l${t === 0 ? ' zero' : ''}`} x1={ml} x2={ml + pw} y1={vy(t)} y2={vy(t)} /><text className="dy-ax" x={ml - 6} y={vy(t) + 4} textAnchor="end">{tickText(t)}</text></g>))}
        {/* categories */}
        {labels.map((l, i) => (i % skip ? null : horizontal
          ? <text key={i} className="dy-ax" x={ml - 6} y={cy(i) + 4} textAnchor="end">{cut(l, 20)}</text>
          : <text key={i} className="dy-ax" x={cx(i)} y={H - mb + 15} textAnchor="middle">{cut(l, 14)}</text>))}
        {hover && kind === 'bar' && (horizontal ? <rect className="dy-hover" x={ml} y={mt + hover.i * band} width={pw} height={band} /> : <rect className="dy-hover" x={ml + hover.i * band} y={mt} width={band} height={ph} />)}
        {hover && kind !== 'bar' && <line className="dy-rule" x1={cx(hover.i)} x2={cx(hover.i)} y1={mt} y2={mt + ph} />}
        {kind === 'bar' && series.map((s, k) => labels.map((_, i) => {
          const [a, b] = ex.parts[k][i], w1 = stacked ? band * 0.72 : (band * 0.8) / S, off = stacked ? band * 0.14 : band * 0.1 + k * w1;
          if (a === b) return null;
          return horizontal
            ? <rect key={`${k}.${i}`} x={vx(Math.min(a, b))} y={mt + i * band + off} width={Math.max(1, Math.abs(vx(b) - vx(a)))} height={Math.max(1, w1 - (S > 1 && !stacked ? 1 : 0))} style={{ fill: colorOf(s, k) }} />
            : <rect key={`${k}.${i}`} x={ml + i * band + off} y={vy(Math.max(a, b))} width={Math.max(1, w1 - (S > 1 && !stacked ? 1 : 0))} height={Math.max(1, Math.abs(vy(b) - vy(a)))} style={{ fill: colorOf(s, k) }} />;
        }))}
        {kind === 'area' && series.map((s, k) => {
          if (L < 2) return null;
          const top = d(k), back = labels.map((_, j) => L - 1 - j).map(i => `L${cx(i).toFixed(1)} ${vy(stacked ? ex.parts[k][i][0] : 0).toFixed(1)}`).join('');
          return <path key={`a${k}`} d={`${top}${back}Z`} className="dy-area" style={{ fill: colorOf(s, k) }} />;
        })}
        {kind !== 'bar' && series.map((s, k) => (L > 1 ? <path key={`l${k}`} d={d(k)} className="dy-line" style={{ stroke: colorOf(s, k) }} /> : null))}
        {kind !== 'bar' && series.map((s, k) => labels.map((_, i) => ((L <= 40 || hover?.i === i)
          ? <rect key={`p${k}.${i}`} className="dy-pt" x={cx(i) - (hover?.i === i ? 3.5 : 2.5)} y={vy(stacked ? ex.parts[k][i][1] : s.values[i]) - (hover?.i === i ? 3.5 : 2.5)} width={hover?.i === i ? 7 : 5} height={hover?.i === i ? 7 : 5} style={{ fill: colorOf(s, k) }} /> : null)))}
        {n.x_label && <text className="dy-ax t" x={ml + pw / 2} y={H - 3} textAnchor="middle">{n.x_label}</text>}
        {n.y_label && <text className="dy-ax t" transform={`translate(11 ${mt + ph / 2}) rotate(-90)`} textAnchor="middle">{n.y_label}</text>}
      </svg>
      {hover && <Tip at={hover} w={w} title={labels[hover.i]} rows={rows} />}
    </div>
  );
}

function Pie({ n, w }) {
  const [hover, setHover] = useState(null), [{ values }] = n.series, total = values.reduce((a, b) => a + b, 0), size = Math.min(w, HEIGHT[n.height || 'medium']), r = size / 2 - 4, c = size / 2;
  const slices = [];
  let at = -Math.PI / 2;
  values.forEach((v, i) => {
    const sweep = total > 0 ? (v / total) * Math.PI * 2 : 0;
    if (sweep > 0) slices.push({ i, a0: at, a1: at + sweep, full: sweep >= Math.PI * 2 - 1e-6 });
    at += sweep;
  });
  const pt = a => `${(c + r * Math.cos(a)).toFixed(2)} ${(c + r * Math.sin(a)).toFixed(2)}`;
  const color = i => PALETTE[i % PALETTE.length], text = i => `${formatValue(values[i], n.format)}${total > 0 ? ` (${Math.round((values[i] / total) * 100)}%)` : ''}`;
  return (
    <div className={`dy-pie${w < 360 ? ' narrow' : ''}`} onPointerLeave={() => setHover(null)}>
      <div className="dy-plot" style={{ width: size, height: size }}>
        <svg width={size} height={size} role="img" aria-label={n.title || 'Chart'}>
          {slices.map(s => (s.full
            ? <circle key={s.i} cx={c} cy={c} r={r} className={`dy-slice${hover?.i === s.i ? ' on' : ''}`} style={{ fill: color(s.i) }} onPointerMove={e => setHover({ i: s.i, x: e.nativeEvent.offsetX, y: e.nativeEvent.offsetY })} />
            : <path key={s.i} d={`M${c} ${c}L${pt(s.a0)}A${r} ${r} 0 ${s.a1 - s.a0 > Math.PI ? 1 : 0} 1 ${pt(s.a1)}Z`} className={`dy-slice${hover?.i === s.i ? ' on' : ''}`} style={{ fill: color(s.i) }} onPointerMove={e => setHover({ i: s.i, x: e.nativeEvent.offsetX, y: e.nativeEvent.offsetY })} />))}
        </svg>
        {hover && <Tip at={hover} w={size} title={n.labels[hover.i]} rows={[{ color: color(hover.i), name: '', text: text(hover.i) }]} />}
      </div>
      <ul className="dy-legend list">{n.labels.map((l, i) => <li key={i} className={hover?.i === i ? 'on' : ''} onPointerEnter={() => setHover(h => h || { i, x: size / 2, y: size / 2 })} onPointerLeave={() => setHover(null)}><i style={{ background: color(i) }} /><span>{l}</span><em>{text(i)}</em></li>)}</ul>
    </div>
  );
}

export function Chart({ n }) {
  const [ref, w] = useWidth();
  return (
    <figure className="dy-chart" ref={ref}>
      {n.title && <figcaption>{n.title}</figcaption>}
      {w > 0 && (n.kind === 'pie' ? <Pie n={n} w={w} /> : <Cartesian n={n} w={w} />)}
      {w > 0 && n.kind !== 'pie' && n.series.length > 1 && <Legend items={n.series.map((s, k) => ({ name: s.name, color: colorOf(s, k) }))} />}
    </figure>
  );
}

export function Sparkline({ n, tone, className = '' }) {
  const v = n.values, lo = Math.min(...v), hi = Math.max(...v), span = hi - lo || 1, W = 100, H = 30;
  const xy = v.map((y, i) => [(i / (v.length - 1)) * W, H - 3 - ((y - lo) / span) * (H - 6)]), line = xy.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(2)} ${y.toFixed(2)}`).join('');
  const color = TONE[tone || n.tone] || 'var(--accent)';
  return (
    <span className={`dy-spark ${className}`} title={n.label || undefined}>
      {(n.label || n.value_text) && <span className="dy-spark-t">{n.label && <span>{n.label}</span>}{n.value_text && <b>{n.value_text}</b>}</span>}
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={n.label || 'Trend'}>
        <path d={`${line}L${W} ${H}L0 ${H}Z`} style={{ fill: color }} className="dy-area" />
        <path d={line} style={{ stroke: color }} className="dy-line" vectorEffect="non-scaling-stroke" />
      </svg>
    </span>
  );
}

export function Stat({ n }) {
  const up = /^\s*\+/.test(n.delta || ''), down = /^\s*[-−–]/.test(n.delta || ''), tone = n.tone || (up ? 'success' : down ? 'danger' : 'neutral');
  return (
    <div className={`dy-stat${n.tone ? ` t-${n.tone}` : ''}`}>
      <span className="dy-stat-l">{n.icon && <PluginIcon name={n.icon} size={14} />}{n.label}</span>
      <span className="dy-stat-v"><b>{n.value}</b>{n.delta && <em className={`t-${tone}`}>{n.delta}</em>}</span>
      {n.values?.length > 1 && <Sparkline n={{ values: n.values }} tone={n.tone || 'accent'} />}
    </div>
  );
}
