// 找王的規則：幾處巢穴各有三個特徵（有或沒有），巡邏隊長身上各帶一條情報，兩三條就能推到只剩一處。
// 只有規則，不含畫面與文字，第 16、33 層共用同一份。王藏在哪一處，每個存檔第一次進來時才決定。
// ai_assisted: true，human_reviewed: false。
const shuffle = (list, rng) => { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

/**
 * @param {object} o
 * @param {Array<{id:string, feats:number[]}>} o.dens 巢穴；feats 為 0／1，任兩處不可完全相同
 * @param {string[]} o.patrols 巡邏隊的編號，至少要和特徵一樣多
 * @param {() => object|undefined} o.get 讀存檔裡的那一段
 * @param {(state:object) => void} o.set 寫回存檔
 * @param {() => number} [o.rng]
 */
export function createHunt({ dens, patrols, get, set, rng = Math.random }) {
  const N = dens[0].feats.length, by = id => dens.find(d => d.id === id), sound = h => h && by(h.den) && Array.isArray(h.order) && h.order.length === N;
  if (new Set(dens.map(d => d.feats.join())).size !== dens.length || dens.some(d => d.feats.length !== N)) throw new Error('巢穴的特徵不可重複，數量也要一致'); if (patrols.length < N) throw new Error('巡邏隊比特徵少，情報湊不齊');
  const add = (k, id) => { const h = get(); if (h[k].includes(id)) return false; h[k].push(id); set(h); return true; };
  const api = {
    dens, patrols, need: N,
    get state() { const h = get(); return sound(h) ? h : null; },
    /** 第一次進來：決定王藏在哪、情報依什麼順序出現。已經開始過就沿用 */
    start(den) { if (sound(get())) return get(); const h = { den: by(den) ? den : dens[Math.floor(rng() * dens.length)].id, order: shuffle(dens[0].feats.map((_, i) => i), rng), caps: [], notes: [], seen: [], cuts: [], boxes: [], kills: 0, map: '', found: false, lost: 0 }; set(h); return h; },
    /** 已經拿到的情報：f 是第幾個特徵，yes 是王的巢穴有沒有這個特徵 */
    get clues() { const h = api.state; if (!h) return []; const f = by(h.den).feats; return h.caps.slice(0, N).map((from, i) => ({ from, f: h.order[i], yes: !!f[h.order[i]] })); },
    /** 和手上的情報都對得上的巢穴；只剩一處就算找到線索 */
    get left() { return dens.filter(d => api.fits(d.id)).map(d => d.id); }, get ready() { return api.clues.length > 0 && api.left.length === 1; },
    /** 打倒一名隊長：給一條新情報；三條都有了就回傳 null。同一隊只算一次 */
    captain(id) { if (!api.state || !patrols.includes(id) || !add('caps', id)) return null; const l = api.clues, n = api.state.caps.length; return n <= N ? l[n - 1] : null; },
    /** 其他人身上掉的路線紀錄：先給還沒找到的巡邏隊，再給還沒找到的巢穴，兩種輪著來。全都知道了就回傳 null */
    note(kind) { const h = api.state; if (!h) return null; const p = patrols.filter(id => !h.notes.includes(id) && !h.caps.includes(id)), d = dens.map(q => q.id).filter(id => !api.known(id)), first = kind === 'den' || (!kind && h.notes.length % 2 === 1 && !api.ready) ? [d, p] : [p, d], id = (first[0].length ? first[0] : first[1])[0]; if (!id) return null; add('notes', id); return id; },
    /** 走到巢穴邊，記下它的特徵；第一次才回傳 true */
    see(id) { return !!api.state && !!by(id) && add('seen', id); },
    known(id) { const h = api.state; return !!h && (h.seen.includes(id) || h.notes.includes(id)); },
    /** 這處巢穴和手上的情報有沒有牴觸 */
    fits(id) { const f = by(id).feats; return api.clues.every(c => !!f[c.f] === c.yes); },
    get answer() { return api.ready ? api.left[0] : null; },
    /** 走進巢穴深處：early 情報不夠、wrong 找錯、right 找到了 */
    enter(id) { const h = api.state; if (!h) return 'early'; if (h.found) return id === h.den ? 'right' : 'wrong'; if (!api.ready) return 'early'; if (id !== h.den) { h.lost++; set(h); return 'wrong'; } h.found = true; set(h); return 'right'; },
    mark(k, id) { return api.state ? add(k, id) : false; }, has(k, id) { return !!api.state?.[k].includes(id); },
  };
  return api;
}
