import { EMBER_LIT, EMBER_REST } from './emberLogo.js';
export function EmberLogo({ size = 16, tile = false, className = '' }) {
  return (
    <svg className={`bf-logo ${tile ? 'tile' : ''} ${className}`} width={size} height={size} viewBox="0 0 100 100" aria-hidden="true" focusable="false">
      {tile && <rect width="100" height="100" fill="#151315" />}
      <g transform={tile ? 'translate(50 50) scale(.76) translate(-50 -50)' : undefined}><path d={EMBER_REST} fill={tile ? '#e9e4df' : 'currentColor'} /><path d={EMBER_LIT} fill="#e0263c" /></g>
    </svg>
  );
}
