// 第 7 層最小圖鑑 registry：只借 floor-041 showcase 的機制（資料表＋預覽快取＋量測），
// 自寫實作，署名 @michaelthwan。THREE 由 gallery.js 注入，本檔不 import three，
// 量測邏輯可在 Node 用 stub 測試。大廳／NPC 建造函式動態載入，路徑對齊上游
// docs/demos/floor-007/js/ 佈局；本地快照沒有這兩檔時，圖鑑會顯示載入失敗訊息。

// 資料層：slug 為穩定連結鍵，region/faction/links 供圖鑑與地圖雙入口互跳；
// poi 四欄（controller/residents/habitTell/nextMoveClue）只在地點條目填，NPC 先留 links。
export const catalogue = [
  { id: 'hall', slug: 'volupta-casino-hall', name: '賭場大廳', en: 'Casino hall', category: '場景', forms: ['一般', 'eco'],
    region: 'volupta', faction: 'volupta-hosts', links: ['casino-npc-1', 'casino-npc-2', 'casino-npc-3', 'casino-npc-4', 'casino-npc-5', 'casino-npc-6', 'casino-npc-7', 'casino-npc-8', 'casino-npc-9', 'volupta', 'arena', 'info-journey'],
    poi: { controller: '情報戰主持者，管預測籤與評級盤', residents: ['npc-1', 'npc-4', 'npc-8'],
           habitTell: '老手有固定習慣與前搖，情報夠可預測', nextMoveClue: '買情報看穿下一步，棋盤站位棄子牽制雙攻' } },
  ...Array.from({ length: 9 }, (_, i) => ({
    id: `npc-${i + 1}`, slug: `casino-npc-${i + 1}`, name: `NPC ${i + 1}`, en: `NPC ${i + 1}`, category: 'NPC', forms: ['一般'],
    region: 'volupta', faction: 'volupta-hosts', links: ['volupta-casino-hall'],
  })),
];

// entity 結構（先立骨架，資料後補）：
// entity type: place / npc / region / faction / event / story
// 每個 entity 統一 id/slug/name/region/faction/links，place 加 poi 四欄，
// region/faction/event/story 先登記 slug 與 links，雙向互跳靠 links 對稱維護。
export const entities = [
  { id: 'region-lectio', slug: 'lectio', type: 'region', name: 'Lectio', links: ['volupta', 'lectio-harbor', 'lectio-administration', 'tribula', 'verdian-plains', 'same-source-two-faces'] },
  { id: 'region-volupta', slug: 'volupta', type: 'region', name: 'Volupta', links: ['lectio', 'volupta-casino-hall', 'volupta-hosts', 'same-source-two-faces'] },
  { id: 'lectio-harbor', slug: 'lectio-harbor', type: 'place', name: '東南軍港山城', region: 'lectio', links: ['lectio'],
    poi: { controller: 'Lectio 軍港，山勢堡壘港口合一', residents: [], habitTell: '巡邏與潮汐班表固定', nextMoveClue: '看船期與巡邏間隔判海路窗口' } },
  { id: 'faction-lectio', slug: 'lectio-administration', type: 'faction', name: 'Lectio 軍政', region: 'lectio', links: ['lectio'] },
  { id: 'arena', slug: 'arena', type: 'place', name: '鬥技場', region: 'volupta', links: ['volupta-casino-hall', 'info-journey'],
    poi: { controller: '鬥技場主持，棋盤站位規則', residents: [], habitTell: '怪物與委託人棋子分工，前搖固定', nextMoveClue: '情報買看穿下一步，勝負靠布局' } },
  { id: 'tribula', slug: 'tribula', type: 'place', name: '特里布拉', region: 'verdian-plains', links: ['lectio', 'verdian-plains'] },
  { id: 'verdian-plains', slug: 'verdian-plains', type: 'region', name: '韋爾迪亞草原', links: ['tribula', 'lectio'] },
  { id: 'event-info-journey', slug: 'info-journey', type: 'event', name: '情報旅程', links: ['volupta-casino-hall', 'arena'] },
  { id: 'story-same-source', slug: 'same-source-two-faces', type: 'story', name: '同源兩面', links: ['lectio', 'volupta'] },
  { id: 'faction-volupta', slug: 'volupta-hosts', type: 'faction', name: 'Volupta 主持者', region: 'volupta', links: ['volupta'] },
];

// entity schema：穩定 slug、地區/勢力、雙向 links、location panel 與旅程收藏。
export const entitySchema = {
  types: ['place', 'npc', 'region', 'faction', 'event', 'story'],
  common: ['id', 'slug', 'name', 'epithet', 'region', 'faction', 'links', 'modules'],
  affiliation: 'many-to-many + primaryRegion separate',
  locationPanel: ['parentRegion', 'relatedNpcs', 'government', 'mechanics', 'technology', 'environment', 'featured'],
  zoomLod: ['region-crests', 'capitals', 'minor-locations', 'event-diamonds'],
  routing: '/{locale}/{type}/{slug}/ + map ?loc={slug}&zoom={level}',
  collections: 'curated ordered path (info journey)',
};

// 預設建造器：動態 import 上游模組。回傳 { group, update? }。
export async function defaultBuild(THREE, entry, form) {
  if (entry.id === 'hall') {
    const mod = await import('../js/world/casino-hall.js');
    const hall = mod.createCasinoHall(THREE, {
      casino: { openPanel() {}, buyInfo: () => ({ msg: '' }) },
      onStatus() {},
      eco: form === 1,
    });
    return { group: hall.group, update: typeof hall.update === 'function' ? (t) => hall.update(t) : null };
  }
  const index = Number(entry.id.slice(4)) - 1;
  const mod = await import('../js/characters/casino-npcs.js');
  const cast = mod.createCasinoNpcs(THREE);
  const npc = cast.npcs?.[index];
  if (!npc?.group) throw new Error(`找不到 ${entry.id}（npcs 陣列長度 ${cast.npcs?.length ?? 0}）`);
  // 只留目標 NPC：依賴 npc.group 是 cast.group 的直接子物件（未逐行驗證，失敗時整組顯示）。
  if (npc.group.parent === cast.group) {
    for (const other of [...cast.group.children]) if (other !== npc.group) cast.group.remove(other);
  }
  return {
    group: cast.group,
    label: npc.name ?? npc.mood ?? entry.name,
    update: typeof cast.update === 'function' ? (t) => cast.update(t) : null,
  };
}

// 量測：mesh 數、三角形、shadow caster、光源數、包圍盒尺寸。模型置中並貼地。
export function measureModel(THREE, group) {
  const model = new THREE.Group();
  model.add(group);
  let meshes = 0, triangles = 0, casters = 0, lights = 0;
  model.traverse((o) => {
    if (o.isLight) lights++;
    if (!o.isMesh) return;
    meshes++;
    if (o.castShadow) casters++;
    const g = o.geometry;
    const count = (g.index ?? g.attributes.position).count;
    triangles += (count / 3) * (o.isInstancedMesh ? o.count : 1);
  });
  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  model.position.set(-center.x, -box.min.y, -center.z);
  return { model, size, meshes, triangles: Math.round(triangles), casters, lights };
}

// 預覽快取：以 id/form 為鍵，同一素材只建一次。build 可注入（測試用）。
export function previewLibrary(THREE, build = defaultBuild) {
  const cache = new Map();
  return async (id, form = 0) => {
    const key = `${id}/${form}`;
    if (!cache.has(key)) {
      const entry = catalogue.find((e) => e.id === id) ?? catalogue[0];
      const built = await build(THREE, entry, form);
      cache.set(key, { entry, form, label: built.label ?? entry.name, update: built.update ?? null, ...measureModel(THREE, built.group) });
    }
    return cache.get(key);
  };
}
