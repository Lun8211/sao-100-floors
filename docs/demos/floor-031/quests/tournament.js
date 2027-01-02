/**
 * The last eight of the trial of swords, and whom the player meets (quests/quest-main-twin-crest.md act 1). ai_assisted: true
 * One place among the eight is still free: the player's. Their first opponent has sprained his wrist, so they begin in the semi-final. Lost bouts can be
 * fought again. Only the way the final is won decides who comes at night (quests/night-visit.js). No DOM and no three.js; the people are our own.
 */
export const ENTRANTS = {
  xu: { zh: '許安', work: '郵差' }, shi: { zh: '石磊', work: '黑鐵鑄兵坊學徒' }, gao: { zh: '高遠', work: '採礦工人' },
  zhou: { zh: '周翊', work: '本地劍士' }, ye: { zh: '葉蓁', work: '採藥人' }, tang: { zh: '唐小川', work: '商隊護衛' }, meng: { zh: '孟河', work: '獵人' },
};
export const ROUNDS = { semi: { zh: '四強賽', foe: 'shi' }, final: { zh: '決賽', foe: 'zhou' } };
export const ABSENT = '棄權';

/** Every bout as { a, b, won, note }: ids of ENTRANTS or 'me'; `won` is null while it has not been fought, a and b while nobody knows. */
export function bracket(round, champion = false) {
  const past = round === 'final' || champion;
  return {
    quarter: [{ a: 'me', b: 'xu', won: 'me', note: ABSENT }, { a: 'shi', b: 'gao', won: 'shi' }, { a: 'zhou', b: 'ye', won: 'zhou' }, { a: 'tang', b: 'meng', won: 'tang' }],
    semi: [{ a: 'me', b: 'shi', won: past ? 'me' : null }, { a: 'zhou', b: 'tang', won: past ? 'zhou' : null }],
    final: [{ a: past ? 'me' : null, b: past ? 'zhou' : null, won: champion ? 'me' : null }],
  };
}
export const nameOf = (id, me) => (id === 'me' ? me?.trim() || '你' : id ? ENTRANTS[id].zh : '？');

/** What Lin Mo says beside the list. */
export const LIST_LINES = {
  semi: '林默：「八強還有一個空位，剛好給你。你的對手許安昨天扭到手，棄權了，所以你直接打四強。」',
  final: '林默：「決賽的對手是周翊，去年的冠軍。他有三種招式，小心橫掃。」',
};
export const TIPS = {
  semi: '石磊力氣大，但是動作慢。等地上的橘色填滿，再彈反。',
  final: '看到紅色斜線就往後退，那一招擋不住。你怎麼贏，會決定晚上誰來找你。',
};
