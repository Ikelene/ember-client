// originChats' mark: their site's own icon (through Nookara's favicon proxy, so originchats.com never sees who looks), and a drawn
// ring-shaped speech bubble after it while that can't load. The label that goes with it below.
import { useState } from 'react';
import { siteIcon } from '../appClients.js';
import './oc.css';

export const OC_ICON = siteIcon('https://originchats.com');
let broken = false;

export function OcIcon({ size = 16, className = '' }) {
  const [, bump] = useState(0);
  if (OC_ICON && !broken) return <img className={`oc-icon oc-logo ${className}`} src={OC_ICON} width={size} height={size} alt="" aria-hidden="true" onError={() => { broken = true; bump(n => n + 1); }} />;
  return (
    <svg className={`oc-icon ${className}`} width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M5.9 14.6 4.4 19.6 9.6 18.4A7.6 7.6 0 1 0 5.9 14.6Z" stroke="currentColor" strokeWidth="2.3" strokeLinejoin="round" />
    </svg>
  );
}
export const OcChip = ({ className = '' }) => <span className={`oc-chip ${className}`} title="An originChats server. Some things don't work there."><OcIcon size={12} />originChats</span>;
