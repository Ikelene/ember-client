// a klipy.com/gifs/<name> page link: Nookara asks Klipy's API for the GIF (their site blocks scrapers)
// originChats' GIFs: gifs.originchats.com/api/gif/<id> is the GIF (no ending), /gif/<id> its page -> the GIF's address or null
export const ocGif = url => { const m = /^https:\/\/gifs\.originchats\.com\/(?:api\/)?gif\/([\w-]{1,80})\/?(?:[?#]\S*)?$/i.exec(String(url || '')); return m ? `https://gifs.originchats.com/api/gif/${m[1]}` : null; };
// a tenor.com/view/<name>-<id> or gifbox.me/view/<id>-<name> page link: shows as the GIF (a looping video) it is
export const TENOR_PAGE = /^https:\/\/(?:www\.)?tenor\.com\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?view\/[\w%.-]{0,200}?-?(\d{4,22})\/?(?:[?#]\S*)?$/i;
export const GIFBOX_PAGE = /^https:\/\/(?:www\.)?gifbox\.me\/view\/([A-Za-z0-9_-]{21})(?:-[a-z0-9-]{1,80})?\/?(?:[?#]\S*)?$/;
export const gifPage = url => TENOR_PAGE.test(String(url || '')) || GIFBOX_PAGE.test(String(url || ''));
export const KLIPY_PAGE = /^https:\/\/(?:www\.)?klipy\.com\/(gifs|stickers|clips)\/([\w-]{1,160})\/?(?:\?\S*)?$/i;
// a name typed out: @name, or @name@home.server (never the dot or the ! after it)
export const LEGACY_MENTION = /(?:^|(?<=[\s(]))@([A-Za-z0-9_.-]{1,64}@(?:[a-z0-9-]+\.)+[a-z0-9-]*[a-z0-9](?::\d{1,5})?|[A-Za-z0-9_.-]{2,32})/;
