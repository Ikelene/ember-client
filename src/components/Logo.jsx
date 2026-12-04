// Same mark as Nookara's public/assets/logo.svg. Inside Ember it stands for Nookara (the System account), so it keeps
// Nookara's purple whatever Ember's accent is.
export default function Logo({ size = 22 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
      <rect x="20" y="20" width="60" height="16" fill="#9d8ad1" />
      <rect x="20" y="42" width="60" height="16" fill="#8a8a92" />
      <rect x="20" y="64" width="60" height="16" fill="#8a8a92" fillOpacity="0.5" />
    </svg>
  );
}
