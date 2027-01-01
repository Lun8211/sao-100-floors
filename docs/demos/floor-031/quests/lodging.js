/**
 * Where the winner of the trial sleeps (floors/floor-031/quests/quest-main-twin-crest.md, act 1, 4): four places, one night. ai_assisted: true
 * Data and small rules, no DOM and no three.js; test: floors/floor-031/tools/lodging.test.mjs. What happens there at night: night-visit.js.
 * `opinion`: what the place adds when a side weighs the player up (factions.js). `raid`: chance of a disturbed night.
 * `visitor`: how somebody comes to the player: 'inn' (door or window, rooms/guest-room.js), 'door' (they knock) or 'walk' (nobody can knock there).
 * The words are drafts: the floor keeper has the last word.
 */
import { inCol } from './factions.js';

/** The camp outside the south gate, see assets/landscape/night-camp.js; metres in the world. */
export const NIGHT_CAMP = { x: 13, z: 119, yaw: -0.35 };
export const inCamp = (x, z) => ({ x: NIGHT_CAMP.x + x * Math.cos(NIGHT_CAMP.yaw) + z * Math.sin(NIGHT_CAMP.yaw), z: NIGHT_CAMP.z - x * Math.sin(NIGHT_CAMP.yaw) + z * Math.cos(NIGHT_CAMP.yaw) });
export const CAMP_REST = { ...inCamp(1.15, -1.35), y: 0 };   // the bedroll before the tent
export const CAMP_REACH = 14;                                 // metres: whoever goes further has left it

export const LODGINGS = {
  inn: { room: 'guest-room', name: '灰石旅宿', where: '廣場旁邊', price: 600, opinion: 0, raid: 0, visitor: 'inn', about: '廣場旁邊，乾淨又安全，還可以打聽消息',
    night: '你在房裡休息到天黑。', morning: '你睡了一覺，下樓時白小滿已經在櫃檯忙了。' },
  fortress: { room: 'castle-view-room', name: '要塞景觀上房', where: '北門裡面', price: 1100, opinion: 1, raid: 0, visitor: 'door', about: '北門裡面，看得到要塞，來找你的人會更看重你',
    night: '你在房裡休息到天黑。窗外的要塞還亮著燈。', morning: '你睡得很好，醒來時天已經亮了。' },
  slum: { room: 'slum-bunk', name: '貧民窟通鋪', where: '西門外', price: 100, opinion: 0, raid: 0, visitor: 'walk', about: '西門外，就在黑市入口旁邊，人比較多',
    night: '你躺在草墊上，休息到天黑。地板下面好像有人在走路。', morning: '你睡了一覺，醒來時天已經亮了。' },
  camp: { room: null, name: '城外營地', where: '南門外', price: 0, opinion: -1, raid: 0.35, visitor: 'walk', about: '南門外，不用錢，但是晚上可能有野獸，來找你的人也會看低你一點',
    night: '你在營火旁邊休息到天黑。', morning: '你睡了一覺，醒來時衣服上都是煙味。', raided: '半夜草叢裡亮起幾雙眼睛。你握著劍守到天亮，牠們沒有靠近，但是你也沒有睡好。' },
};
export const lodgingOfRoom = (room) => Object.keys(LODGINGS).find((id) => LODGINGS[id].room && LODGINGS[id].room === room) ?? null;
export const priceTag = (id) => (LODGINGS[id].price ? `一晚 ${inCol(LODGINGS[id].price)}` : '不用錢');
export const goThere = (id) => (id === 'inn' ? '到廣場旁邊的灰石旅宿，向白小滿要一間房。' : `到${LODGINGS[id].where}的${LODGINGS[id].name}過夜。`);

/** Where everybody stands when somebody comes: the player, and the way of the visitor to the place where they talk. In the space of the room; for the camp in the world. The inn: PLACES in rooms/guest-room.js. */
export const MEETING = {
  slum: { player: { x: 0.1, z: 0.4 }, way: [{ x: 0, z: 2.75 }, { x: 0, z: 1.85 }] },
  fortress: { player: { x: 0.1, z: 0.1 }, way: [{ x: 0, z: 2.85 }, { x: 0, z: 1.9 }] },
  camp: { player: inCamp(2.3, 0.1), way: [inCamp(5.5, -7), inCamp(4.2, -1.6), inCamp(3.9, -0.9)] },
};

/** Lin Mo, after the trophy. */
const LIN = '林默：';
export const LIN_MO_SAYS = {
  first: `${LIN}「今天辛苦了。今晚要住哪裡？鎮上有四個地方可以睡，跟我說一聲就好。」`,
  ask: `${LIN}「今晚要住哪裡？選好了我告訴你怎麼走。」`,
  go: { inn: `${LIN}「好的，去灰石旅宿找白小滿就好，我在你的地圖上標出來了。」`, fortress: `${LIN}「好的，那間在北門裡面，窗戶看得到要塞。我在你的地圖上標出來了。」`,
    slum: `${LIN}「好的，從西門出去就到。那邊人比較多，東西要收好。我在你的地圖上標出來了。」`, camp: `${LIN}「好的，出了南門左手邊就是。晚上可能有野獸，自己小心。我在你的地圖上標出來了。」` },
  later: `${LIN}「好的，你慢慢想。想好了再跟我說。」`,
};
