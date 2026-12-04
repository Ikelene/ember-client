// instances.js asks for a rotur sign-in, RoturSignIn.jsx shows it (apart, so neither needs the other)
let show = null;
export const setRoturAsk = fn => { show = fn; return () => { if (show === fn) show = null; }; };
// -> true once signed in there, false when it was closed
export const askRotur = (origin, info, want) => new Promise(done => {
  if (!show) { done(false); return; }
  const host = info?.homeserver?.domain || new URL(origin).host;
  show({ origin, host, name: info?.homeserver?.name || host, icon: info?.homeserver?.icon_url || null, want, done });
});
