import { MAX_HP, seedRandom } from './floor.config.js';
export function element(id) {
    const node = document.getElementById(id);
    if (!node)
        throw new Error(`Missing floor interface element: ${id}`);
    return node;
}
export function createHud() {
    const root = element('hud');
    const health = element('health-fill');
    const healthText = element('health-value');
    const heals = element('crystals');
    const col = element('col');
    const boss = element('boss-hud');
    const phase = element('phase');
    const tell = element('boss-warning');
    const stanceFill = element('stance-fill');
    const duel = element('duel');
    const combo = element('combo');
    const zone = element('location');
    const objective = element('objective');
    const prompt = element('prompt');
    const hint = element('hint-text');
    const progress = element('route-fill');
    const toast = element('toast');
    const vignette = element('vignette');
    const skillText = element('smith-text');
    const notch = element('smith-needle');
    const meter = element('smith-meter');
    const pip = Array.from(boss.querySelectorAll('.boss-track i'));
    const hits = Array.from(root.querySelectorAll('.floating-hit'));
    const lifetime = new Float32Array(hits.length);
    const shifts = new Float32Array(hits.length);
    let hitIndex = 0;
    let toastTime = 0;
    let cached = '';
    function message(text, seconds = 2.5) {
        toast.textContent = text;
        toast.hidden = false;
        toastTime = seconds;
    }
    function damage(amount, foe) {
        hitIndex = (hitIndex + 1) % hits.length;
        const node = hits[hitIndex];
        node.textContent = foe ? String(amount) : `−${amount}`;
        node.dataset.target = foe ? 'foe' : 'player';
        node.hidden = false;
        lifetime[hitIndex] = .8;
        shifts[hitIndex] = (hitIndex % 5 - 2) * 16;
    }
    function location(label, task, interaction, fraction) {
        setText(zone, label);
        setText(objective, task);
        if (cached !== interaction) {
            cached = interaction;
            prompt.hidden = !interaction;
            setText(hint, interaction);
        }
        progress.style.transform = `scaleX(${fraction})`;
    }
    function stats(hp, count, coins, hitChain, phaseText, bossRatio, stagger, warning, injured, locked) {
        health.style.transform = `scaleX(${hp / MAX_HP})`;
        setText(healthText, `${hp} / ${MAX_HP}`);
        setText(heals, String(count));
        setText(col, String(coins));
        setText(combo, hitChain > 1 ? `${hitChain} HIT` : '');
        boss.hidden = !phaseText;
        if (phaseText) {
            setText(phase, phaseText);
            setText(tell, warning);
            for (let i = 0; i < pip.length; i++) {
                pip[i].style.transform = `scaleX(${Math.max(0, Math.min(1, bossRatio * pip.length - i))})`;
            }
            stanceFill.style.transform = `scaleX(${stagger})`;
        }
        vignette.style.opacity = String(Math.max(injured * .25, hp < 20 ? .55 : 0));
        duel.hidden = !locked;
    }
    function smith(open, position, step) {
        meter.hidden = !open;
        if (open) {
            notch.style.transform = `translateX(${position * 220}px)`;
            setText(skillText, `鍛造校準 ${step} / 3`);
        }
    }
    function tick(dt) {
        toastTime -= dt;
        if (toastTime <= 0 && !toast.hidden)
            toast.hidden = true;
        for (let i = 0; i < hits.length; i++) {
            if (lifetime[i] <= 0)
                continue;
            lifetime[i] -= dt;
            hits[i].hidden = lifetime[i] <= 0;
            hits[i].style.transform = `translate3d(${shifts[i]}px,${-66 * (.8 - lifetime[i])}px,0)`;
            hits[i].style.opacity = String(Math.min(1, lifetime[i] * 4));
        }
    }
    return { message, damage, location, stats, smith, tick };
}
function setText(node, value) {
    if (node.textContent !== value)
        node.textContent = value;
}
export function createSound() {
    let context = null;
    let output = null;
    let lowPass = null;
    let ambience = null;
    let wind = null;
    let drone = null;
    let rainBed = null, rainDrops = null;
    const rainSources = [];
    let rainLevel = 0;
    let muted = false;
    const random = seedRandom(845);
    const palette = {
        hit: [139, .25, 'triangle', .30], parry: [660, .26, 'triangle', .34],
        swing: [205, .15, 'triangle', .14], heal: [440, .54, 'sine', .26],
        chime: [565, .58, 'sine', .22], warning: [112, .7, 'triangle', .34],
        forge: [870, .30, 'triangle', .28], footstep: [74, .10, 'triangle', .04],
    };
    function start() {
        if (context || !('AudioContext' in window))
            return;
        const ac = context = new AudioContext();
        output = ac.createGain();
        output.gain.value = .54;
        lowPass = ac.createBiquadFilter();
        lowPass.type = 'lowpass';
        lowPass.frequency.value = 14500;
        lowPass.connect(output).connect(ac.destination);
        const buffer = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate);
        const wave = buffer.getChannelData(0);
        let sample = 0;
        for (let i = 0; i < wave.length; i++) {
            sample = sample * .985 + (random() - .5) * .015;
            wave[i] = sample * 5 * Math.sin(i * Math.PI / wave.length);
        }
        wind = ac.createBufferSource();
        wind.buffer = buffer;
        wind.loop = true;
        ambience = ac.createGain();
        ambience.gain.value = .16;
        const windFilter = ac.createBiquadFilter();
        windFilter.type = 'lowpass';
        windFilter.frequency.value = 1100;
        wind.connect(windFilter).connect(ambience).connect(lowPass);
        wind.start();
        drone = ac.createOscillator();
        drone.type = 'sine';
        drone.frequency.value = 54;
        const bass = ac.createGain();
        bass.gain.value = .026;
        drone.connect(bass).connect(lowPass);
        drone.start();
        startRain(ac, lowPass);
        void ac.resume();
    }
    // Rain, synthesised like the rest of the floor's sound: a filtered noise bed,
    // a loop of scattered drop ticks, and now and then a drop pinging off steel.
    // Silent until the weather sets a level; stereo so it surrounds the player.
    function startRain(ac, into) {
        const seconds = 4, rate = ac.sampleRate, length = rate * seconds;
        const bed = ac.createBuffer(2, length, rate);
        const drops = ac.createBuffer(2, length, rate);
        for (let ch = 0; ch < 2; ch++) {
            const noise = bed.getChannelData(ch);
            for (let i = 0; i < length; i++)
                noise[i] = random() * 2 - 1;
            const tick = drops.getChannelData(ch);
            // ~70 small drops a second, each a few-millisecond decaying click
            for (let n = 0; n < seconds * 70; n++) {
                const at = Math.floor(random() * (length - 800));
                const size = .15 + random() ** 3 * .85, decay = 120 + random() * 260;
                for (let k = 0; k < 600; k++)
                    tick[at + k] += (random() * 2 - 1) * size * Math.exp(-k / decay);
            }
            // a handful of drops on metal: short damped high tones
            for (let n = 0; n < seconds * 2.5; n++) {
                const at = Math.floor(random() * (length - rate * .2));
                const hz = 1900 + random() * 2600, size = .12 + random() * .22;
                for (let k = 0; k < rate * .18; k++)
                    tick[at + k] += Math.sin(2 * Math.PI * hz * k / rate) * size * Math.exp(-k / (rate * .03));
            }
        }
        const loop = (buffer) => {
            const source = ac.createBufferSource();
            source.buffer = buffer;
            source.loop = true;
            rainSources.push(source);
            return source;
        };
        const hiss = ac.createBiquadFilter();
        hiss.type = 'bandpass';
        hiss.frequency.value = 3800;
        hiss.Q.value = .55;
        const body = ac.createBiquadFilter();
        body.type = 'lowpass';
        body.frequency.value = 900;
        rainBed = ac.createGain();
        rainBed.gain.value = 0;
        const bedSource = loop(bed);
        bedSource.connect(hiss).connect(rainBed);
        const rumble = ac.createGain();
        rumble.gain.value = .5;
        bedSource.connect(body).connect(rumble).connect(rainBed);
        rainBed.connect(into);
        const crisp = ac.createBiquadFilter();
        crisp.type = 'highpass';
        crisp.frequency.value = 900;
        rainDrops = ac.createGain();
        rainDrops.gain.value = 0;
        const dropSource = loop(drops);
        dropSource.connect(crisp).connect(rainDrops).connect(into);
        bedSource.start();
        dropSource.start(ac.currentTime + 1.37); // offset so the loops do not line up
    }
    /** 0 dry … 1 heavy rain; eases so weather changes fade in and out. */
    function rain(level) {
        if (!context || !rainBed || !rainDrops)
            return;
        const clamped = Math.min(1, Math.max(0, level));
        if (Math.abs(clamped - rainLevel) < .01)
            return;
        rainLevel = clamped;
        const now = context.currentTime;
        rainBed.gain.setTargetAtTime(clamped * .22, now, 1.2);
        rainDrops.gain.setTargetAtTime(clamped * clamped * .34, now, 1.2);
    }
    function effect(kind, pan) {
        if (!context || !lowPass || muted)
            return;
        const [hz, length, type, volume] = palette[kind];
        const osc = context.createOscillator(), gain = context.createGain(), panner = context.createStereoPanner();
        const now = context.currentTime;
        panner.pan.value = Math.min(1, Math.max(-1, pan));
        osc.type = type;
        osc.frequency.setValueAtTime(hz * (.94 + random() * .12), now);
        osc.frequency.exponentialRampToValueAtTime(Math.max(24, hz * (kind === 'heal' ? 1.7 : .49)), now + length);
        gain.gain.setValueAtTime(.001, now);
        gain.gain.exponentialRampToValueAtTime(volume, now + .015);
        gain.gain.exponentialRampToValueAtTime(.001, now + length);
        osc.connect(gain).connect(panner).connect(lowPass);
        osc.start(now);
        osc.stop(now + length);
        osc.onended = () => { osc.disconnect(); gain.disconnect(); panner.disconnect(); };
    }
    function mix(inWind, atBoss, critical) {
        if (!context || !ambience || !lowPass || !drone)
            return;
        const now = context.currentTime;
        // the wind bed steps back a little under heavy rain
        ambience.gain.setTargetAtTime((inWind ? .61 : atBoss ? .22 : .15) * (1 - rainLevel * .35), now, .23);
        lowPass.frequency.setTargetAtTime(critical ? 420 : 14500, now, .18);
        drone.frequency.setTargetAtTime(atBoss ? 47 : 54, now, .30);
    }
    function toggle() {
        muted = !muted;
        if (context && output)
            output.gain.setTargetAtTime(muted ? 0 : .54, context.currentTime, .06);
        return muted;
    }
    return { start, effect, mix, rain, toggle, dispose() { wind?.stop(); drone?.stop(); for (const s of rainSources)
            s.stop(); void context?.close(); } };
}
const EMPTY = {
    story: 0, records: 0, shortcut: false, forged: 0, coins: 120,
    heals: 4, bossCleared: false, completed: false, lives: 0, permadeath: false,
};
function dbOpen() {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open('sao-floor-084', 1);
        request.onupgradeneeded = () => request.result.createObjectStore('slots');
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}
export function createSave() {
    const progress = { ...EMPTY };
    let db;
    async function load() {
        db = await dbOpen();
        const value = await new Promise((resolve, reject) => {
            const request = db.transaction('slots').objectStore('slots').get('active');
            request.onsuccess = () => {
                const data = request.result;
                if (data?.schema_version !== '1.0' || data?.progression?.current_floor !== 84)
                    return resolve(undefined);
                resolve({
                    story: data.world_flags.f084_story, records: data.world_flags.f084_records,
                    shortcut: data.world_flags.f084_shortcut, forged: data.world_flags.f084_forged,
                    coins: data.player.col, heals: data.inventory.crystals.healing,
                    bossCleared: data.progression.cleared_bosses.includes(84),
                    completed: data.world_flags.f084_completed, lives: data.world_flags.f084_lives,
                    permadeath: data.world_flags.f084_permadeath,
                });
            };
            request.onerror = () => reject(request.error);
        });
        if (!value)
            return false;
        Object.assign(progress, value);
        return true;
    }
    function write(hp, handle, hits) {
        const data = {
            schema_version: '1.0', saved_at_iso: new Date().toISOString(),
            player: { handle, level: progress.bossCleared ? 108 : 105, exp: Math.max(0, hits) * 15,
                hp, hp_max: MAX_HP, col: progress.coins, cursor_color: 'Green',
                skill_slots: [{ skill_id: 'f084-steel-strike', proficiency: Math.min(1000, Math.max(0, hits)) }] },
            progression: { current_floor: 84, unlocked_floors: progress.completed ? [84, 85] : [84],
                cleared_bosses: progress.bossCleared ? [84] : [],
                last_attack_bonuses: progress.bossCleared ? ['f084-zero-ratchet'] : [] },
            inventory: { equipped: { main_hand: 'f084-steel-sword' },
                items: [{ item_id: 'f084-steel-sword', qty: 1, enhance_level: progress.forged }],
                crystals: { healing: progress.heals } },
            world_flags: { f084_story: progress.story, f084_records: progress.records,
                f084_shortcut: progress.shortcut, f084_forged: progress.forged, f084_completed: progress.completed,
                f084_lives: progress.lives, f084_permadeath: progress.permadeath },
        };
        return new Promise((resolve, reject) => {
            if (!db)
                return resolve();
            const tx = db.transaction('slots', 'readwrite');
            tx.objectStore('slots').put(data, 'active');
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error);
            tx.onabort = () => reject(tx.error);
        });
    }
    return { progress, load, write, reset() { Object.assign(progress, EMPTY); }, dispose: () => db?.close() };
}
