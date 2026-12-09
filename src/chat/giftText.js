// Words for Nookara Pro gifts (Gifts.jsx). No React, so it can be tested.

// 1 -> "1 week", 3 -> "3 weeks", 52 -> "1 year", 104 -> "2 years" (the same as Nookara's pro-gifts.js lengthText)
export function giftLength(weeks) {
  const w = Number(weeks) || 0;
  if (w >= 52 && w % 52 === 0) return `${w / 52} year${w === 52 ? '' : 's'}`;
  return `${w} week${w === 1 ? '' : 's'}`;
}

const ERRORS = {
  not_found: "That gift link doesn't work.",
  already_redeemed: 'Someone already claimed this gift.',
  already_redeemed_by_you: 'You already claimed this gift.',
  gift_revoked: 'This gift no longer works.',
  lasting_pro: 'Your Pro never runs out, so there is nothing to add this to. Send the link to someone else instead.',
  user_banned: "This account can't claim gifts.",
  own_clients_only: 'Claim it on the Nookara website or in Ember.',
  insufficient_balance: "You don't have enough credits for this.",
  invalid_weeks: 'Pick a number of weeks.',
  too_many_weeks: "That's more weeks than a gift can hold.",
  payment_coming_soon: 'Paying with money is coming soon.',
  signed_out: 'Sign in with your Nookara account first.',
  insufficient_scope: 'Ember needs a new permission for that. Sign out of Ember and sign in again.',
};
export const giftError = code => ERRORS[code] || "That didn't work - try again in a bit.";

// a gift in your inventory: "Not claimed yet", "Claimed by @x on <date>", "You claimed it on <date>", "Revoked by Nookara staff", "Refunded"
export function giftStatusLine(g, myId, day = d => String(d || '').slice(0, 10)) {
  if (g.status === 'active') return 'Not claimed yet';
  if (g.status === 'redeemed') {
    if (g.redeemed_by && myId != null && Number(g.redeemed_by.id) === Number(myId)) return `You claimed it on ${day(g.redeemed_at)}`;
    return `Claimed by ${g.redeemed_by?.username ? '@' + g.redeemed_by.username : 'someone'} on ${day(g.redeemed_at)}`;
  }
  if (g.status === 'refunded') return 'Refunded';
  return 'Revoked by Nookara staff';
}
