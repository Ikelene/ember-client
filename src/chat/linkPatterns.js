// a klipy.com/gifs/<name> page link: Nookara asks Klipy's API for the GIF (their site blocks scrapers)
// originChats' GIFs: gifs.originchats.com/api/gif/<id> is the GIF (no ending), /gif/<id> its page -> the GIF's address or null
export const ocGif = url => { const m = /^https:\/\/gifs\.originchats\.com\/(?:api\/)?gif\/([\w-]{1,80})\/?(?:[?#]\S*)?$/i.exec(String(url || '')); return m ? `https://gifs.originchats.com/api/gif/${m[1]}` : null; };
export const KLIPY_PAGE = /^https:\/\/(?:www\.)?klipy\.com\/(gifs|stickers|clips)\/([\w-]{1,160})\/?(?:\?\S*)?$/i;
// a name typed out: @name, or @name@home.server (never the dot or the ! after it)
export const LEGACY_MENTION = /(?:^|(?<=[\s(]))@([A-Za-z0-9_.-]{1,64}@(?:[a-z0-9-]+\.)+[a-z0-9-]*[a-z0-9](?::\d{1,5})?|[A-Za-z0-9_.-]{2,32})/;
