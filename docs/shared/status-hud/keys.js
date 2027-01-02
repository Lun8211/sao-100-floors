// Words that name a key only where there are keys. On a touch screen a button says what it does, and a hint names the button.
export const onTouch = () => Boolean(globalThis.matchMedia?.('(pointer:coarse)').matches);
/** 'F · 打開木箱', or only '打開木箱' under a finger. */
export const promptWords = (key, label, touch = onTouch()) => touch ? label : key+' · '+label;
/** One text for the keyboard, one for touch. */
export const byDevice = (keys, touch, now = onTouch()) => now ? touch : keys;
