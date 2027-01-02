// 樓層本地 game_id 只在該樓層解析；正式存檔用 item_id。
const own = (object, key) => object && Object.hasOwn(object, key) ? object[key] : undefined;

export async function loadItemCatalog({ fetcher = globalThis.fetch, signal } = {}) {
  const response = await fetcher(new URL('./catalog.json', import.meta.url), { signal });
  if (!response.ok) throw new Error('Item catalog could not be loaded');
  const data = await response.json();
  if (data?.version !== 1 || !data.items || !data.aliases || !data.floor_game_ids || !Array.isArray(data.retired)) {
    throw new Error('Unsupported item catalog');
  }
  return data;
}

export function resolveItem(catalog, itemId) {
  if (typeof itemId !== 'string') return null;
  const canonical = own(catalog?.aliases, itemId) ?? itemId;
  const item = own(catalog?.items, canonical);
  return item ? { ...item, item_id: canonical } : null;
}

export function resolveFloorItem(catalog, floor, gameId) {
  if (!Number.isInteger(floor) || floor < 1 || floor > 100 || typeof gameId !== 'string') return null;
  const scope = own(catalog?.floor_game_ids, String(floor).padStart(3, '0'));
  return resolveItem(catalog, own(scope, gameId));
}
