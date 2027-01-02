// 五梭城的契約檢查。node docs/demos/floor-043/city2-check.mjs
const { validateTownPlan } = await import('./city2-contract.js');
const report = validateTownPlan({ strict: false });
console.log(JSON.stringify(report.groups, null, 1));
if (report.fails.length) {
  console.error(report.fails.join('\n'));
  process.exit(1);
}
// 改建前的存檔可能停在現在是樓房或夾縫的地方。內城每 9 公尺放一個點，都要落在從廣場走得到的地方。
const { WALL } = await import('./city2-plan.js');
const { BODY, createGround, townSolids } = await import('./walk.js');
const ground = createGround({ footing: () => 0, solids: townSolids() }),
  H = 0.25,
  L = WALL + 76,
  W = (2 * L) / H + 1,
  cell = (v) => Math.round((v + L) / H),
  seen = new Uint8Array(W * W),
  first = ground.settle({ x: 20, y: 0, z: 20 }),
  queue = [cell(first.x), cell(first.z)];
seen[queue[0] * W + queue[1]] = 1;
for (let n = 0; n < queue.length; n += 2)
  for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const i = queue[n] + a,
      k = queue[n + 1] + b;
    if (i < 0 || k < 0 || i >= W || k >= W || seen[i * W + k] || !ground.free(i * H - L, k * H - L, BODY)) continue;
    seen[i * W + k] = 1;
    queue.push(i, k);
  }
let spots = 0;
for (let x = -WALL; x <= WALL; x += 9)
  for (let z = -WALL; z <= WALL; z += 9) {
    if (Math.hypot(x, z) > WALL + 36) continue;
    const p = ground.settle({ x, y: 0, z });
    let out = false;
    if (p) for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) out ||= !!seen[(cell(p.x) + a) * W + cell(p.z) + b];
    if (!out) {
      console.error(`舊存檔會困在 ${x}, ${z}`);
      process.exit(1);
    }
    spots++;
  }
console.log(`PASS old saves: ${spots} spots reachable`);
console.log(`PASS city: ${report.passed}/${report.total}`);
