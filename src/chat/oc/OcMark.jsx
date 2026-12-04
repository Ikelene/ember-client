// originChats' mark (a ring-shaped speech bubble, after their app's icon) and the label that goes with it
import './oc.css';

export function OcIcon({ size = 16, className = '' }) {
  return (
    <svg className={`oc-icon ${className}`} width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M5.9 14.6 4.4 19.6 9.6 18.4A7.6 7.6 0 1 0 5.9 14.6Z" stroke="currentColor" strokeWidth="2.3" strokeLinejoin="round" />
    </svg>
  );
}
export const OcChip = ({ className = '' }) => <span className={`oc-chip ${className}`} title="An originChats server. Some things don't work there."><OcIcon size={12} />originChats</span>;
