// 區域配樂：audio/*.ogg 循環播放（不支援 Ogg 的 iPhone 改播同名 .mp3），換區交叉淡化；第一次使用者操作後才開始；可靜音（記在存檔）。
export const TRACKS = {
  town: 'niedelat-town', forest: 'forest', lake: 'lantern-lake-night', cave: 'stone-cave',
  boss1: 'trihead-phase-1', boss2: 'trihead-phase-2',
};
export function zoneTrack(nodeId) {
  if (nodeId === 'nidrat') return 'town';
  if (['shroud', 'bounty', 'maze'].includes(nodeId)) return 'forest';
  if (['lake', 'passage'].includes(nodeId)) return 'lake';
  return 'cave';
}

// 先問瀏覽器能不能播 Ogg；說可以卻載入失敗時，el() 再換一次 .mp3
export function musicType(probe) { return probe?.canPlayType?.('audio/ogg; codecs="vorbis"') ? 'ogg' : 'mp3'; }

const KEY = 'f085.mute';
const VOL = 0.5, FADE = 1.6;

export class Music {
  constructor(btn, store = null) {
    this.store = store; this.btn = btn; this.els = {}; this.want = null; this.started = false;
    try { this.muted = store?.getItem(KEY) === '1'; } catch { this.muted = false; }
    this.paint();
    btn?.addEventListener('click', () => this.setMute(!this.muted));
  }
  // 由 phone.js 的 startSound 呼叫：每次點擊或按鍵、切到背景、回到遊戲
  unlock() { if (!this.started || this.blocked) { this.started = true; this.apply(); } } // 播放受阻：下次互動再試
  pause() { this.away = true; this.apply(); }
  resume() { this.away = false; this.apply(); }
  paint() { if (this.btn) { this.btn.setAttribute('aria-pressed', String(this.muted)); this.btn.textContent = this.muted ? '音樂 關' : '音樂 開'; } }
  setMute(m) { this.muted = m; try { this.store?.setItem(KEY, m ? '1' : '0'); } catch {} this.paint(); this.apply(); }
  el(k) {
    if (!this.els[k]) {
      const a = new Audio(); this.type ||= musicType(a);
      const file = (type) => `./audio/${TRACKS[k]}.${type}`;
      a.src = file(this.type); a.loop = true; a.preload = 'none'; a.volume = 0; this.els[k] = a;
      // 已開始的曲子換檔後要重新播放；還沒點擊過的由下次互動啟動
      if (this.type === 'ogg') a.addEventListener('error', () => { this.type = 'mp3'; a.src = file('mp3'); this.apply(); }, { once: true });
    }
    return this.els[k];
  }
  duck(sec) { this.duckT = sec; }
  play(k) { if (k !== this.want) { this.want = k; this.apply(); } }
  apply() {
    if (!this.started || this.muted || this.away) { for (const a of Object.values(this.els)) a.pause(); return; }
    this.blocked = false; // 切曲或使用者互動時才重試播放
    if (this.want) { const a = this.el(this.want); if (a.paused) this.tryPlay(a); }
  }
  tryPlay(a) { if (this.blocked) return; this.blocked = true; a.play().then(() => { this.blocked = false; }, () => {}); }
  // 每幀：目標曲目音量淡入，其餘淡出
  update(dt) {
    if (this.duckT > 0) this.duckT -= dt;
    if (!this.started || this.muted || this.away) return;
    for (const [k, a] of Object.entries(this.els)) {
      const target = k === this.want ? VOL * ((this.duckT || 0) > 0 ? 0.708 : 1) : 0; // 希爾文首次俯衝：配樂降 3 dB
      const v = a.volume + Math.sign(target - a.volume) * Math.min(Math.abs(target - a.volume), (VOL / FADE) * dt);
      a.volume = Math.max(0, Math.min(1, v));
      if (target === 0 && a.volume === 0 && !a.paused) a.pause();
      if (target > 0 && a.paused) this.tryPlay(a);
    }
  }
}
