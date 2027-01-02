// AI-assisted original floor implementation for @Angus20030.
import * as THREE from 'three/webgpu';
import RAPIER from '@dimforge/rapier3d-compat';
import { Action, createCameraRig, createControls, createMover } from './controls-camera.js';
import { BOSS_HP, CELL, MAX_HP, PHASES, PLAYER_START, SPOTS, STEP, ZONES } from './floor.config.js';
import { createEnvironment, createMaterials } from './environment.js';
import { createCombat } from './combat-ai.js';
import { createHud, createSave, createSound, element } from './hud-audio.js';
import { animateRig, createRig, createWorld, marker, pointRig, updateRigBatches } from './kitbash-zones.js';
import { createRingCity } from './ring-city.js';
import { createCityLife } from './city-life.js';
import { loadProps } from './props.js';
import { createCrownHall } from './crown-hall.js';
import { createSkyWeather } from './sky-weather.js';
import { createGuidance, createMenu, loadSettings } from './guidance.js';
import { createVfx } from './vfx.js';
import { createPhysics, surfaceAt } from './topology.js';
const sharedLogin = '../../../shared/link-start-login.js';
const params = new URLSearchParams(location.search);
const qa = params.has('qa') && ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
const qaSoftware = qa && params.has('software-test');
const canvas = element('world');
const game = element('game');
const cover = element('cover');
const status = element('boot-status');
const start = element('start');
const resume = element('continue');
const iron = element('iron');
const menu = element('ring-menu');
const result = element('result');
const resultTitle = element('result-title');
const resultDetail = element('result-detail');
const returnButton = element('return');
const audioButton = element('audio');
// Far plane reaches across the ring city to the far arc of the deck.
const camera = new THREE.PerspectiveCamera(58, 1, .15, 1300);
const life = new AbortController();
const signal = life.signal;
const ready = element('renderer-label');
const gameState = { mode: 'boot', elapsed: 0, seconds: 0, frames: 0, lastMs: 0, computeMs: 0, warnings: 0 };
async function mount() {
    const gpu = navigator.gpu;
    const adapter = params.get('quality') === 'compat' ? null : await gpu?.requestAdapter();
    if (params.get('quality') === 'webgpu' && !adapter)
        throw new Error('此裝置沒有可用的 WebGPU 介面。');
    const economical = !adapter;
    const available = await Promise.all([
        createEnvironment(canvas, camera, economical),
        RAPIER.init(),
        import(sharedLogin),
    ]);
    const [graphics, , login] = available;
    const { scene, renderer } = graphics;
    const materials = createMaterials();
    const art = createWorld(scene, materials);
    const ring = createRingCity(scene, materials, economical);
    const cityLife = createCityLife(scene, materials, economical);
    void loadProps(scene, materials);
    const crownHall = createCrownHall(scene, materials);
    const skyWeather = createSkyWeather({ sun: graphics.sun, hemisphere: graphics.hemisphere, scene, renderer }, economical);
    // ?time=day|dusk|night and ?weather=clear|cloudy|rain|snow pin the sky for previews
    const pinTime = params.get('time'), pinWeather = params.get('weather');
    const skyStatus = element('sky-status');
    const physics = createPhysics();
    const mover = createMover(physics.world);
    const cameraRig = createCameraRig(camera);
    const player = createRig(scene, materials, 'player');
    const crew = [
        createRig(scene, materials, 'smith'), createRig(scene, materials, 'astronomer'), createRig(scene, materials, 'worker'),
    ];
    for (let i = 0; i < crew.length; i++) {
        const [x, z] = [SPOTS.artisan, SPOTS.mirror, SPOTS.worker][i];
        crew[i].root.position.set(x, surfaceAt(x, z) ?? 0, z + 1.05);
        pointRig(crew[i], -Math.PI / 2);
    }
    const highlights = [
        marker(scene, materials, ...SPOTS.artisan, true),
        marker(scene, materials, ...SPOTS.smith, true),
        marker(scene, materials, ...SPOTS.mirror),
        marker(scene, materials, ...SPOTS.shortcut, true),
        marker(scene, materials, ...SPOTS.worker),
        marker(scene, materials, ...SPOTS.brake, true),
        ...SPOTS.records.map(([x, z]) => marker(scene, materials, x, z)),
    ];
    const hud = createHud(), controls = createControls(canvas, game), sound = createSound(), save = createSave();
    const progress = save.progress;
    const settings = loadSettings();
    controls.state.look = settings.look;
    const guidance = createGuidance(scene, camera, materials);
    const travellerMenu = createMenu(settings, changed => { controls.state.look = changed.look; });
    const crewNames = ['陸鉚', '岑曜', '吊籠工人'];
    let canLoad = false;
    let storageAvailable = true;
    try {
        canLoad = await save.load();
    }
    catch {
        storageAvailable = false;
    }
    let hint = '';
    let playerId = 'SKYWARD';
    let lastWarning = 0;
    let stepCounter = 0;
    let tempX = 0, tempZ = 0;
    let nextAutosave = 0;
    let smithStart = -1, hitsAtSmith = 0, smithMiss = false;
    let gateCollider;
    let shortcutCollider;
    let arenaCollider;
    let backCollider;
    let exitCollider;
    let lastSave = Promise.resolve();
    const vfx = createVfx(scene);
    const combat = createCombat(scene, materials, {
        impact(heavy) { vfx.flash(settings.flash * (heavy ? .32 : .12)); },
        effect(kind, x, z) { sound.effect(kind, (z - mover.at.z) / 12 + (x - mover.at.x) / 42); },
        message: hud.message,
        damage: hud.damage,
        defeated(boss) {
            progress.coins += boss ? 250 : 25;
            if (!boss)
                return;
            progress.bossCleared = true;
            hud.message('LAST ATTACK BONUS · 歸零棘輪', 5);
            sound.effect('chime', 0);
            persist();
        },
    }, vfx);
    const party = combat.party;
    const near = (x, z, radius = 3.2) => (mover.at.x - x) ** 2 + (mover.at.z - z) ** 2 <= radius * radius;
    function persist() {
        if (!storageAvailable)
            return;
        progress.heals = party.heals;
        const writing = save.write(party.hp, playerId, party.landed);
        lastSave = writing.catch(() => {
            storageAvailable = false;
            hud.message('存檔未寫入。這次遊玩仍可繼續。');
        });
    }
    function syncDoor(current, closed, x, z, w) {
        if (closed && !current)
            return physics.barricade(x, surfaceAt(x, z) ?? 14, z, w);
        if (!closed && current) {
            physics.world.removeCollider(current, false);
            return undefined;
        }
        return current;
    }
    function syncGates() {
        gateCollider = syncDoor(gateCollider, progress.story < 2, 137, 0, 20);
        shortcutCollider = syncDoor(shortcutCollider, !progress.shortcut, 137, -24, 4.2);
        arenaCollider = syncDoor(arenaCollider, progress.story < 4, 185, 0, 36);
        backCollider = syncDoor(backCollider, party.bossLive && !party.clear, 190, 0, 36);
        exitCollider = syncDoor(exitCollider, !progress.bossCleared, 228, 0, 36);
        art.mirrorGate.visible = Boolean(gateCollider);
        art.shortcutGate.visible = Boolean(shortcutCollider);
        art.bossGate.visible = Boolean(arenaCollider || backCollider);
        art.bossGate.position.x = backCollider ? 190 : 185;
        art.shutter.visible = Boolean(exitCollider);
        art.endPortal.visible = progress.bossCleared;
        highlights[4].visible = progress.story < 3;
        for (let i = 0; i < 3; i++)
            highlights[6 + i].visible = (progress.records & (1 << i)) === 0;
    }
    function checkpoint(reload = false) {
        const x = progress.story >= 4 ? 181 : progress.story >= 2 ? 116 : PLAYER_START[0];
        const z = 0;
        mover.warp(x, surfaceAt(x, z) ?? 0, z);
        combat.repositionAlly(x, z);
        combat.reset(MAX_HP, reload ? progress.heals : Math.max(2, progress.heals));
        if (progress.bossCleared)
            combat.restoreBossClear();
        party.levelBonus = progress.forged;
        controls.state.yaw = 0;
        cameraRig.cut();
        syncGates();
    }
    function selectInteraction() {
        if (near(...SPOTS.exit, 4.5))
            return 11;
        if (progress.story < 4 && near(...SPOTS.brake, 4.3))
            return 10;
        if (progress.story < 3 && near(...SPOTS.worker))
            return 9;
        if (near(...SPOTS.shortcut))
            return 8;
        if (near(...SPOTS.mirror, 4))
            return 7;
        for (let i = 0; i < SPOTS.records.length; i++) {
            const [x, z] = SPOTS.records[i];
            if (!(progress.records & (1 << i)) && near(x, z, 2.6))
                return 4 + i;
        }
        if (near(...SPOTS.smith, 3.3))
            return 3;
        if (near(...SPOTS.artisan, 4.4))
            return 2;
        if (near(...SPOTS.wind, 2.7))
            return 1;
        return 0;
    }
    function label(i) {
        switch (i) {
            case 1: return '聽取風橋警鐘';
            case 2: return '和陸鉚交談';
            case 3: return smithStart >= 0 ? '敲擊鍛造環' : '在鉚爐強化武器';
            case 4:
            case 5:
            case 6: return '拾取觀測記錄';
            case 7: return progress.story >= 2 ? '和岑曜交談' : '校準子午巨鏡';
            case 8: return '解開外殼檢修路制動';
            case 9: return '解開吊籠，救出工人';
            case 10: return '拉下配重井制動柄';
            case 11: return '啟動第 085 層轉移門';
            default: return '';
        }
    }
    function objectives() {
        if (progress.completed)
            return '星穹鋼鐵之城已攻略';
        if (progress.bossCleared)
            return `前往東側天梯，${label(11)}`;
        if (progress.story === 0)
            return `前往鉚火工棚，${label(2)}`;
        if (progress.story === 1)
            return `越過三衡風橋，${label(7)}`;
        if (progress.story === 2)
            return `沿配重槽前進，${label(9)}`;
        if (progress.story === 3)
            return combat.canAdvance() ? label(10) : '擊敗配重井東側的失控監工';
        return party.bossLive ? '擊敗守層者・星穹鋼鐵帝王' : '穿過配重井，進入鋼冠殿';
    }
    // Where the current objective is, for the floating marker and the menu map.
    function objectiveTarget() {
        const at = (spot, name, dz = 0) => ({ x: spot[0], z: spot[1] + dz, y: surfaceAt(spot[0], spot[1]) ?? 0, name });
        if (progress.completed)
            return null;
        if (progress.bossCleared)
            return at(SPOTS.exit, '第 085 層轉移門');
        if (progress.story === 0)
            return at(SPOTS.artisan, '陸鉚', 1.05);
        if (progress.story === 1)
            return at(SPOTS.mirror, '岑曜・子午巨鏡', 1.05);
        if (progress.story === 2)
            return at(SPOTS.worker, '吊籠工人', 1.05);
        if (progress.story === 3)
            return combat.canAdvance() ? at(SPOTS.brake, '配重井制動柄') : at(SPOTS.brake, '失控監工');
        return party.bossLive ? null : at(SPOTS.arena, '鋼冠殿');
    }
    function menuState() {
        return {
            story: progress.story, records: progress.records, shortcut: progress.shortcut, forged: progress.forged,
            coins: progress.coins, heals: party.heals, bossCleared: progress.bossCleared, completed: progress.completed,
            objective: objectives(), player: mover.at, target: objectiveTarget(),
        };
    }
    // Focus goes back to the game view, so Space dodges instead of pressing a button.
    function refocus() {
        document.activeElement?.blur?.();
        canvas.focus({ preventScroll: true });
    }
    function interact(i) {
        if (!i)
            return;
        sound.effect('chime', 0);
        switch (i) {
            case 1:
                hud.message('兩聲急鐘，風向即將改變。沿橋中央前進，強風時格擋可抵住側風。');
                break;
            case 2:
                if (progress.story === 0) {
                    progress.story = 1;
                    persist();
                }
                hud.message('陸鉚：先讓岑曜把鏡面停在中位，東邊的吊籠才有回程。', 4.3);
                break;
            case 3: {
                if (progress.forged >= 5) {
                    hud.message('鋼刃已強化至 +5。');
                    break;
                }
                if (progress.coins < 40) {
                    hud.message('強化費用 40 Col。');
                    break;
                }
                if (smithStart < 0) {
                    smithStart = gameState.elapsed;
                    hitsAtSmith = 0;
                    smithMiss = false;
                    break;
                }
                const offset = smithNeedle();
                if (offset >= .41 && offset <= .59) {
                    sound.effect('forge', 0);
                    hitsAtSmith++;
                    if (hitsAtSmith === 3) {
                        progress.forged++;
                        progress.coins -= 40;
                        party.levelBonus = progress.forged;
                        smithStart = -1;
                        hud.message(`鋼刃強化 +${progress.forged}`);
                        persist();
                    }
                }
                else {
                    hitsAtSmith = 0;
                    smithMiss = true;
                    hud.message('等指針進入金色區，再敲下一鎚。');
                }
                break;
            }
            case 4:
            case 5:
            case 6: {
                progress.records |= 1 << (i - 4);
                if (progress.records === 7) {
                    progress.coins += 90;
                    hud.message('星圖借據完成 · +90 Col');
                }
                else {
                    const collected = SPOTS.records.filter((_, index) => progress.records & (1 << index)).length;
                    hud.message(`觀測記錄 ${collected}／${SPOTS.records.length}`);
                }
                syncGates();
                persist();
                break;
            }
            case 7:
                if (!progress.story) {
                    hud.message('岑曜：鏡台要先核對陸鉚的橋鎖記錄。');
                    break;
                }
                if (progress.story === 1) {
                    progress.story = 2;
                    party.heals = Math.max(3, party.heals);
                    syncGates();
                    persist();
                    hud.message('岑曜：停車銷已釋放。配重井的路打開了。', 4.3);
                }
                else
                    hud.message(progress.records === 7 ? '岑曜：三個觀測點已校對。橋上每五秒轉一次風。' : '岑曜：記得找齊三張觀測記錄。');
                break;
            case 8:
                if (!progress.shortcut) {
                    progress.shortcut = true;
                    syncGates();
                    persist();
                    hud.message('最後一格 · 檢修棧道捷徑已通');
                }
                break;
            case 9:
                if (progress.story === 2) {
                    progress.story = 3;
                    progress.coins += 60;
                    persist();
                    hud.message('工人已回到平台。' + objectives(), 4.1);
                }
                break;
            case 10:
                if (progress.story < 3 || !combat.canAdvance()) {
                    hud.message(objectives());
                    break;
                }
                if (progress.story === 3) {
                    progress.story = 4;
                    party.heals = 4;
                    party.hp = MAX_HP;
                    syncGates();
                    persist();
                    hud.message('制動解除 · 鋼冠殿開放');
                }
                break;
            case 11:
                if (!progress.bossCleared)
                    break;
                progress.completed = true;
                persist();
                void lastSave.then(() => finish(true));
                break;
        }
    }
    function smithNeedle() { return .5 + .5 * Math.sin((gameState.elapsed - smithStart) * 4.9 - Math.PI / 2); }
    function flipMenu() {
        if (gameState.mode !== 'play' && gameState.mode !== 'menu')
            return;
        if (gameState.mode === 'menu') {
            menu.close();
            gameState.mode = 'play';
            controls.clear();
            refocus();
        }
        else {
            document.exitPointerLock?.();
            controls.clear();
            menu.showModal();
            gameState.mode = 'menu';
            element('journal').textContent = objectives();
            travellerMenu.refresh(menuState());
            travellerMenu.show('quests');
            element('menu-resume').focus({ preventScroll: true });
        }
        sound.effect('chime', 0);
    }
    function finish(won) {
        gameState.mode = won ? 'win' : 'down';
        document.exitPointerLock?.();
        controls.clear();
        result.hidden = false;
        resultTitle.textContent = won ? '鋼冠已破' : '同步中斷';
        resultDetail.textContent = won ? '第 084 層攻略完成。歸零棘輪已收入紀錄，第 085 層階梯已解鎖。' :
            progress.permadeath ? '一命封存已生效。你可以由入口另開一趟旅程。' : '你可以從上個安全位置重整裝備，再挑戰一次。';
        returnButton.textContent = won ? '返回王城' : progress.permadeath ? '返回入口' : '從檢查點重試';
    }
    function zoneAt(x) {
        return ZONES.find(zone => x < (zone.to + 1) * CELL) ?? ZONES[ZONES.length - 1];
    }
    function fixed(dt, input) {
        if (gameState.mode !== 'play')
            return;
        gameState.elapsed += dt;
        const { at } = mover;
        for (const member of crew) {
            member.root.visible = Math.hypot(at.x - member.root.position.x, at.z - member.root.position.z) < 53;
        }
        const interaction = selectInteraction();
        if (input & Action.use) {
            if (interaction)
                interact(interaction);
            else
                hud.message('附近沒有可以互動的對象。跟著橙色菱形標記前往目標。', 1.8);
        }
        hint = label(interaction);
        if (smithStart >= 0 && interaction !== 3) {
            smithStart = -1;
            smithMiss = false;
        }
        if (at.x >= 198 && progress.story >= 4 && !party.clear && !party.bossLive) {
            combat.triggerBoss();
            syncGates();
        }
        const windZone = zoneAt(at.x).type === 'bridge';
        const wind = Math.sin(gameState.elapsed * Math.PI / 2.5);
        const speed = combat.update(at, controls.state.x, controls.state.z, controls.state.yaw, controls.state.sprint, controls.state.guard, input, dt);
        mover.drive(speed.x, speed.z + (windZone && !controls.state.guard ? wind * 1.8 : 0), dt);
        art.tick(gameState.elapsed, at.x, wind, progress.story >= 2);
        ring.tick(gameState.elapsed);
        cityLife.tick(gameState.elapsed, dt, at.x);
        crownHall.tick(gameState.elapsed);
        if (windZone && Math.abs(wind) < .11 && gameState.elapsed - lastWarning > 2.3) {
            lastWarning = gameState.elapsed;
            sound.effect('warning', -.2);
        }
        if ((Math.abs(speed.x) + Math.abs(speed.z)) > 1 && mover.isGrounded()) {
            stepCounter += dt;
            if (stepCounter > .34) {
                sound.effect('footstep', 0);
                stepCounter = 0;
            }
        }
        player.root.position.copy(at);
        pointRig(player, party.heading);
        animateRig(player, gameState.elapsed, Math.min(1, Math.hypot(speed.x, speed.z) / 7), combat.attackPose(), party.guarding ? .10 : 0);
        if (at.y < -28 || party.hp === 0) {
            progress.lives++;
            if (progress.permadeath) {
                persist();
                finish(false);
            }
            else {
                party.hp = 0;
                finish(false);
            }
            return;
        }
        if (gameState.elapsed > nextAutosave) {
            nextAutosave = gameState.elapsed + 16;
            persist();
        }
        tempX = speed.x;
        tempZ = speed.z;
    }
    let accumulator = 0;
    const timer = new THREE.Timer();
    timer.connect(document);
    let input = 0;
    let lastHudAt = 0;
    function frame(timestamp) {
        timer.update(timestamp);
        const elapsed = timer.getDelta();
        const dt = Math.min(elapsed, .05);
        const before = performance.now();
        skyWeather.update(dt, pinTime ?? settings.time, pinWeather ?? settings.weather);
        const pressed = controls.poll();
        if (pressed & Action.menu)
            flipMenu();
        input |= pressed;
        accumulator += dt;
        while (accumulator >= STEP) {
            fixed(STEP, input);
            input = 0;
            accumulator -= STEP;
        }
        const yaw = combat.getTarget() && gameState.mode === 'play' ?
            Math.atan2(combat.getTarget().z - mover.at.z, combat.getTarget().x - mover.at.x) : controls.state.yaw;
        cameraRig.follow(mover.at, yaw, controls.state.pitch, dt, settings.shake ? party.shake : 0, combat.cinematic());
        if (gameState.mode === 'play') {
            guidance.update(objectiveTarget(), mover.at, gameState.elapsed, crew.map((member, i) => ({ x: member.root.position.x, y: member.root.position.y, z: member.root.position.z, name: crewNames[i] })));
        }
        const elapsedMs = timestamp - lastHudAt;
        if (elapsedMs >= 95) {
            lastHudAt = timestamp;
            const zone = zoneAt(mover.at.x);
            const onWindBridge = zone.type === 'bridge';
            const zoneLabel = onWindBridge ? `${zone.name} · 格擋抗側風` : zone.name;
            hud.location(zoneLabel, objectives(), hint, Math.min(1, Math.max(0, mover.at.x / 239)));
            const skyText = skyWeather.label();
            if (skyStatus.textContent !== skyText)
                skyStatus.textContent = skyText;
            hud.stats(party.hp, party.heals, progress.coins, party.combo, party.bossLive && !party.clear ? PHASES[party.phase].name : '', party.bossHp / BOSS_HP, party.stance, party.tell, party.hurt, Boolean(combat.getTarget()));
            sound.mix(onWindBridge, party.bossLive && !party.clear, party.hp < 20);
            sound.rain(skyWeather.state.rain);
        }
        hud.smith(smithStart >= 0 && gameState.mode === 'play', smithNeedle(), hitsAtSmith);
        if (smithMiss && smithNeedle() <= .036)
            smithMiss = false;
        hud.tick(dt);
        vfx.frame();
        updateRigBatches(scene);
        gameState.computeMs = gameState.computeMs * .94 + (performance.now() - before) * .06;
        if (!qaSoftware || gameState.frames % 6 === 0) {
            graphics.render(qaSoftware ? elapsed * 6000 : elapsed * 1000);
        }
        if (dt > 0) {
            gameState.lastMs = gameState.lastMs ? .97 * gameState.lastMs + .03 * elapsed * 1000 : elapsed * 1000;
            gameState.seconds += elapsed;
            gameState.frames++;
        }
    }
    async function enter(continued) {
        if (gameState.mode !== 'cover')
            return;
        gameState.mode = 'login';
        start.disabled = resume.disabled = true;
        sound.start();
        if (!continued) {
            save.reset();
            progress.permadeath = iron.checked;
        }
        if (!storageAvailable)
            hud.message('瀏覽器不允許存檔，這次可繼續單機遊玩。');
        checkpoint(continued);
        player.root.position.copy(mover.at);
        const launch = login.launchLinkStartLogin({
            floorNumber: 84, floorTitle: '星穹鋼鐵之城', floorSubtitle: 'ASTRAL STEEL CITADEL',
            playerId, muted: true,
        });
        try {
            cover.hidden = true;
            const [account] = await Promise.all([launch, renderer.compileAsync(scene, camera)]);
            playerId = account.playerId;
            gameState.mode = 'play';
            element('hud').hidden = false;
            canvas.focus();
            persist();
        }
        catch (error) {
            raise(error);
        }
    }
    function raise(error) {
        gameState.mode = 'error';
        cover.hidden = false;
        start.disabled = resume.disabled = true;
        status.textContent = error instanceof Error ? error.message : String(error);
        status.dataset.error = 'true';
        console.error('Floor 084 could not start', error);
    }
    start.addEventListener('click', () => { void enter(false); }, { signal });
    resume.addEventListener('click', () => { void enter(true); }, { signal });
    returnButton.addEventListener('click', () => {
        const from = gameState.mode;
        result.hidden = true;
        if (from === 'down' && progress.permadeath) {
            cover.hidden = false;
            resume.hidden = true;
            start.disabled = false;
            gameState.mode = 'cover';
            return;
        }
        checkpoint();
        if (from === 'win') {
            mover.warp(14, 0, 0);
            cameraRig.cut();
        }
        gameState.mode = 'play';
        canvas.focus();
    }, { signal });
    element('menu-resume').addEventListener('click', flipMenu, { signal });
    element('menu-save').addEventListener('click', () => { persist(); hud.message('已更新本地存檔'); flipMenu(); }, { signal });
    menu.addEventListener('cancel', event => { event.preventDefault(); flipMenu(); }, { signal });
    audioButton.addEventListener('click', () => {
        const muted = sound.toggle();
        audioButton.textContent = muted ? '靜音' : '聲音';
        audioButton.setAttribute('aria-pressed', String(muted));
    }, { signal });
    window.addEventListener('resize', graphics.resize, { signal });
    // HUD buttons hand focus back to the game view after a click.
    for (const button of element('hud').querySelectorAll('.unit-actions button, #prompt button')) {
        button.addEventListener('click', () => { if (gameState.mode === 'play')
            refocus(); }, { signal });
    }
    function telemetry() {
        return {
            mode: gameState.mode, backend: economical ? 'WebGL2 compatibility' : 'WebGPU',
            frames: gameState.frames, averageFrameMs: gameState.lastMs, gameScriptMs: gameState.computeMs,
            drawCalls: renderer.info.render.drawCalls, triangles: renderer.info.render.triangles,
            textures: renderer.info.memory.textures, hasEnvironmentIBL: Boolean(scene.environment),
            x: mover.at.x, y: mover.at.y, z: mover.at.z, vx: tempX, vz: tempZ, grounded: mover.isGrounded(),
            story: progress.story, records: progress.records, shortcut: progress.shortcut, forged: progress.forged,
            hp: party.hp, bossHp: party.bossHp, phase: party.phase, bossActive: party.bossLive,
            hpFlasks: party.heals, guard: party.guarding, tell: party.tell, parries: party.parries,
            assists: party.assists, strikesHit: party.landed, kills: party.kills, activeTokens: party.activeTokens,
            cleared: progress.bossCleared, completed: progress.completed, hint,
        };
    }
    function auditGroundingRayCasts() {
        const failures = [];
        const points = art.footings.concat([[mover.at.x, mover.at.y, mover.at.z]]);
        for (const [x, y, z] of points) {
            const ray = new RAPIER.Ray({ x, y: y + 2.5, z }, { x: 0, y: -1, z: 0 });
            const toi = physics.ground.castRay(ray, 5.3, true);
            const gap = toi >= 0 ? toi - 2.5 : null;
            if (gap === null || gap > .0301 || gap < -.08)
                failures.push({ x, z, gap });
        }
        return failures;
    }
    const debug = {
        getTelemetry: telemetry, auditGroundingRayCasts,
        ...(qa ? {
            cameraAt(x, z, yaw, pitch = .32) {
                const y = surfaceAt(x, z);
                if (y === null)
                    throw new Error('QA camera must be on the floor grid');
                mover.warp(x, y, z);
                cameraRig.cut();
                controls.state.yaw = yaw;
                controls.state.pitch = pitch;
                combat.repositionAlly(x, z);
            },
            // QA-only: pause the simulation and hold an effect still for a screenshot.
            previewVfx(kind, amount) {
                gameState.mode = 'preview';
                const at = mover.at;
                if (kind === 'crescent')
                    vfx.crescent(at.x, at.y, at.z, controls.state.yaw, amount);
                if (kind === 'shockwave') {
                    vfx.shockwave(at.x + 4, at.y, at.z);
                    vfx.tick(amount * .7);
                }
                if (kind === 'flash')
                    vfx.flash(amount);
            },
        } : {}),
    };
    Object.defineProperty(window, '__QA_RIG__', { value: debug, configurable: true });
    function destroy() {
        life.abort();
        controls.dispose();
        sound.dispose();
        save.dispose();
        renderer.setAnimationLoop(null);
        timer.dispose();
        mover.dispose();
        physics.world.free();
        const seen = new Set();
        scene.traverse(object => {
            if (object instanceof THREE.BatchedMesh)
                object.dispose();
            if (object instanceof THREE.InstancedMesh)
                object.dispose();
            if (object instanceof THREE.Mesh || object instanceof THREE.Points) {
                seen.add(object.geometry);
                if (Array.isArray(object.material))
                    object.material.forEach(m => seen.add(m));
                else
                    seen.add(object.material);
            }
        });
        seen.add(materials.noise);
        for (const resource of seen)
            resource.dispose();
        graphics.dispose();
        delete window.__QA_RIG__;
    }
    window.addEventListener('pagehide', event => { if (!event.persisted)
        destroy(); }, { signal });
    checkpoint(true);
    player.root.position.copy(mover.at);
    cameraRig.follow(mover.at, 0, .32, STEP, 0, 0);
    physics.world.step();
    renderer.setAnimationLoop(frame);
    renderer.domElement.addEventListener('webglcontextlost', event => {
        event.preventDefault();
        raise(new Error('繪圖裝置已中斷，重新整理即可從上次存檔開始。'));
    }, { signal });
    ready.textContent = economical ? 'WebGL2 相容模式' : 'WebGPU';
    gameState.mode = 'cover';
    status.textContent = '離線單機 · 本機存檔';
    start.disabled = false;
    resume.disabled = false;
    resume.hidden = !canLoad || (progress.permadeath && progress.lives > 0);
}
void mount().catch(error => {
    gameState.mode = 'error';
    status.textContent = error instanceof Error ? error.message : String(error);
    status.dataset.error = 'true';
    console.error('Floor 084 could not initialize', error);
});
