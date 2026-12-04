import { desktopBridge } from '../compat.js';

// Ember's logo, the same as the protocol's: four flames meeting at one point, the bottom one lit. The lit one is always crimson, the other
// three take the surrounding text colour. `tile` adds the dark square behind it.
export const EMBER_LIT = 'M62.45 64.75A17.6 17.6 0 1 1 37.55 64.75L49.29 53.02A1 1 0 0 1 50.71 53.02Z';
export const EMBER_REST = 'M37.55 35.25A17.6 17.6 0 1 1 62.45 35.25L50.71 46.98A1 1 0 0 1 49.29 46.98ZM35.25 62.45A17.6 17.6 0 1 1 35.25 37.55L46.98 49.29A1 1 0 0 1 46.98 50.71ZM64.75 37.55A17.6 17.6 0 1 1 64.75 62.45L53.02 50.71A1 1 0 0 1 53.02 49.29Z';
// just the bubble as a line, for the loading mark with the light running round it (Boot.jsx)
export const EMBER_OUTLINE = 'M50 14A36 36 0 0 1 86 50A36 36 0 0 1 50 86H25Q14 86 14 75V50A36 36 0 0 1 50 14Z';

export const isDesktopApp = () => typeof window !== 'undefined' && !!desktopBridge()?.isDesktop;
