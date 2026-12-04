// Rotur accounts (rotur.dev, the accounts of originChats) on Ember homeservers. A homeserver whose admins switched the "rotur"
// login method on lets them in (ember-server PROTOCOL 4a "rotur"); they are an account of rotur.dev there, name@rotur.dev.
// Rotur signs no tokens for other homeservers the way an Ember homeserver does (4b), so each homeserver is signed in to with
// rotur once. Pure: nothing from the browser.
export const ROTUR_DOMAIN = 'rotur.dev';
// the account in a session (homeserver.js) is a rotur one
export const isRotur = account => account?.remote === true && account.domain === ROTUR_DOMAIN;
// the id of a homeserver's Rotur login method. hs: resolve()'s answer, or a discovery doc -> id | null
export const roturMethod = hs => {
  const list = hs?.methods || hs?.login?.methods;
  const m = Array.isArray(list) ? list.find(x => x?.kind === 'rotur' && typeof x.id === 'string' && x.id) : null;
  return m ? m.id : null;
};
// the same Rotur account, signed in on two homeservers
export const sameRotur = (a, b) => isRotur(a) && isRotur(b) && !!a.id && a.id === b.id;
