import { desktopBridge } from '../compat.js';

// Ember's logo: a filled chat bubble with a flame cut out of it (the same shape, turned corner up). It is plain inline SVG in
// currentColor, so it takes the surrounding text colour and costs nothing to load. `tile` adds the dark square behind it.
// It is one path with a hole, so it needs fillRule="evenodd".
export const EMBER_MARK = 'M12 50A38 38 0 1 1 50 88L17 88A5 5 0 0 1 12 83ZM62.37 42.63A17.5 17.5 0 1 1 37.63 42.63L48.94 31.31A1.5 1.5 0 0 1 51.06 31.31Z';
// just the bubble as a line, for the loading mark with the light running round it (Boot.jsx)
export const EMBER_OUTLINE = 'M50 14A36 36 0 0 1 86 50A36 36 0 0 1 50 86H25Q14 86 14 75V50A36 36 0 0 1 50 14Z';

export const isDesktopApp = () => typeof window !== 'undefined' && !!desktopBridge()?.isDesktop;
