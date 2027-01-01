// ai_assisted: true · human_reviewed: false
// Group variants by implementation. Each anchor must survive a fresh checkout.
// Never import or execute a floor's game code when building the catalog.
import { readFileSync } from 'node:fs'

export function procedural() {
  const models = []
  const files = new Map()
  function evidence(floor, file, anchor) {
    const path = 'demos/floor-' + floor + '/' + file
    if (!files.has(path)) files.set(path, readFileSync(new URL('../' + path, import.meta.url), 'utf8').split('\n'))
    const lines = files.get(path)
    const line = lines.findIndex(s => s.includes(anchor)) + 1
    if (!line || lines.some((s, i) => i + 1 !== line && s.includes(anchor)))
      throw Error('請核對程式位置 ' + path + ' ' + anchor)
    return { path, line, anchor }
  }
  function group(floor, file, logic, action, rows) {
    for (const [key, name, anchor, note, stage = '程式行為'] of rows) {
      const sources = [evidence(floor, file, anchor), evidence(floor, logic || file, action)]
      models.push({
        id: 'proc_' + floor + '_' + key, name, ranges: [floor], stage, note, sources,
        license: '跨層使用待核對',
      })
    }
  }

  group('007', 'friendly-animals.js', null, 'function update(t, playerPos)', [
    ['cat', '愛琴海小貓', 'const cats =', '靠近轉頭搖尾，可撫摸'],
    ['hermit', '沙灘寄居蟹', 'const crabs =', '靠近縮殼，可觀察'],
    ['dolphin', '海豚', 'const dolphins =', '躍水演出', '程式動作'],
  ])
  group('007', 'scenery.js', null, 'update(t, raining)', [
    ['gull', '海鷗', 'function buildGulls(', '雨天降低飛行高度並加速'],
  ])
  group('007', 'scenery.js', null, 'update(t, state, anomaly)', [
    ['crab', '沙灘巨蟹', 'const crab = new THREE.Group()', '雙螯擺動，雨天調整高度', '程式動作'],
    ['hound', '熱浪鬣犬', 'const hound = new THREE.Group()', '呼吸與淋雨甩水', '程式動作'],
  ])
  group('007', 'boss-aghyellr.js', null, 'function update(dt, t, info', [
    ['dragon', '火龍阿吉埃拉', 'function createAghyellrBoss(', 'Boss 原型，破勢與飛行落點'],
  ])
  group('015', 'world-assets.js', 'world-engine.js', '_updateMonstersAndWorld(dt) {', [
    ['hermit', '鹽殼寄居蟹', "if (typeId === 'brine_hermit')", 'brine_hermit，中央石龕誘遷'],
    ['monitor', '礁霧蜥', "if (typeId === 'reef_monitor')", 'reef_monitor，樓層生成及戰鬥更新'],
    ['osprey', '斷崖索翼鶚', "if (typeId === 'cable_osprey')", 'cable_osprey，樓層生成及戰鬥更新'],
    ['lobster', '潮穴巨螯蝦', "if (typeId === 'hollow_lobster')", 'hollow_lobster，樓層生成及戰鬥更新'],
    ['guard', '海閘重裝蟹衛', 'function buildMonsterRig(', 'sluice_guard，海閘菁英守衛'],
  ])
  group('015', 'world-ecology.js', null, 'const a = elapsed * birdSpd[i]', [
    ['bird', '海岸飛鳥', 'function buildSeabirdGeo()', '群飛與翅膀著色器', '程式動作'],
  ])
  group('015', 'game.js', null, '_updateBoss(dt) {', [
    ['crassus', '斷潮重螯・克萊斯', 'function buildCrassusBossRig(', 'Boss，螯足、鹽甲與鎖鏈'],
  ])
  group('016', 'game.js', null, 'const mobs = FLOOR16.monsters.map', [
    ['figure', '共用替身（016）', 'function figure(', '鹽殼跳蜥、濕木根蛙、鹽塵獵犬、濕木甲蟲、沼澤鱷群、鱷魚王琦利克、土蛟・雷萊納共用造型', '共用替身'],
  ])
  group('027', 'js/content/boss-pantong.js', null, '_syncVisuals(dt) {', [
    ['pantong', '龍眠守望者・磐瞳', 'boss.name = "pantong"', '石鱗巨獸的程式造型，含豎瞳、頸鈴與招式提示。樓層另以 GLB 覆蓋外觀', '程式動作'],
  ])
  group('028', 'wolf-body.js', 'wolves.js', 'function update(ctx)', [
    ['pack', '血狼', 'function createWolfBody(', '含血狼首領變體，狼群循跡、受擊與重生'],
  ])
  group('030', 'world-assets.js', 'world-engine.js', 'const mesh = makeMonster(m)', [
    ['figure', '共用替身（030）', 'function makeMonster(def)', '雨針松鼠、黑岩排水蟹、針葉狼共用帶角人形', '共用替身'],
  ])
  group('040', 'figures.js', 'hunt.mjs', 'function tickHunt(', [
    ['slime', '史萊姆', "if(kind==='slime')", '凝膠形變與野外狩獵'],
    ['kobold', '狗頭人', 'const fur=paint(0x7d594c)', '野外狩獵，與 001 的 GLB 分開記錄'],
  ])
  group('041', 'mio.js', null, 'whale.position.y =', [
    ['mio', '歸港獸・澪', 'const whale = new T.Group()', '燈塔機關聯動浮出水面'],
  ])
  group('047', 'js/characters/monsters.js', 'js/characters/monster-ai.js', 'function updateMonsters(', [
    ['flytrap', '巨型捕蠅草', 'function makeFlytrap(', '植物系近戰，巡邏與警戒'],
    ['anemone', '陸地海葵', 'function makeAnemone(', '植物系近戰，巡邏與警戒'],
    ['gerbera', '豔麗非洲菊', 'function makeGerbera(', '遠距攻擊，巡邏與警戒'],
  ])
  group('047', 'js/characters/familiar.js', null, 'function poseDragon(', [
    ['dragon', '使魔羽龍', 'function makeDragon(', '使魔姿勢與振翼', '程式動作'],
  ])
  group('047', 'js/characters/boss-flora.js', 'js/systems/boss.js', 'function updateBoss(', [
    ['flora', '繁花女王・維奧拉', 'function buildBossFlora(', 'Demo 原創 Boss，花瓣裙與藤蔓臂'],
  ])
  group('054', 'mill.js', 'combat.js', 'function beetleTick(m,t,dt)', [
    ['beetle', '花庭甲（含捲瓣甲）', 'export function createBeetle(', '直撲型、展殼型與西坡捲瓣甲共用甲殼造型。捲瓣甲的推花、引石和反擊另見 petal-run.js'],
  ])
  group('054', 'lancer.js', 'combat.js', 'function bossTick(t,dt)', [
    ['aster', '王街槍騎・阿斯特', 'export function createLancer()', '守層 Boss，鉤槍、鎖定、突進與破甲。隊伍掩護另見 raid.js，斷柱效果見 post.js'],
  ])
  group('054', 'ball-sky.js', null, 'function update(t, phase = 0)', [
    ['whale', '星帆鯨', 'function makeWhale(', '舞會夜空的成鯨、幼鯨與遠景鯨群共用造型，胸鰭擺動與滑翔', '程式動作'],
  ])
  group('054', 'landscape.js', null, 'bird.visible=autumn&&!wet', [
    ['birds', '秋季鳥群', 'const bird=cloud(forms.rock,', '全境步行路網的群鳥繞行與振翅，秋季無雨時可見', '程式動作'],
  ])
  group('054', 'landscape.js', null, 'fish.visible=rings.visible=summer', [
    ['fish', '夏季躍魚', 'const fish=cloud(forms.rock,', '全境步行路網的夏季湖面躍魚與漣漪，未指定釣魚物種', '程式動作'],
  ])
  group('055', 'js/characters/monsters.js', null, 'function updateMonster(', [
    ['bone', '凍骨', 'function makeFrozenBone(', '含凍骨衛士、峽谷遺骸變體'],
    ['wolf', '雪原白狼', 'function makeWolf(', '含雪原狼王變體，群體行動'],
    ['scorpion', '鑄鐵蠍', 'function makeScorpion(', '含裂谷蠍衛變體'],
  ])
  group('055', 'js/characters/boss-ironlord.js', 'js/systems/boss.js', 'function updateBossAI(', [
    ['ironlord', '裂谷鑄鐵君主・巴爾幹', 'function makeIronLord(', 'Boss，熔爐核心與鐵錘'],
  ])
  group('055', 'js/characters/boss-ironlord.js', 'js/systems/boss.js', 'function updateMinions(', [
    ['minion', '召喚鑄鐵蠍', 'function makeIronScorpion(', 'Boss 召喚物，另有專用建模函式'],
  ])
  group('056', 'js/characters/creatures.js', 'js/characters/monster-ai.js', 'function updateCreature(', [
    ['lizard', '峽谷岩蜥', 'if(type==="lizard")', '警戒、追擊與受擊'],
    ['goat', '高空山羊', 'if(type==="goat")', '含馴養的帕尼山羊變體'],
    ['dog', '峽谷野犬', 'const coat=[0x5d554c', '四足模型，犬群警戒'],
    ['snake', '鐵甲幼蛇', 'function makeYoungSnake(', '刺激感知與戰鬥'],
  ])
  group('056', 'js/characters/geocrawler.js', null, 'function updateSnake(', [
    ['serpent', '鐵甲大蛇', 'function buildSnake(', '野外 Boss，分節蛇身更新', '程式動作'],
  ])
  group('056', 'js/characters/boss-colossus.js', 'js/systems/boss.js', 'function updateBoss(', [
    ['colossus', '守門巨像', 'function buildColossus(', '巨像本體與武器'],
  ])
  group('056', 'js/characters/boss-colossus.js', 'js/systems/boss.js', 'function updateMinions(', [
    ['minion', '小巨像', 'function buildMinion(', '巨像召喚物'],
  ])
  group('060', 'trail-tower.js', null, 'return {mesh:queen,sample:', [
    ['queen', '鳥后', 'function queen(g)', '翼羽與飛行姿勢', '程式動作'],
  ])
  group('068', 'hound.js', 'encounter.js', 'function houndStep(', [
    ['hound', '灰燼獵犬', 'function ashHound(', '糧院遭遇，伏身、躍擊與受傷姿勢'],
  ])
  group('084', 'runtime/kitbash-zones.js', 'runtime/combat-ai.js', 'function ai(mob,', [
    ['beast', '獸型敵人（beast）', "if (rig.kind === 'beast')", '共用角色組裝，獸型分支'],
    ['guard', '守衛（guard）', 'function createRig(', '共用角色組裝，守衛配置'],
    ['boss', '星穹鋼鐵帝王', "if (kind === 'boss')", '共用角色組裝，Boss 分支'],
  ])
  // Additional ambient life. Keep previous catalog order and stable IDs.
  group('001', 'town-world.js', null, 'for (const d of this._doves)', [
    ['dove', '廣場白鴿', 'const doveMat =', '雙三角翼面，沿廣場上空盤旋', '程式動作'],
  ])
  group('003', 'world.js', null, 'if (!muffled) for (const s of spiders)', [
    ['spider', '鐘聲引誘的蜘蛛', 'const spiderMat =', '場景生物，七隻共用造型。聽距內的鐘響會改變移動目標和步速，未確認戰鬥能力。'],
  ])
  group('020', '3d.html', null, 'function updateBoss(dt)', [
    ['warden', '守晷者', 'bossGroup=new THREE.Group()', '3D 場景的旋轉刃臂、過載與核心曝露'],
  ])
  group('041', 'cats.js', null, 'function animateCats(', [
    ['cat', '白貓小鎮海岸貓群', 'function bodyMesh(cat, bind)', '步態、身體變形與跳躍互動'],
  ])
  group('041', 'air.js', null, 'const g = gulls[i]', [
    ['gull', '港灣海鷗', 'const gullBody =', '分段雙翼，港口群飛', '程式動作'],
  ])
  group('041', 'air.js', null, 'const s = swifts[i]', [
    ['swift', '屋頂雨燕', 'const swiftShape =', '弧形翼面，屋頂低飛', '程式動作'],
  ])
  group('047', 'js/systems/particles.js', 'js/world/ambient-animation.js', 'const B=kernel.anim.butterflies', [
    ['butterfly', '花田蝴蝶', 'const wingG=new', '立體蟲身與兩側振翅', '程式動作'],
  ])
  group('047', 'js/systems/particles.js', 'js/world/ambient-animation.js', 'kernel.anim.birds.dat.forEach', [
    ['birds', '花田鳥群', 'const birdG=', '合併鳥身與雙翼，群體飛行', '程式動作'],
  ])
  group('047', 'js/world/expansion-props.js', 'js/systems/expansion.js', 'const np = kernel.ExpansionLogic.fishGather', [
    ['fish', '池塘魚群', 'const fishGeo =', '餵食聚集，依移動方向調整朝向'],
  ])
  group('058', 'npcs.js', null, 'if (n.catRig)', [
    ['cat', '圍巾貓', 'const cat = new T.Group()', '依附 NPC 的貓咪造型與尾巴擺動', '程式動作'],
  ])
  group('059', 'danac-nature.js', null, 'for (const h of hawks)', [
    ['hawk', '盤旋鷹', 'const hawks = []', '以兩片翼面呈現盤旋動作', '程式動作'],
  ])
  group('059', 'wolf-body.js', 'wolf-rules.js', 'export function createPack', [
    ['ironwolf', '風蝕鐵骨狼', 'export function createWolfBody(', '灰黑長毛與鏽鐵背甲，狼群巡邏、嗅風、追獵與撲倒。沒有受擊與死亡動作'],
  ])
  group('059', 'canyon-beasts.js', 'canyon-rules.js', 'export function createCanyon()', [
    ['galehawk', '灰羽剪風鷹', 'export function createHawk(', '峽谷俯衝的灰鷹，與城鎮上空的盤旋鷹分列'],
    ['beetle', '黑曜甲蟲', 'export function createBeetle(', '伏地堵住窄道，聽見敲擊會立起，被陣風掀翻後鑽入地下'],
  ])
  group('059', 'ferret-body.js', 'ferret-rules.js', 'export function createFerrets(', [
    ['ferret', '草脊滑翔鼬', 'export function createFerretBody(', '張開皮膜順風滑翔撲咬，逆風慢且不能起飛，可側閃或躲在樹後。沒有受擊與死亡動作'],
  ])
  group('059', 'gale-knight.js', 'gale-fight.js', 'export function createFight', [
    ['galeknight', '斷風鐵翼・風脊調律者', 'export function createGaleKnight(', '守層 Boss，僅有第一階段的單人原型，未驗證平衡'],
  ])
  group('060', 'slipway.js', null, 'function riverBird(', [
    ['riverbird', '棧橋河鳥', 'mesh("bird",', '停棲、啟飛與收翅，與鳥后分列', '程式動作'],
  ])
  return models
}
