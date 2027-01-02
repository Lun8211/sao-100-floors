// 第 93 層整合版的外殼：一個畫面、一份天空、一份音訊、一份 HUD，在騎士城、櫻並木道、眠櫻庭之間切換。
// 由正式 Demo 的 game.mjs 改來；換地圖時只卸下和建立區域，其他東西都留著。
import * as THREE from 'three';
import { AincradSky, SKY_QUALITY, loadSkyData, loadPreset } from '../../shared/sky/sky-render.js';
import { AincradClock, validatePreset } from '../../shared/sky/sky-core.js';
import { enabled } from '../../shared/dynres/dynres.js';
import { MOVES_EN } from './ui/text.mjs';
import { createI18n, pickLang } from './ui/i18n.mjs';
import { createHud } from './boss/hud.mjs';
import { createInput } from './ui/input.mjs';
import { createSettings, loadPrefs, savePrefs } from './ui/settings.mjs';
import { createSound, loadPack } from './audio/sound.mjs';
import { createBand } from './audio/band.mjs';
import { createStageMusic, loadScores } from './audio/stage-music.mjs';
import { context, playWhenSilent, unlockOnTap } from './audio/context.mjs';
import { createFlash } from './fx/flash.mjs';
import { createPace, createQueue } from './core/pace.mjs';
import { createWhy, HERE } from './core/why.mjs';
import { skyVariant } from './sky/variants.mjs';
import { CFG, rescueOf, saving, summary } from './boss/rules/combat.mjs';
import { createWalkHud } from './ui/walk-hud.mjs';
import { createSkillFx } from './core/skill-fx.mjs';
import { current } from './core/fighter.mjs';
import { createFarLand } from './scene/far-land.mjs';
import { ZONES, pickZone, load, warmUp } from './zones/index.mjs';
import { loadCast } from './core/hero.mjs';
import { quality } from './core/env.mjs';
import { software } from './core/gpu.mjs';
import { steadySize } from './core/screen.mjs';
import { loading } from './ui/loading.mjs';
import { breathe, within } from './core/steps.mjs';
import { createOath } from './core/oath.mjs';
import { dressSky } from './core/look.mjs';
import { createSkyTrim } from './core/sky-trim.mjs';
import { createOnePass } from './core/one-pass.mjs';
import { createOathUi } from './ui/oath.mjs';
import { createAsk } from './ui/ask.mjs';
import { createMouseLook } from './ui/mouse-look.mjs';
import { createTalk } from './ui/talk.mjs';
import { createBox } from './ui/box.mjs';
import { createStory } from './quest/main.mjs';
import { keepScroll, easySlide } from './ui/menu.mjs';
import { createTitle } from './ui/title.mjs';
import { createAtlas } from './ui/atlas.mjs';
import { createJourney } from './core/journey.mjs';
import { allOpen } from '../../shared/travel/travel.js';
import { STOPS, skips } from './scene/floor-plan.mjs';
import { xmasOn } from './season/day.mjs';

const $ = s => document.querySelector(s),
  sleep = ms => new Promise(r => setTimeout(r, ms));

export async function main({ touch = null, login = { on: false, done: Promise.resolve() } } = {}) {
  const params = new URLSearchParams(location.search),
    dev = params.has('dev') && params.get('dev') !== '0',
    prefs = loadPrefs();
  const i18n = createI18n(pickLang(location.search, prefs.lang)),
    t = i18n.t,
    relabel = () => {
      i18n.apply();
      document.title = t('page.title');
    };
  relabel();
  $('.tl-xmas').hidden = !xmasOn(Date.now(), location.search);

  /* ---------- 畫面 ---------- */
  // 上游 #305：減少動態效果管全畫面，選單動畫也要停。只寫玩家自己的選擇，系統設定由共用模組自己讀
  const still = () => document.body.classList.toggle('still', prefs.reduceFlicker === true);
  still();
  const soft = software(),
    renderer = new THREE.WebGLRenderer({ antialias: !soft, powerPreference: 'high-performance' }),
    // 上游技術手冊「色彩空間與高分屏頻寬鎖定」：電腦最多 1.55，手機最多 1.25。沒有顯示卡時只畫一半
    sharp = () => (soft ? 0.5 : Math.min(devicePixelRatio, touch ? 1.25 : 1.55));
  const dynres = createPace({
    on: enabled(params.get('dynres')),
    apply: k => {
      renderer.setPixelRatio(sharp() * k);
      ctx.res = Math.min(ctx.res, k);
      ctx.scaled?.(k);
    },
  });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.domElement.tabIndex = -1;
  document.body.prepend(renderer.domElement);
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2('#101c2b', 0.016);
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 4000);
  const lens = () => {
    camera.aspect = innerWidth / innerHeight;
    camera.fov = innerWidth < innerHeight ? 66 : 50;
    camera.updateProjectionMatrix();
  };
  const resize = () => {
    renderer.setPixelRatio(sharp() * dynres.scale);
    renderer.setSize(innerWidth, innerHeight, false);
    lens();
  };
  addEventListener('resize', resize);
  resize();

  const farLand = createFarLand(scene);

  /* ---------- 先開始抓 ---------- */
  // 彼此無關的東西同時抓，用到時才等。網路慢時，每多排一輪就多等 0.2 秒以上。
  // 角色模型（上游共用角色）一個 0.7 MB：一開始只要主角，隊友眠櫻庭才有。載不到就用替身，遊戲照樣能玩
  quality.low = !!touch || soft;
  const first = pickZone(location.search);
  let soundError = null;
  const cast = (...roles) =>
      loadCast({ low: quality.low, roles }).catch(e => console.warn('[floor-093] 角色模型沒有載到，改用替身', e)),
    trouble = what => m => {
      soundError ??= m;
      console.warn(`[floor-093] ${what}`, m);
    };
  const early = {
    sky: loadPreset(new URL('./sky/floor-093.json', import.meta.url).href),
    scores: loadScores(trouble('配樂')),
    zone: load(first),
    cast: cast('player'),
  };
  // 失敗留給用到的地方處理，這裡只是避免瀏覽器先報一次「沒有人接」
  for (const p of Object.values(early)) p.catch(() => {});
  // 音效包 0.8 MB：等城和角色都抓完才開始，不跟它們搶頻寬（慢速網路因此早兩秒能開始）
  const quiet = Promise.allSettled([early.zone, early.cast]),
    sound = createSound({
      volume: prefs.volume, muted: prefs.muted,
      onError: trouble('音訊'),
      // 要載哪一包由 sound.more 指定，一定要轉交：漏了的話，聖誕那包會變成把打鬥的再載一次，全部沒聲音（2026-12-25）
      pack: o => quiet.then(() => loadPack(o)),
    });

  /* ---------- 天空（S04）與音訊（S09） ---------- */
  const SKY = {},
    skyFog = { color: new THREE.Color('#101c2b'), density: 0 };
  let sky = null,
    clock = null,
    skyError = false;
  // 天空縮小了畫再放大（上游的 skyScale）：極光是整個畫面最貴的部分，又很柔，縮小看不出差別；星星另外畫，一樣銳利。
  // 手機 0.35、電腦 0.38（一倍螢幕維持 0.5）都放大比對過，和 0.5 分不出來，每格再省約 1.2～2.4 ms。只改這一頁
  const small = touch || soft ? 0.35 : Math.min(0.5, 0.59 / sharp());
  for (const q of Object.values(SKY_QUALITY)) q.skyScale = Math.min(q.skyScale ?? 1, small);
  try {
    loadSkyData();
    const base = dressSky(await early.sky);
    for (const k of ['base', 'night', 'dawn']) {
      SKY[k] = skyVariant(base, k);
      const bad = validatePreset(SKY[k]);
      if (bad.length) throw new Error(`天空設定 ${k} 校驗失敗：${bad.join('；')}`);
    }
    // 節日特效先關著，進到地圖才決定要不要放（festive）
    const quiet = { sleigh: false, fireworks: false };
    sky = new AincradSky({ renderer, scene, camera, preset: SKY.base, reduceFlicker: prefs.reduceFlicker, ...quiet });
    clock = new AincradClock();
  } catch (e) {
    skyError = true;
    console.error('[floor-093] 天空無法載入', e);
    scene.background = new THREE.Color('#0b131f');
  }
  const trim = createSkyTrim({ sky, camera }),
    onePass = createOnePass({ scene, sky }),
    flash = createFlash(sky, prefs),
    // 樂器的錄音（約 1.8 MB）等標題畫面出來才抓，不拖慢開場
    band = createBand({ onError: m => console.warn('[floor-093] 樂器檔沒有載到，改用合成器', m) }),
    music = createStageMusic({
      scores: await early.scores, volume: prefs.volume, muted: prefs.muted, context, band, phone: !!touch,
    });
  sound.attach(music);

  /* ---------- 區域 ---------- */
  const tr = s => (i18n.lang === 'en' ? (MOVES_EN[s] ?? s) : s),
    bossHud = createHud({ t, camera, tr }),
    walkHud = createWalkHud({ t, camera, skills: CFG.skills });
  walkHud.fps = bossHud.fps;
  // 這次遊玩的進度，只存在記憶體。skipped：用地圖轉移到它北邊而跳過的空甲；lit：亮著的路石
  const world = {
    yielded: new Set(), skipped: new Set(), shades: new Set(), lit: new Set(), cleared: false, gate: false, oath: createOath(),
    told: new Set(),
    seen: new Set(), // 主線裡只演一次的幾幕
  };
  const ctx = {
    // 主線：進度（quest/main.mjs）與對話框。檢查用的入口（?dev=1）不寫玩家的存檔
    story: createStory({ memory: dev }),
    talk: createTalk({ t }),
    box: createBox({ t }),
    tr,
    THREE,
    renderer,
    scene,
    camera,
    sky,
    sound,
    music,
    hud: walkHud,
    t,
    prefs,
    flash,
    SKY,
    skyFog,
    dev,
    input: null, res: 1,
    world,
    touch,
    sharp,
    spawn: undefined,
    // 掉格的原因：網址加 ?why=1 才記，平常沒有負擔。從別的機器連進來的試玩連結一律記，玩的人只會重新整理分頁，不會改網址
    why:
      params.has('why') || (HERE === '試玩連結' && !/^(localhost|127\.)/.test(location.hostname))
        ? createWhy(renderer.getContext())
        : null,
  };
  let zone = null,
    id = null,
    cue = null,
    arc = null,
    busy = false,
    hp = 0;
  const black = $('#black'),
    veil = { down: 0, load: 0, trip: 0 },
    shade = () => {
      black.style.opacity = Math.max(veil.down, veil.load, veil.trip).toFixed(3);
    };
  ctx.fade = (to, dt) => {
    const v = Math.abs(to - veil.down) < 0.004 ? to : veil.down + (to - veil.down) * (1 - Math.exp(-5 * dt));
    if (v !== veil.down) {
      veil.down = v;
      shade();
    }
  };
  // 聖誕雪橇與跨年煙火只在團長戰以外的地圖出現：跟她打的時候，天上不該有東西搶走視線。
  // 煙火的開關要等共用天空更新才有（上游 #833），還沒有就略過
  const festive = on => {
    sky?.setSleigh(on);
    sky?.setFireworks?.(on);
  };
  // 這張地圖要用的檔：程式、貼圖，還有誰就等誰的模型（先有模型，建好場景才穿得上去）
  const supplies = next => Promise.all([load(next), cast('player', ...(next === 'court' ? ['ally', 'ally2'] : []))]);
  // room：第一次開城時 LINK START 正在上面播，一格只能做一點點（core/steps.mjs）。換地圖時畫面是黑的，一口氣做完
  async function goto(next, spawn, room = null) {
    const [createZone] = await supplies(next),
      bones = new Set();
    zone?.root.traverse(o => {
      if (o.skeleton) bones.add(o.skeleton);
    });
    music.uncue();
    zone?.dispose();
    for (const s of bones) s.dispose(); // 骨架的貼圖要另外釋放
    arc?.dispose();
    zone = arc = cue = null;
    if (id !== 'court') walkHud.exit();
    id = next;
    ctx.spawn = spawn;
    ctx.hud = next === 'court' ? bossHud : walkHud;
    if (next === 'court') {
      bossHud.reset();
      bossHud.paint();
    } else walkHud.enter();
    festive(next !== 'court');
    scene.fog.density = 0.016;
    lens();
    veil.down = 0;
    renderer.renderLists.dispose();
    zone = room ? await breathe(within(createZone, ctx), room) : createZone(ctx);
    onePass.fresh();
    zone.start();
    cue = zone.cue ?? null;
    if (next === 'court') {
      // 庭院沿用正式 Demo 的區域：認出彈反圈，再把固定形狀的弧光換成共用劍光
      zone.root.traverse(o => {
        const u = o.material?.uniforms;
        if (u?.uHit && u.uR) cue ??= o;
        if (o.geometry?.type === 'RingGeometry' && u?.uC && ['60c8ff', 'dfeaff'].includes(u.uC.value.getHexString()))
          o.material.visible = false;
      });
      arc = createSkillFx({ scene: zone.root, camera, CFG, phone: !!touch, calm: () => flash.calm || !!zone?.reading });
    }
    if (room && zone.warmBit) await breathe(zone.warmBit(), room);
    else zone.warm?.();
  }
  // 庭院裡玩家的劍光：在區域更新之後，讀玩家的狀態畫
  function courtArc(dt) {
    if (!arc || !current.player) return;
    const g = zone.game,
      p = g.player,
      b = g.boss;
    arc.update(dt, p, current.player, b);
    if (b.hp < hp && (p.state === 'attack' || p.state === 'skill') && Math.hypot(p.x - b.x, p.z - b.z) < 3.6) {
      const at = p.state === 'skill' ? CFG.skills[p.skill].hits.map(h => h[0]) : [CFG.attack.combo[p.combo].hit];
      if (at.some(h => p.t >= h && p.t < h + 0.06))
        arc.hit(b, p, 0, p.state === 'skill' ? p.skill : 'plain', p.state === 'skill');
    }
    hp = b.hp;
  }
  // 試手感用：?dev=1&zone=court&bar=4 直接從第四階段（十三劍之前）開始。再來一場也一樣
  const from = dev ? Number(params.get('bar')) : 0,
    later = () => {
      if (id === 'court' && from > 1) zone.dev.jumpBar(Math.min(from, 4));
    };
  async function travel(next, spawn) {
    // 換地圖：變黑 → 換 → 開始 → 變亮
    if (busy) return;
    busy = true;
    const cards = [$('#start'), $('#end')].filter(o => !o.hidden);
    try {
      ctx.input?.reset();
      for (const o of cards) o.hidden = true;
      await dim(1);
      $('#loading').hidden = false;
      await sleep(30);
      if (id !== next) {
        // 檔案抓不到（多半是網路斷了一下）：留在原來的地方，再試一次就好。進度只在記憶體裡，不能逼人重新整理
        const got = await supplies(next).then(
          () => true,
          e => console.warn('[floor-093] 換地圖的檔案沒有抓到', e),
        );
        if (!got) {
          $('#loading').hidden = true;
          for (const o of cards) o.hidden = false;
          zone.stay?.();
          dim(0);
          return ctx.hud.say(t('map.lost'), '', 4, true);
        }
        await goto(next, spawn);
      } else ctx.spawn = spawn;
      $('#loading').hidden = true;
      zone.begin();
      later();
      await sleep(60);
      dim(0);
    } catch (e) {
      broken(e);
    } finally {
      busy = false;
    }
  }
  function broken(e) {
    console.error(e);
    $('#loading').hidden = true;
    const f = $('#fail');
    f.querySelector('p').textContent = '載入失敗：' + (e?.message || e);
    f.hidden = false;
  }
  const dim = to =>
    new Promise(done => {
      const from = veil.load,
        t0 = performance.now(),
        run = () => {
          const k = Math.min(1, (performance.now() - t0) / 320);
          veil.load = from + (to - from) * k;
          shade();
          if (k < 1) setTimeout(run, 16);
          else done();
        };
      run();
    });
  ctx.goto = goto;
  ctx.travel = travel;
  await quiet;
  loading.step('build');
  await goto(first, params.get('spawn') || undefined, login.room);
  loading.step('light');
  if (sky) await sky.precompile().catch(() => {});
  loading.done();

  /* ---------- 系統選單（S02） ---------- */
  const apply = (key, live) => {
    if (key === 'volume') {
      sound.setVolume(prefs.volume);
      music.setVolume(prefs.volume);
    }
    if (key === 'muted') {
      sound.setMuted(prefs.muted);
      music.setMuted(prefs.muted);
    }
    if (key === 'reduceFlicker') {
      sky?.setReduceFlicker(prefs.reduceFlicker);
      still();
    }
    if (key === 'lang') {
      i18n.lang = prefs.lang;
      relabel();
      // 說明裡的招式與劍技由庭院的介面填，在別的地圖也要重填。它也會寫下面那排按鍵，所以先叫它，再叫現在這張地圖的
      bossHud.paint();
      if (ctx.hud !== bossHud) ctx.hud.paint();
    }
    if (!live) savePrefs(prefs, dev);
  };
  let sounding = false;
  const settings = createSettings({
    dialog: $('#settings'),
    t: (k, v) => t(k === 'menu.restart' && id === 'court' ? 'menu.rematch' : k, v),
    prefs,
    apply,
    skills: CFG.skills,
    canResume: () => !!zone?.on,
    canRestart: () => $('#start').hidden && !busy,
    onRestart: () => begin(),
    onOpen: () => zone?.pause(),
    onClose: () => {
      if (menuOpen() || document.hidden) return;
      zone?.resume();
      renderer.domElement.focus?.();
    },
  });
  keepScroll($('#settings'));
  easySlide($('#settings'), {
    // 調音量就是想聽到聲音：靜音中往上調，順便解除靜音
    onSlide: v => {
      if (!prefs.muted || v <= 0) return false;
      prefs.muted = false;
      apply('muted');
      return true;
    },
    onDone: () => sounding && sound.sfx('guard', { gain: 0.8 }),
  });
  // 立誓（core/oath.mjs）：北城門的門柱旁按 F。標題畫面的捷徑不走路，直接立下
  const vows = createOathUi({
    t,
    world,
    act: id => !!zone?.on && !!zone.vow?.swear(id),
    onOpen: () => zone?.pause(),
    onClose: () => {
      if (menuOpen() || document.hidden) return;
      zone?.resume();
      renderer.domElement.focus?.();
    },
  });
  ctx.vows = vows;
  const asker = createAsk({ t });
  // 站在誰、站在什麼旁邊
  const beside = () =>
    !zone?.on || busy || zone.folk?.busy ? '' : (zone.folk?.near?.text ?? (zone.vow?.near ? 'oath.ask' : ''));
  const title = createTitle({
    zone: () => zone,
    gate: () => world.gate,
    calm: () => flash.calm,
    sfx: (name, o) => sound.sfx(name, o),
    onOpen: () => zone?.pause(),
    onClose: () => {
      if (!menuOpen() && !document.hidden) zone?.resume();
    },
  });
  // 地圖與轉移（ui/atlas.mjs、core/journey.mjs）
  const journey = createJourney({
    stops: STOPS,
    at: () => zone.game.player,
    // 打鬥中、倒下、正在做動作時不能走。眠櫻庭裡沒有地圖，這裡再擋一次
    busy: () => {
      if (!zone?.on || id === 'court' || busy) return 'act';
      if (zone.game.player.state === 'down') return 'down';
      return zone.S.act ? 'act' : zone.hot ? 'combat' : '';
    },
    prepare: s => supplies(s.zone),
    // 畫面全黑時換過去。落在還沒讓路的空甲北邊，就當作它已經讓路
    move: async s => {
      const passed = skips(s.id, world.yielded);
      for (const i of passed) {
        world.yielded.add(i);
        world.skipped.add(i);
      }
      try {
        if (id === s.zone) zone.hop('@' + s.id);
        else {
          await goto(s.zone, '@' + s.id);
          zone.begin();
        }
        const p = zone.game.player;
        sound.sfx('wake', { gain: 0.7 });
        zone.arc.shower(p.x, zone.height(p.x, p.z) + 2, p.z, 26);
        ctx.hud.say(t(s.name), '', 2.2);
      } catch (e) {
        // 沒過去就不算跳過：建場景時要先知道誰讓路了，所以先記、失敗再收回
        for (const i of passed) {
          world.yielded.delete(i);
          world.skipped.delete(i);
        }
        broken(e);
      }
    },
    tell: k => ctx.hud.say(t(k), '', 3, true),
    lit: world.lit,
    // 走到城外的路石旁邊，它就亮起來（scene/waystone.mjs 自己會慢慢亮）
    light: s => {
      sound.sfx('wake', { gain: 0.45 });
      ctx.hud.say(t('map.lit', { place: t(s.name) }), t('map.litSub'), 3.2);
    },
    all: allOpen(location.search),
  });
  const atlas = createAtlas({
    t,
    world,
    zone: () => zone,
    id: () => id,
    journey,
    free: () => !busy && !menuOpen() && !zone?.folk?.busy,
    story: ctx.story,
    // 主線從頭再走一次：誓約也還沒立
    replay: () => {
      ctx.story.replay();
      Object.assign(world.oath, createOath());
      world.seen.clear();
    },
    go: stop => {
      const no = journey.request(stop);
      if (no) return no;
      // 從按下到換好都不能操作
      busy = traveling = true;
      ctx.input.reset();
      return '';
    },
    onOpen: () => zone?.pause(),
    onClose: () => {
      if (menuOpen() || document.hidden) return;
      zone?.resume();
      renderer.domElement.focus?.();
    },
  });
  let traveling = false;
  const trip = dt => {
    const v = journey.step(dt),
      wait = traveling && v.wait;
    if (v.dark !== veil.trip) {
      veil.trip = v.dark;
      shade();
    }
    if (traveling && $('#loading').hidden === wait) $('#loading').hidden = !wait;
    if (traveling && !journey.moving) busy = traveling = false;
  };
  const menuOpen = () => settings.open || vows.open || title.open || atlas.open;
  const mute = () => {
    // LINK START 播放中還看不到提示，按到 M 會不知不覺靜音
    if (login.on) return;
    prefs.muted = !prefs.muted;
    apply('muted');
    ctx.hud.say(t(prefs.muted ? 'say.mute' : 'say.unmute'), '', 0.9);
  };

  // 聲音：第一次按「開始」之後，每次放開手指都確認聲音還開著
  playWhenSilent();
  unlockOnTap(() => {
    if (!sounding || document.hidden) return;
    sound.unlock?.();
    music.wake();
  });

  /* ---------- 輸入（S08）：每張地圖同一套按鍵 ---------- */
  let begun = -1e9;
  const calm = () => {
      const n = performance.now();
      if (menuOpen() || !zone || busy || n - begun < 400) return false;
      begun = n;
      return true;
    },
    begin = () => {
      if (calm()) {
        zone.begin();
        later();
      }
    };
  const wake = () => {
    sounding = true;
    sound.unlock?.();
    music.unlock();
  };
  const go = (to, spawn) => {
    title.close();
    wake();
    if (calm()) travel(to, spawn);
  };
  // 標題的主按鈕：門亮起、光漫滿畫面，退掉時正從轉移門走出來（層主 2026-12-24）。減少動態效果開著、或 ?dev=1 的檢查，就用一般的淡入
  const plain = dev && params.get('link') !== '1';
  const enter = async () => {
    if (login.on) return;
    title.close();
    wake();
    if (!calm()) return;
    if (plain || flash.calm || id !== 'castle') return travel('castle', 'gate');
    busy = true;
    try {
      await title.enter();
      ctx.spawn = 'gate';
      zone.begin();
      zone.arrive?.();
    } catch (e) {
      broken(e);
    } finally {
      // 出錯也要讓光退掉、把操作還回來，不然整頁按什麼都沒反應
      title.leave();
      busy = false;
    }
  };
  ctx.input = createInput({
    canvas: renderer.domElement, skills: CFG.skills,
    active: () => !!zone?.on && !busy,
    menuOpen,
    on: {
      press: (k, a) => zone?.input.press(k, a),
      release: k => zone?.input.release(k),
      steer: d => zone?.input.steer(d),
      move: (x, y) => zone?.input.move(x, y),
      run: v => zone?.input.run(v),
      mute,
      menu: () => {
        if (!busy && !login.on) settings.show();
      },
      start: () => {
        if (!$('#start').hidden) enter();
        else if (!$('#end').hidden) begin();
      },
    },
  });
  const cueItems = () => (id === 'court' ? zone : null); // 只有庭院能用藥水與結晶
  // 方向鍵：左右轉、抬頭低頭。[左右, 上下]
  const turn = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] },
    held = new Set(),
    look = () => {
      const sum = i => [...held].reduce((a, k) => a + turn[k][i], 0);
      zone?.input.look?.(sum(0));
      zone?.input.lift?.(sum(1));
    };
  // 按住右鍵拖曳轉視角；鎖定對手時右鍵是格擋
  createMouseLook({
    canvas: renderer.domElement,
    can: () => !!zone?.on && !busy && !menuOpen() && !zone.folk?.busy && !!zone.input.drag,
    // close：旁邊有不鎖定鏡頭的對手（黑鋼騎士人偶），右鍵也要能格擋
    fight: () => id === 'court' || !!zone?.locked || !!zone?.close,
    drag: (x, y) => zone?.input.drag?.(x, y),
    guard: () => zone?.input.press('guard'),
  });
  addEventListener('keydown', e => {
    // 說話的時候，這些鍵都不作用（對話框自己收按鍵）
    if (!zone?.on || menuOpen() || busy || zone.folk?.busy) return;
    if (e.code === 'KeyF' && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey && zone.folk?.near) {
      e.preventDefault();
      return zone.folk.talk();
    }
    if (e.code === 'KeyF' && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey && zone.vow?.near) {
      e.preventDefault();
      return vows.show();
    }
    if (e.code === 'KeyF' && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey && zone.xmas?.near) {
      e.preventDefault();
      return zone.xmas.again();
    }
    // 路上還不能用：zone 自己會說明
    if (!e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey && (e.code === 'KeyE' || e.code === 'KeyF')) {
      e.preventDefault();
      return zone.input.press(e.code === 'KeyE' ? 'potion' : 'crystal');
    }
    // 地圖：和點小地圖同一件事
    if (e.code === 'KeyT' && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey && id !== 'court') {
      e.preventDefault();
      return atlas.show();
    }
    // 鏡頭轉回前進方向：和手機的「朝北」同一件事
    if (e.code === 'KeyV' && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey && zone.input.north) {
      e.preventDefault();
      return zone.input.north();
    }
    // 救人：自己跑過去，砍到他醒
    if (zone === cueItems() && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey && e.code === 'KeyR') {
      e.preventDefault();
      return zone.input.press('aid');
    }
    if (turn[e.code]) {
      e.preventDefault();
      held.add(e.code);
      look();
    }
    if (dev && e.code === 'KeyN' && !e.repeat) zone.skip?.();
  });
  addEventListener('keyup', e => {
    if (held.delete(e.code)) look();
  });
  addEventListener('blur', () => {
    held.clear();
    look();
  });
  $('#go').onclick = enter;
  $('#goRoad').onclick = $('#toRoad').onclick = e => go('avenue', e.currentTarget.id === 'toRoad' ? 'north' : 'south');
  $('#goSouth').onclick = () => go('castle', 'south');
  $('#goHill').onclick = () => go('mountain', 'south');
  $('#goCourt').onclick = () => go('court');
  $('#toCity').onclick = () => go('castle', 'south');
  $('#again').onclick = begin;
  $('#openSettings').onclick = () => settings.show();
  $('#goOath').onclick = () => vows.show();
  $('#copy').onclick = async e => {
    const b = e.currentTarget;
    try {
      await navigator.clipboard.writeText(zone.report);
      b.textContent = t('result.copied');
    } catch {
      b.textContent = t('result.copyFail');
    }
    setTimeout(() => (b.textContent = t('result.copy')), 1500);
  };
  for (const b of document.querySelectorAll('#start button, #from button')) b.disabled = false;
  $('#go').dataset.i18n = 'title.enter';
  $('#go').textContent = t('title.enter');
  if (skyError) ctx.hud.say(t('error.sky'), '', 6, true);
  else if (soundError) ctx.hud.say(t('error.music', { detail: soundError }), '', 6, true);
  else if (soft) ctx.hud.say(t('w.soft'), t('w.softSub'), 12);
  // 可以開始玩了。其他地圖的檔案與隊友的模型在背後慢慢抓（檢查用 title 這個記號分辨前後）
  performance.mark('title');
  // 登入播完才輪到標題畫面：掀開背景，把焦點交給主按鈕，城裡的音樂也從這裡開始
  const linked = login.on;
  login.done.then(() => {
    title.ready();
    if (linked) wake();
  });
  band.load();
  // 隊友的模型拆開來要佔住主程式一下：等登入播完、標題也出現了再做
  Promise.all([warmUp(), login.done.then(() => sleep(1500))]).then(() => cast('ally', 'ally2'));

  /* ---------- 主迴圈 ---------- */
  let parts = {},
    mark = 0,
    drawn = 0;
  ctx.lap = k => {
    const n = performance.now();
    parts[k] = (parts[k] || 0) + n - mark;
    mark = n;
  };
  const frame = (dt, raw = dt) => steadySize(() => paint(dt, raw));
  function paint(dt, raw) {
    parts = {};
    mark = performance.now();
    music.update();
    // 登入的白畫面蓋住時不用畫，先畫幾格把著色器準備好就停，讓過場順一點
    if (login.covered && drawn++ > 3) return;
    title.update(raw < 0.5 ? raw : dt);
    if (zone) {
      zone.update(dt, raw);
      courtArc(zone.on && !menuOpen() ? dt : 0);
      if (id === 'court' && zone.game.over === 'win') world.cleared = true;
    }
    vows.update(i18n.lang);
    asker.update(beside(), i18n.lang);
    if (zone) trip(dt);
    atlas.update(dt, i18n.lang);
    if (current.player?.scar) current.player.scar.visible = world.oath.broken;
    if (sky) {
      sky.update(clock.tick(dt), dt);
      sky.applyLighting({ fog: skyFog });
    }
    farLand.update(
      id === 'court'
        ? zone.game.over === 'win'
          ? 'dawn'
          : zone.game.boss.bar === 2
            ? 'dark'
            : 'night'
        : world.cleared
          ? 'dawn'
          : 'night',
    );
    ctx.lap('sky');
    camera.updateMatrixWorld();
    trim.update();
    renderer.render(scene, camera);
    zone?.painted?.(renderer);
    if (ctx.live) ctx.why?.sent(zone.stage, tardy, performance.now() - came);
    ctx.lap('render');
  }
  const playing = () => !!zone?.on && !zone.game.over && !menuOpen() && !document.hidden && !busy,
    timer = new THREE.Timer();
  timer.connect(document);
  let shown = 0,
    acc = [],
    lastT = 0,
    manual = false,
    cost = 0,
    tardy = 0,
    came = 0,
    live = false;
  // 前面還有三格沒畫完，這一格先不畫（core/pace.mjs）。只有電腦：手機不會排
  const queue = touch ? null : createQueue(renderer.getContext());
  renderer.setAnimationLoop(now => {
    if (!manual && queue?.full()) return;
    timer.update(now);
    const raw = (now - lastT) / 1000;
    lastT = now;
    if (raw > 0 && raw < 0.5) acc.push(raw);
    if (now - shown > 500 && acc.length) {
      bossHud.fps(
        Math.round(acc.length / acc.reduce((a, b) => a + b, 0)) +
          ' FPS' +
          (prefs.muted ? '・' + t('say.mute') : '') +
          (flash.calm ? '・' + t('settings.flicker') : ''),
      );
      acc = [];
      shown = now;
    }
    if (manual) return;
    ctx.live = live && playing();
    // 該畫這一格的時候，晚了幾毫秒才輪到（core/why.mjs）
    came = now;
    tardy = performance.now() - now;
    if (ctx.live && raw < 0.5) {
      dynres.sample(now, raw * 1000);
      ctx.why?.frame(raw * 1000);
      // 超過 29 毫秒才是真的掉一格；25.0 是手機螢幕每秒 120 次時的晚半拍，另外數（core/why.mjs）
      if (raw > 0.029) zone.slow?.(raw * 1000, cost, parts);
    } else dynres.reset(now);
    const began = performance.now();
    frame(Math.min(Math.max(timer.getDelta(), 0), 0.05), raw);
    cost = performance.now() - began;
    queue?.sent();
    live = playing();
  });
  const away = () => {
    if (zone?.on && !zone.game.over && !menuOpen() && !busy) settings.show();
  };
  addEventListener('blur', away);
  document.addEventListener('visibilitychange', () => {
    music.hold(document.hidden);
    if (document.hidden) {
      away();
      zone?.pause();
    } else if (!menuOpen()) zone?.resume();
  });

  /* ---------- 檢查用入口 ---------- */
  window.__demo = { renderer, scene, camera, setView: v => zone?.setView(v) };
  const api = {
    // 檢查自己擺鏡頭時，畫之前要叫一次，不然天空的地平線還停在遊戲的鏡頭（core/sky-trim.mjs）
    aim: () => trim.update(),
    get g() {
      return zone?.game;
    },
    get zone() {
      return zone;
    },
    get id() {
      return id;
    },
    get busy() {
      return busy;
    },
    get cue() {
      return cue;
    },
    get fighting() {
      return !!zone?.on && (id === 'court' || !!zone.locked);
    },
    get close() {
      return !!zone?.on && !!zone.close;
    },
    get walking() {
      return !!zone?.on && id !== 'court';
    },
    get atVow() {
      return beside() === 'oath.ask';
    },
    get atFolk() {
      return !!beside() && !this.atVow;
    },
    // 手機按鍵上寫什麼：交談、換燈
    get prompt() {
      const k = beside();
      return k ? t(k) : '';
    },
    talk: () => zone?.folk?.talk(),
    // 站在廣場的聖誕樹旁邊，可以再放一次煙火
    get atTree() {
      return !!zone?.xmas?.near && !busy;
    },
    fete: () => zone?.xmas?.again(),
    get lang() {
      return i18n.lang;
    },
    // 按「救人」會去救誰（手機按鍵上的字）；沒有人要救就是空字串
    get save() {
      const g = id === 'court' && zone?.on ? zone.game : null,
        m = g && !g.over ? (saving(g) ?? rescueOf(g)) : null;
      return m ? t(m.who === 'ally' ? 'hud.saveAlly' : 'hud.save2') : '';
    },
    // 寫在角色頭上的一句短話
    tell(text) {
      const p = zone?.game?.player;
      if (p) ctx.hud.num(text, p.x, 2.15 + (zone.height?.(p.x, p.z) ?? 0), p.z, '#f0cf9a');
    },
    vow: () => vows.show(),
    world,
  };
  if (dev)
    window.__game = Object.defineProperties(
      {
        sky,
        sound,
        music,
        prefs,
        begin,
        travel,
        goto,
        zones: Object.keys(ZONES),
        atlas,
        journey,
        story: ctx.story,
        summary: () => summary(zone.game),
        force: m => zone.dev.force(m),
        setHp: (who, h) => zone.dev.setHp(who, h),
        jumpBar: n => zone.dev.jumpBar(n),
        advance(sec, dt = 1 / 60) {
          manual = true;
          dt = Math.min(dt, 0.05);
          for (let i = Math.ceil(sec / dt); i > 0; i--) frame(dt);
        },
        resume() {
          manual = false;
        },
      },
      Object.getOwnPropertyDescriptors(api),
    );
  return api;
}
