// 戴著護目鏡打鬥時看得出來的東西：煙霧裡的判罪鴉羽、十字劍牢的真身和四下拍點、拖曳範圍的邊界。不碰畫面。
const f = (n) => n / 60;
const { hypot, max, ceil } = Math;
// 十字劍牢四下斬擊落在第幾幀。
export const cage = { from: f(33), beats: [45, 52, 59, 66].map(f), to: f(70) };
export const reachOf = 40;
// foes 是場上的敵人，at 是人站的地方。
export function battleSights(foes, at) {
  const out = [];
  for (const q of foes) {
    if (['dead', 'bound', 'return', 'done'].includes(q.state)) continue;
    const away = hypot(q.x - at.x, q.z - at.z);
    if (away > reachOf) continue;
    const move = q.move?.plan,
      high = q.plan?.boss ? 3 : 2.3;
    if (q.kind === 'gallows') out.push({ id: 'crow-' + q.id, x: q.x, z: q.z, up: high, away, name: ['判罪鴉羽', 'Gallows Feather'] });
    if (move?.id === 'cage' && q.t >= cage.from && q.t < cage.to) {
      const next = cage.beats.findIndex((t) => t > q.t);
      out.push({ id: 'true-' + q.id, x: q.x, z: q.z, up: high, away, name: next < 0 ? ['真身', 'Real body'] : [`真身・第 ${next + 1} 拍 ${max(0, cage.beats[next] - q.t).toFixed(1)}`, `Real body · beat ${next + 1} in ${max(0, cage.beats[next] - q.t).toFixed(1)}`] });
    }
    // 會把人拖過去的招式：在你和牠之間標出拖得到多遠。
    if (move?.pull?.speed > 0 && ['kael', 'serentis'].includes(q.kind) && q.t < move.pull.to) {
      const { reach } = move.pull,
        k = reach / max(away, 0.1),
        inside = away < reach;
      out.push({ id: 'pull-' + q.id, x: q.x + (at.x - q.x) * k, z: q.z + (at.z - q.z) * k, up: 0.4, away: ceil(Math.abs(away - reach)), name: inside ? ['拖曳範圍內，往外退', 'Inside the pull. Back away'] : ['拖曳邊界', 'Edge of the pull'] });
    }
  }
  return out;
}
