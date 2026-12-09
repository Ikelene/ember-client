// What a profile badge's hover card needs (data-tip-badge on the badge, Tooltip.jsx BadgeTip draws it). Evolving Nookara
// badges (account age, Pro time, Developer, credits) also carry level, max_level and progress: { current, next, unit, next_name }.
export const badgeTipData = b => JSON.stringify({
  name: b.name, icon: b.icon_url, description: b.description || '',
  ...(b.level && b.max_level ? { level: b.level, max: b.max_level, progress: b.progress || null } : {}),
});

const months = n => (n % 12 === 0 && n >= 12 ? (n === 12 ? '1 year' : `${n / 12} years`) : n === 1 ? '1 month' : `${n} months`);
// "Tree at 1 year · 10 months now"
export function badgeNextText(p) {
  if (!p) return 'Highest level';
  if (p.unit === 'share') return `${p.next_name}: hold over half of all credits`;
  if (p.unit === 'credits') return `${p.next_name} at ${p.next} credits${p.current != null ? ` · ${p.current} now` : ''}`;
  if (p.unit === 'projects') return `${p.next_name} at ${p.next} projects${p.current != null ? ` · ${p.current} now` : ''}`;
  return `${p.next_name} at ${months(p.next)}${p.current != null ? ` · ${months(p.current)} now` : ''}`;
}
