// 配樂：有哪些曲子、什麼時候放哪一首。只有資料和規則，不碰聲音，Node 可以直接測。
// 曲子都是全塔素材庫裡現成的，檔案留在原本那一層，這裡只借用。作者和授權見每一首的 by、license，遊戲裡寫在操作說明最後。
// loop：end 是這一圈在第幾秒結束，tail 是接頭有多長，sum 表示尾音直接疊上開頭，沒有時用交叉淡接。
// 不寫 loop 的是 ogg 檔頭自己帶著循環點。
const buckley = (file, title) => ({ floor: '061', file: `audio/bgm_${file}.ogg`, title, by: 'Scott Buckley', license: 'CC BY 4.0', link: 'https://www.scottbuckley.com.au/library/' + title.toLowerCase().replaceAll(' ', '-') + '/' });
const shore = (file, title, seconds, tail) => ({ floor: '015', file: `audio/floor-015-${file}.mp3`, title, by: 'SAO 100 Floors · 第 15 層', license: 'CC BY-SA 4.0', loop: { end: seconds - tail, tail } });
const sluice = (n, title, from, to) => ({ floor: '024', file: `music/boss-phase-${n}.mp3`, title, by: 'SAO 100 Floors · 第 24 層', license: 'CC BY-SA 4.0', cue: [from, to] });
export const songs = {
  // 五梭城，依時段換。
  day: { ...buckley('day', 'Echoes Of Home'), role: 'calm', spare: 'harbor' },
  dusk: { ...buckley('dusk', 'Amberlight'), role: 'calm', spare: 'harbor' },
  night: { ...buckley('night', 'Cicadas'), role: 'calm', spare: 'harbor' },
  // 五片花海各一首，鏡堤一首。
  F01: { ...buckley('beach', 'Cirrus'), role: 'calm', spare: 'march' },
  F06: { ...buckley('conifer', 'Glow'), role: 'calm', spare: 'march' },
  F07: { ...buckley('lake', 'Hymn to the Dawn'), role: 'calm', spare: 'march' },
  F08: { ...buckley('peak', 'Path Through The Mountains'), role: 'calm', spare: 'march' },
  F09: { ...buckley('lakeside', 'Reawakening'), role: 'calm', spare: 'march' },
  W02: { ...buckley('pier', 'The Great Sea'), role: 'calm', spare: 'march' },
  // 下載不到，或瀏覽器解不開 ogg 時的替補。
  harbor: { ...shore('harbor', '港町', 74.04, 3.2), role: 'calm' },
  march: { ...shore('march', '低潮鹽灘', 65.04, 0.67), role: 'calm' },
  // 打怪和打精英。
  battle: { ...shore('duel', '急漲', 54.024, 0.84), role: 'fight' },
  elite: { ...shore('breach', '湧潮', 62.04, 1.2), role: 'fight' },
  // 首領。
  tide: { ...shore('leviathan', '克萊斯低潮', 59.352, 0.83), role: 'boss' },
  brink: { ...shore('last', '孤柱決戰', 66.024, 0.47), role: 'boss' },
  bell: { ...sluice(1, '撞鐘背甲・水閘之錘', 7, 77), role: 'boss', spare: 'tide' },
  flood: { ...sluice(2, '撞鐘背甲・決堤', 5.6, 72.8), role: 'boss', spare: 'brink' },
  warden: { floor: '001', file: 'audio/floor-001-boss-illfang.ogg', title: '守層 Boss 死鬥', by: 'waterdolphinkiller', license: 'CC BY-SA 4.0', loop: { end: 62.58, tail: 1.5 }, role: 'boss', spare: 'tide' },
  giant: { floor: '061', file: 'audio/king_bgm_a.mp3', title: 'Colossal Boss Battle Theme', by: 'Matthew Pablo', license: 'CC BY 3.0', link: 'https://opengameart.org/content/colossal-boss-battle-theme', loop: { end: 121.2, tail: 1.6, sum: true }, role: 'boss', spare: 'tide' },
  storm: { floor: '061', file: 'audio/king_bgm_b.mp3', title: 'Boss Battle Music', by: 'Juhani Junkala (SubspaceAudio)', license: 'CC0 1.0', link: 'https://opengameart.org/node/55649', loop: { end: 123.429, tail: 3.6, sum: true }, role: 'boss', spare: 'brink' },
};
// 首領的前後兩段。血量過半換第二首，只有一首的從頭放到尾。
export const lords = {
  gengjun: ['giant'],
  serentis: ['tide', 'brink'],
  canggu: ['warden'],
  kael: ['storm'],
  targon: ['bell', 'flood'],
  gorgon: ['bell', 'flood'],
  seraphina: ['storm'],
  azrael: ['giant', 'storm'],
};
const turn = { azrael: 0.55 };
// 探索、打怪和首領各放多大聲，淡入淡出幾秒。
export const roles = { calm: { gain: 0.6, rise: 2.8, fall: 2.2 }, fight: { gain: 0.72, rise: 0.5, fall: 1.1 }, boss: { gain: 0.85, rise: 0.25, fall: 0.9 } };
// 打完以後戰鬥曲還留幾秒，怪物一隻接一隻時不會斷斷續續。
export const LINGER = 4.5;

// 現在該放什麼。s：zone、hour、indoors 在塔裡、room 在房間裡、quiet、boss { kind, share, move, t }、fight（'' / 'small' / 'big'）、egg 蛋殼、near 早市的笛手就在旁邊、dead。
export function choose(s) {
  if (s.dead || s.egg) return null;
  const pair = s.boss && lords[s.boss.kind];
  if (pair) return { id: (s.boss.share <= (turn[s.boss.kind] ?? 0.5) && pair[1]) || pair[0], tone: tension(s.boss) };
  if (s.quiet) return null;
  if (s.fight) return { id: s.fight === 'big' ? 'elite' : 'battle', tone: 'full' };
  // 塔裡只留腳步聲。軸木林和山地有自己的風聲、汽笛和礦車聲。
  if (s.indoors) return null;
  if (s.zone === 'city') return { id: ['day', 'dusk', 'night'][s.hour] ?? 'day', tone: s.room ? 'far' : s.near ? 'soft' : 'full' };
  return songs[s.zone] ? { id: s.zone, tone: 'full' } : null;
}
// 大招蓄力時音樂悶下去，落下前的一瞬間完全沒有聲音，落下時整個回來。
export const HUSH = 0.3;
export function tension({ move, t }) {
  if (!move?.last || !move.open) return 'full';
  if (t < move.open[0] - HUSH) return 'low';
  return t < move.open[0] ? 'mute' : 'full';
}
// 署名，照曲目列出來。
export const credits = () => Object.values(songs).map((o) => `${o.title} — ${o.by}（${o.license}）`);
