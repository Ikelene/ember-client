import { EMBER_OUTLINE } from './emberLogo.js';

export function BootMark({ size = 88, className = '' }) {
  return (
    <svg className={`vc-bootmark ${className}`} width={size} height={size} viewBox="0 0 100 100" aria-hidden="true" focusable="false" style={{ '--boot-t': `${-(Math.round(performance.now()) % 2400)}ms` }}>
      <path className="base" d={EMBER_OUTLINE} pathLength="100" />
      <path className="run" d={EMBER_OUTLINE} pathLength="100" />
    </svg>
  );
}

// the loading animation: a ring of six hexagons that grow in one by one and shrink away in the same order (Nat's Wait cursor,
// redrawn as crisp SVG: 23 frames of 1/30 s, sizes and greys measured from the cursor's 64 px frames). index.html draws the
// same markup before the scripts load; --boot-t keeps both on one clock so it doesn't restart at the hand-over.
const HEX_PTS = '0.00,-10.60 9.18,-5.30 9.18,5.30 0.00,10.60 -9.18,5.30 -9.18,-5.30';
const HEX_AT = [[22.5, 16.5], [41.5, 16.5], [51, 32], [41.5, 47.5], [22.5, 47.5], [13, 32]];
export function BootHex({ size = 96 }) {
  return (
    <svg className="vc-boot-hex" viewBox="0 0 64 64" width={size} height={size} aria-hidden="true" focusable="false" style={{ '--boot-t': `${-(Math.round(performance.now()) % 767)}ms` }}>
      {HEX_AT.map(([x, y], k) => <g key={k} transform={`translate(${x} ${y})`}><polygon className="h" points={HEX_PTS} style={{ '--k': k, fillOpacity: ((100 + 20 * k) / 255).toFixed(2) }} /></g>)}
    </svg>
  );
}

export function BootScreen() {
  return (
    <div className="vc-boot" role="status" aria-label="Loading Ember">
      <div className="vc-boot-in"><BootHex /><span className="vc-boot-name">Ember</span></div>
    </div>
  );
}
