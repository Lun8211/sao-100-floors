// Keeps the texture memory of loaded glb files inside a budget. No three.js import: it works on whatever loader and model the
// floor passes in. A 1024 px picture with its mipmaps costs about 5.3 MB on the graphics card, a 512 px one 1.3 MB.

/** Shrinks every picture of a loaded model to at most `max` pixels before it is uploaded. */
export async function shrink(root, max = 512) {
  const sources = new Map();
  // Relief (normal and bump) maps only shade small surface detail, so they get half the colour map's size.
  const relief = new Set(['normalMap', 'bumpMap']);
  root.traverse(o => {
    for (const m of [o.material].flat()) {
      if (!m) continue;
      for (const [key, t] of Object.entries(m)) {
        const size = t?.isTexture && t.image && Math.max(t.image.width, t.image.height);
        const cap = relief.has(key) ? max / 2 : max;
        if (size && typeof createImageBitmap === 'function') sources.set(t.source, {size, cap: Math.max(cap, sources.get(t.source)?.cap ?? 0)});
      }
    }
  });
  await Promise.all([...sources].filter(([, {size, cap}]) => size > cap).map(async ([source, {size, cap}]) => {
    const image = source.data, scale = cap / size;
    const small = await createImageBitmap(image, {
      resizeWidth: Math.round(image.width * scale), resizeHeight: Math.round(image.height * scale),
      resizeQuality: 'high', colorSpaceConversion: 'none'
    });
    source.data = small;
    source.needsUpdate = true;
    image.close?.();
  }));
}

const limited = new WeakSet();
/**
 * From now on `loader` shrinks what it loads. `capOf(url)` gives the size for a file, or 0 to leave it alone.
 * Calling it again with the same loader changes nothing.
 */
export function limitTextures(loader, capOf) {
  if (limited.has(loader)) return loader;
  limited.add(loader);
  const load = loader.loadAsync.bind(loader);
  loader.loadAsync = async (url, ...rest) => {
    const gltf = await load(url, ...rest), cap = capOf(String(url));
    if (cap) await shrink(gltf.scene, cap);
    return gltf;
  };
  return loader;
}

/**
 * Files made from one picture sheet each bring their own copy of it. This gives them all the first one.
 * `keyOf(material, slot)` returns the same key for textures that are the same picture, or a falsy value to leave one alone.
 */
export function shareTextures(roots, keyOf) {
  const first = new Map();
  let spared = 0;
  for (const root of roots) root.traverse(o => {
    for (const m of [o.material].flat()) for (const [slot, t] of Object.entries(m ?? {})) {
      const key = t?.isTexture && keyOf(m, slot);
      if (!key) continue;
      const kept = first.get(key);
      if (!kept) first.set(key, t);
      else if (kept !== t) { m[slot] = kept; spared++; }
    }
  });
  return spared;
}

/**
 * The same for textures that have to stay apart, because one of them scrolls or repeats on its own: they keep their settings and take
 * their pixels from the first one, so the graphics card holds the picture once. Call it before anything is drawn.
 */
export function shareSources(materials, keyOf) {
  const first = new Map();
  let spared = 0;
  for (const m of materials) for (const [slot, t] of Object.entries(m)) {
    const key = t?.isTexture && keyOf(m, slot);
    if (!key) continue;
    const kept = first.get(key);
    if (!kept) first.set(key, t.source);
    else if (kept !== t.source) { t.source = kept; spared++; }
  }
  return spared;
}
