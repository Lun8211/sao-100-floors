// AI-assisted original floor implementation for @Angus20030.
import * as THREE from 'three/webgpu';
import { Action } from './controls-camera.js';
import { BOSS_HP, MAX_HP, OUTER_RING_SAFE_RADIUS, PALETTE, PHASES, seedRandom } from './floor.config.js';
import { surfaceAt } from './topology.js';
import { animateRig, createRig, pointRig } from './kitbash-zones.js';
const LIGHT = { windup: .14, strike: .13, recover: .23, damage: 24, motion: 4.1 };
const HEAVY = { windup: .32, strike: .17, recover: .43, damage: 47, motion: 5.9 };
const MAX_SPARKS = 160;
const ARMOR_BONUS = .08;
export function createCombat(scene, material, events, vfx) {
    function createHostile(x, z, hp, kind) {
        const rig = createRig(scene, material, kind);
        rig.root.position.set(x, surfaceAt(x, z) ?? 0, z);
        return { rig, x, z, homeX: x, homeZ: z, hp, max: hp, heading: Math.PI, radius: kind === 'boss' ? 1.43 : .50,
            stage: 'idle', time: 0, angle: Math.PI, pace: 0, boss: kind === 'boss' };
    }
    const mobs = [
        createHostile(78, -2, 65, 'beast'), createHostile(89, 3.1, 66, 'beast'),
        createHostile(99, -2.5, 80, 'guard'), createHostile(148, 4, 77, 'guard'),
        createHostile(165, -4.2, 97, 'guard'), createHostile(176, 4, 110, 'guard'),
    ];
    const boss = createHostile(212, 0, BOSS_HP, 'boss');
    const ally = createRig(scene, material, 'ally');
    ally.root.position.set(9, .02, -2);
    const party = { hp: MAX_HP, heals: 4, heading: 0, stance: 0, bossHp: BOSS_HP, phase: 0,
        bossLive: false, clear: false, guarding: false, shake: 0, hurt: 0, levelBonus: 0, combo: 0,
        tell: '', activeTokens: 0, parries: 0, assists: 0, landed: 0, kills: 0 };
    const sparkGeo = new THREE.BoxGeometry(.068, .068, .21);
    // additive hot-copper streaks, stretched along their velocity in playParticles
    const sparkMaterial = new THREE.MeshBasicNodeMaterial({ color: 0xffc98a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const sparks = new THREE.InstancedMesh(sparkGeo, sparkMaterial, MAX_SPARKS);
    sparks.frustumCulled = false;
    sparks.count = 0;
    scene.add(sparks);
    const frame = new THREE.Object3D();
    const random = seedRandom(84126);
    const px = new Float32Array(MAX_SPARKS), py = new Float32Array(MAX_SPARKS), pz = new Float32Array(MAX_SPARKS);
    const dx = new Float32Array(MAX_SPARKS), dy = new Float32Array(MAX_SPARKS), dz = new Float32Array(MAX_SPARKS);
    const life = new Float32Array(MAX_SPARKS);
    let sparkNext = 0;
    const warn = new THREE.Mesh(new THREE.RingGeometry(.86, 1, 54), new THREE.MeshBasicMaterial({
        color: PALETTE.red, side: THREE.DoubleSide, transparent: true, opacity: .72, depthWrite: false,
    }));
    warn.rotation.x = -Math.PI / 2;
    warn.visible = false;
    scene.add(warn);
    // The warning uses the same minimum and maximum radii as the hit check.
    const outerRing = new THREE.Group();
    outerRing.rotation.x = -Math.PI / 2;
    outerRing.visible = false;
    const safeRimOuter = OUTER_RING_SAFE_RADIUS + .17;
    outerRing.add(new THREE.Mesh(new THREE.RingGeometry(safeRimOuter, PHASES[1].reach, 64), new THREE.MeshBasicMaterial({ color: PALETTE.red, side: THREE.DoubleSide, transparent: true, opacity: .26, depthWrite: false })), new THREE.Mesh(new THREE.RingGeometry(OUTER_RING_SAFE_RADIUS, safeRimOuter, 64), new THREE.MeshBasicMaterial({ color: PALETTE.gold, side: THREE.DoubleSide, transparent: true, opacity: .94, depthWrite: false })));
    scene.add(outerRing);
    const lane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({
        color: PALETTE.red, side: THREE.DoubleSide, transparent: true, opacity: .21, depthWrite: false,
    }));
    const laneGroup = new THREE.Group();
    lane.rotation.x = -Math.PI / 2;
    laneGroup.add(lane);
    laneGroup.visible = false;
    scene.add(laneGroup);
    const slash = new THREE.Mesh(new THREE.TorusGeometry(1.2, .035, 6, 22, Math.PI * .8), new THREE.MeshBasicMaterial({ color: PALETTE.cyan, transparent: true, opacity: .68, depthWrite: false }));
    slash.rotation.x = Math.PI / 2;
    slash.visible = false;
    scene.add(slash);
    let elapsed = 0, guardAge = 1, iframe = 0, dodgeTime = 0, dodgeCooldown = 0, boost = 0, hitstop = 0;
    let strike = 0, buffer = 0, bufferTime = 0, swingTime = 0, didHit = false, chainExpiry = 0;
    let allyNearX = 9, allyNearZ = -2;
    let startTime = 0;
    let lockTarget;
    const velocity = { x: 0, z: 0 };
    // `toward` biases the spray along the cut (away from the swordsman); NaN sprays all round
    function burst(x, y, z, amount, toward = NaN) {
        for (let i = 0; i < amount; i++) {
            const index = sparkNext++ % MAX_SPARKS;
            const angle = Number.isNaN(toward) || i % 3 === 0 ? random() * Math.PI * 2 : toward + (random() - .5) * 1.5;
            const magnitude = 1 + random() * 8;
            px[index] = x;
            py[index] = y;
            pz[index] = z;
            dx[index] = Math.cos(angle) * magnitude;
            dz[index] = Math.sin(angle) * magnitude;
            dy[index] = 1 + random() * 6;
            life[index] = .18 + random() * .62;
        }
    }
    function playParticles(dt) {
        let written = 0;
        for (let i = 0; i < MAX_SPARKS; i++) {
            if (life[i] <= 0)
                continue;
            life[i] -= dt;
            px[i] += dx[i] * dt;
            pz[i] += dz[i] * dt;
            py[i] += dy[i] * dt;
            dy[i] -= 16.5 * dt;
            const floor = surfaceAt(px[i], pz[i]);
            if (floor !== null && py[i] < floor) {
                py[i] = floor + .01;
                dy[i] *= -.27;
            }
            frame.position.set(px[i], py[i], pz[i]);
            frame.rotation.set(dy[i] * .13, Math.atan2(dx[i], dz[i]), 0);
            const fade = Math.min(1, life[i] * 7);
            frame.scale.set(fade, fade, fade * (1 + Math.hypot(dx[i], dy[i], dz[i]) * .28));
            frame.updateMatrix();
            sparks.setMatrixAt(written++, frame.matrix);
        }
        sparks.count = written;
        if (written)
            sparks.instanceMatrix.needsUpdate = true;
    }
    function nearest(p, radius) {
        let result;
        let best = radius * radius;
        if (party.bossLive && boss.hp > 0) {
            const d = (p.x - boss.x) ** 2 + (p.z - boss.z) ** 2;
            if (d <= best) {
                result = boss;
                best = d;
            }
        }
        for (const mob of mobs) {
            if (!mob.hp)
                continue;
            const d = (p.x - mob.x) ** 2 + (p.z - mob.z) ** 2;
            if (d < best) {
                result = mob;
                best = d;
            }
        }
        return result;
    }
    function hurtHostile(hostile, damage, stagger = false) {
        const boundary = hostile.boss ? 400 - party.phase * 100 : 0;
        hostile.hp = Math.max(boundary, hostile.hp - damage);
        if (hostile.boss) {
            party.bossHp = hostile.hp;
            if (hostile.hp === boundary && party.phase < PHASES.length - 1) {
                party.phase++;
                hostile.stage = 'idle';
                hostile.time = .58;
                party.tell = PHASES[party.phase].name;
                events.effect('warning', hostile.x, hostile.z);
            }
            if (stagger) {
                party.stance = Math.min(1, party.stance + .36);
                if (party.stance >= .995) {
                    hostile.stage = 'recovery';
                    hostile.time = 2.55;
                    party.stance = 0;
                    events.message('架勢崩解 · Q 切入連攜');
                }
            }
        }
        if (!hostile.hp) {
            hostile.rig.root.visible = false;
            burst(hostile.x, hostile.rig.root.position.y + 1.23, hostile.z, hostile.boss ? 160 : 38);
            if (hostile.boss) {
                party.clear = true;
                party.tell = '';
                warn.visible = laneGroup.visible = outerRing.visible = false;
            }
            else {
                party.kills++;
            }
            events.defeated(hostile.boss);
        }
    }
    function damagePlayer(amount, from, p) {
        if (iframe > 0 || p.x < 41)
            return;
        const facing = Math.cos(party.heading) * (from.x - p.x) + Math.sin(party.heading) * (from.z - p.z);
        if (party.guarding && facing > -.15) {
            if (guardAge < .235) {
                iframe = .42;
                hitstop = .054;
                party.shake = .14;
                party.parries++;
                events.effect('parry', p.x, p.z);
                events.message('完美彈反 · 敵人破綻');
                from.stage = 'recovery';
                from.time = Math.max(from.time, 1.32);
                hurtHostile(from, from.boss ? 14 : 18, true);
                burst(p.x, p.y + 1.04, p.z, 139);
                return;
            }
            amount = Math.ceil(amount * .27);
            events.effect('parry', p.x, p.z);
        }
        iframe = .39;
        party.hurt = .65;
        party.shake = .13;
        party.hp = Math.max(0, party.hp - amount);
        events.damage(amount, false);
    }
    function ai(mob, p, dt, permit) {
        if (mob.hp <= 0)
            return;
        const deltaX = p.x - mob.x, deltaZ = p.z - mob.z;
        const dist = Math.hypot(deltaX, deltaZ);
        mob.rig.root.visible = dist < 56;
        const config = PHASES[party.phase];
        mob.time -= dt;
        mob.pace = 0;
        if (mob.stage === 'idle' && dist < (mob.boss ? 26 : 12) && p.x >= 48) {
            mob.heading = Math.atan2(deltaZ, deltaX);
            const striking = mob.boss ? (party.phase >= 2 ? 7 : 4.9) : 2.05;
            if (dist > striking) {
                const speed = mob.boss ? 2.6 : 2.93;
                const nx = mob.x + deltaX / dist * speed * dt;
                const nz = mob.z + deltaZ / dist * speed * dt;
                const allowed = mob.boss ? nx > 186 && nx < 225 && Math.abs(nz) < 22 :
                    Math.abs(nx - mob.homeX) < 10 && Math.abs(nz - mob.homeZ) < 7;
                if (allowed && surfaceAt(nx, nz) !== null) {
                    mob.x = nx;
                    mob.z = nz;
                    mob.pace = .72;
                }
            }
            else if (permit && mob.time <= 0) {
                mob.stage = 'windup';
                mob.time = mob.boss ? config.windup : .69;
                mob.angle = mob.heading;
                if (mob.boss) {
                    party.tell = config.warning;
                    events.effect('warning', mob.x, mob.z);
                }
            }
        }
        else if (mob.stage === 'windup' && mob.time <= 0) {
            const horizontal = Math.cos(mob.angle) * deltaX + Math.sin(mob.angle) * deltaZ;
            const lateral = Math.abs(-Math.sin(mob.angle) * deltaX + Math.cos(mob.angle) * deltaZ);
            let hit = dist < (mob.boss ? config.reach : 3) && horizontal > -.65;
            if (mob.boss && party.phase === 1)
                hit = dist > OUTER_RING_SAFE_RADIUS && dist < config.reach;
            if (mob.boss && (party.phase === 2 || party.phase === 4))
                hit = horizontal > 0 && horizontal < config.reach && lateral < 1.75;
            mob.stage = 'recovery';
            mob.time = mob.boss ? config.recovery : .95;
            if (hit)
                damagePlayer(mob.boss ? config.damage : 11, mob, p);
            // 歸零: the charge lands with a ground shockwave (visual only, the hit test above is unchanged)
            if (mob.boss && party.phase === PHASES.length - 1)
                vfx?.shockwave(mob.x, surfaceAt(mob.x, mob.z) ?? p.y, mob.z);
            if (mob.boss) {
                party.tell = '破綻 · 可用 Q 切入';
                party.shake = Math.max(party.shake, .07);
            }
        }
        else if (mob.stage === 'recovery' && mob.time <= 0) {
            mob.stage = 'idle';
            mob.time = mob.boss ? .52 : .42;
            if (mob.boss)
                party.tell = '';
        }
        const y = surfaceAt(mob.x, mob.z) ?? 0;
        mob.rig.root.position.set(mob.x, y, mob.z);
        pointRig(mob.rig, mob.heading);
        animateRig(mob.rig, elapsed, mob.pace, mob.stage === 'windup' ? .28 : mob.stage === 'recovery' ? .56 : 0, mob.stage === 'windup' ? -.13 : 0);
    }
    function triggerBoss() {
        if (party.bossLive || party.clear)
            return;
        party.bossLive = true;
        startTime = 2.5;
        boss.time = .85;
        party.tell = '鋼冠殿封鎖 · 準備迎戰';
        events.effect('warning', boss.x, boss.z);
    }
    function reset(hp, heals) {
        party.hp = hp;
        party.heals = heals;
        iframe = 1;
        party.hurt = 0;
        party.shake = 0;
        party.combo = 0;
        party.stance = 0;
        party.tell = '';
        party.guarding = false;
        strike = buffer = dodgeTime = boost = 0;
        lockTarget = undefined;
        if (party.bossLive && !party.clear) {
            boss.hp = BOSS_HP;
            boss.x = boss.homeX;
            boss.z = boss.homeZ;
            boss.stage = 'idle';
            party.bossHp = BOSS_HP;
            party.phase = 0;
            party.bossLive = false;
        }
        for (const mob of mobs) {
            if (!mob.hp)
                continue;
            mob.x = mob.homeX;
            mob.z = mob.homeZ;
            mob.time = .7;
            mob.stage = 'idle';
        }
    }
    function restoreBossClear() {
        party.clear = true;
        party.bossHp = 0;
        boss.hp = 0;
        boss.rig.root.visible = false;
    }
    function update(p, motionX, motionZ, yaw, sprint, guarding, input, dt) {
        elapsed += dt;
        playParticles(dt);
        startTime = Math.max(0, startTime - dt);
        iframe -= dt;
        dodgeTime -= dt;
        dodgeCooldown -= dt;
        boost -= dt;
        chainExpiry -= dt;
        if (chainExpiry <= 0)
            party.combo = 0;
        party.hurt = Math.max(0, party.hurt - dt);
        party.shake *= Math.exp(-dt * 9);
        if (guarding && !party.guarding)
            guardAge = 0;
        else
            guardAge += dt;
        party.guarding = guarding;
        const inputLength = Math.hypot(motionX, motionZ);
        if (inputLength > .1 && strike === 0 && dodgeTime <= 0)
            party.heading = Math.atan2(motionZ, motionX);
        if (input & Action.lock)
            lockTarget = lockTarget ? undefined : nearest(p, 19);
        if (lockTarget && (!lockTarget.hp || Math.hypot(lockTarget.x - p.x, lockTarget.z - p.z) > 24))
            lockTarget = undefined;
        if (lockTarget && strike === 0 && dodgeTime <= 0)
            party.heading = Math.atan2(lockTarget.z - p.z, lockTarget.x - p.x);
        if (guarding && inputLength <= .1 && !lockTarget && strike === 0) {
            const contact = nearest(p, 7);
            if (contact)
                party.heading = Math.atan2(contact.z - p.z, contact.x - p.x);
        }
        if ((input & Action.heal) && party.heals > 0 && party.hp < MAX_HP) {
            party.hp = Math.min(MAX_HP, party.hp + 45);
            party.heals--;
            events.effect('heal', p.x, p.z);
            events.message('回復結晶 · +45 HP');
        }
        if ((input & Action.dodge) && dodgeCooldown <= 0 && startTime <= 0) {
            dodgeTime = .30;
            dodgeCooldown = .52;
            iframe = .33;
            strike = 0;
            party.heading = inputLength > .1 ? Math.atan2(motionZ, motionX) : yaw;
        }
        const strikeInput = input & (Action.light | Action.heavy);
        if (strikeInput) {
            buffer = strikeInput & Action.heavy ? Action.heavy : Action.light;
            bufferTime = .12;
        }
        if (buffer && strike === 0 && dodgeTime <= 0 && startTime <= 0) {
            strike = buffer;
            buffer = 0;
            swingTime = 0;
            didHit = false;
            const target = lockTarget ?? nearest(p, 7);
            if (target)
                party.heading = Math.atan2(target.z - p.z, target.x - p.x);
            events.effect('swing', p.x, p.z);
        }
        bufferTime -= dt;
        if (bufferTime <= 0)
            buffer = 0;
        const style = strike === Action.heavy ? HEAVY : LIGHT;
        let swing = false;
        if (hitstop > 0)
            hitstop -= dt;
        else if (strike) {
            swingTime += dt;
            swing = swingTime >= style.windup && swingTime <= style.windup + style.strike;
            if (swing && !didHit) {
                const target = lockTarget ?? nearest(p, 3);
                if (target) {
                    const diffX = target.x - p.x, diffZ = target.z - p.z;
                    const range = 1.15 + target.radius + .9;
                    if (Math.hypot(diffX, diffZ) < range && diffX * Math.cos(party.heading) + diffZ * Math.sin(party.heading) > -.15) {
                        // a slightly longer freeze on contact than before (.058/.031 s), so hits read
                        didHit = true;
                        hitstop = strike === Action.heavy ? .08 : .038;
                        events.impact?.(strike === Action.heavy);
                        party.shake = strike === Action.heavy ? .105 : .055;
                        const exposed = target.stage === 'recovery' ? 1.28 : 1;
                        const damage = Math.round(style.damage * (1 + party.levelBonus * ARMOR_BONUS) * exposed * (boost > 0 ? 1.35 : 1));
                        hurtHostile(target, damage, strike === Action.heavy);
                        party.combo++;
                        party.landed++;
                        chainExpiry = 3;
                        burst(target.x, p.y + 1.06, target.z, strike === Action.heavy ? 65 : 27, party.heading);
                        events.effect('hit', target.x, target.z);
                        events.damage(damage, true);
                    }
                }
            }
            if (swingTime >= style.windup + style.strike + style.recover)
                strike = 0;
        }
        if ((input & Action.assist) && boost <= -.8) {
            const target = lockTarget ?? nearest(p, 7);
            if (target?.stage === 'recovery' && target.hp > 0) {
                boost = 2.5;
                party.assists++;
                allyNearX = target.x - .8;
                allyNearZ = target.z + 1.5;
                hurtHostile(target, target.boss ? 38 : 50, true);
                target.time = Math.max(target.time, 1.8);
                burst(target.x, p.y + 1.12, target.z, 82);
                events.effect('parry', target.x, target.z);
                events.message('SWITCH! · 側翼增傷');
            }
            else
                events.message('敵人收招時可發動 Switch!');
        }
        let tokens = 0;
        for (const mob of mobs)
            if (mob.stage === 'windup' && mob.hp > 0)
                tokens++;
        for (const mob of mobs) {
            const old = mob.stage;
            ai(mob, p, dt, tokens < 2);
            if (old !== mob.stage) {
                if (old === 'windup')
                    tokens--;
                if (mob.stage === 'windup')
                    tokens++;
            }
        }
        party.activeTokens = Math.max(0, tokens);
        if (party.bossLive && !party.clear) {
            if (startTime <= 0)
                ai(boss, p, dt, true);
        }
        const bossWarn = party.bossLive && !party.clear && boss.stage === 'windup';
        laneGroup.visible = bossWarn && (party.phase === 2 || party.phase === 4);
        if (laneGroup.visible) {
            const range = PHASES[party.phase].reach;
            laneGroup.position.set(boss.x, boss.rig.root.position.y + .035, boss.z);
            laneGroup.rotation.y = -boss.angle;
            lane.position.x = range / 2;
            lane.scale.set(range, 3.5, 1);
        }
        outerRing.visible = bossWarn && party.phase === 1;
        if (outerRing.visible) {
            outerRing.position.set(boss.x, boss.rig.root.position.y + .047, boss.z);
        }
        warn.visible = bossWarn && !laneGroup.visible;
        if (warn.visible) {
            warn.position.set(boss.x, boss.rig.root.position.y + .035, boss.z);
            warn.scale.setScalar(PHASES[party.phase].reach);
        }
        // Two and a half metres to the side and behind, so the two swords never cross.
        const allyX = p.x - Math.cos(yaw) * 2.3 + Math.sin(yaw) * 2.5;
        const allyZ = p.z - Math.sin(yaw) * 2.3 - Math.cos(yaw) * 2.5;
        allyNearX += (allyX - allyNearX) * dt * (boost > 1.6 ? 1 : 5);
        allyNearZ += (allyZ - allyNearZ) * dt * (boost > 1.6 ? 1 : 5);
        const allyFloor = surfaceAt(allyNearX, allyNearZ);
        ally.root.visible = allyFloor !== null;
        ally.root.position.set(allyNearX, allyFloor ?? p.y, allyNearZ);
        pointRig(ally, party.heading);
        // The companion mirrors the player's guard and swings (heavy ones with a
        // visible wind-up); this is animation only, hits and timing are unchanged.
        const allyAction = boost > 1.65 ? .55 : strike ? Math.min(.999, swingTime / (strike === Action.heavy ? .92 : .5)) : 0;
        animateRig(ally, elapsed, inputLength, allyAction, 0, { guard: party.guarding, heavy: strike === Action.heavy && boost <= 1.65 });
        const heavyActive = strike === Action.heavy && !party.guarding && p.x >= 41 &&
            swingTime >= HEAVY.windup - .03 && swingTime <= HEAVY.windup + HEAVY.strike + .16;
        vfx?.crescent(p.x, p.y, p.z, party.heading, heavyActive ? (swingTime - HEAVY.windup + .03) / (HEAVY.strike + .19) : null);
        vfx?.tick(dt);
        slash.visible = swing && !party.guarding && p.x >= 41 && strike !== Action.heavy;
        if (slash.visible) {
            slash.position.set(p.x + Math.cos(party.heading) * 1.05, p.y + 1.04, p.z + Math.sin(party.heading) * 1.05);
            slash.rotation.z = party.heading + swingTime * 6;
        }
        let speed = guarding ? 2.1 : sprint ? 10 : 6.3;
        if (p.x < 41 && strike)
            speed *= .3;
        velocity.x = startTime > 0 ? 0 : motionX * speed;
        velocity.z = startTime > 0 ? 0 : motionZ * speed;
        if (startTime <= 0 && (dodgeTime > 0 || swing)) {
            const impulse = dodgeTime > 0 ? 14 : style.motion;
            velocity.x += Math.cos(party.heading) * impulse;
            velocity.z += Math.sin(party.heading) * impulse;
        }
        return velocity;
    }
    const canAdvance = () => !mobs[5].hp;
    return { party, update, triggerBoss, reset, restoreBossClear, canAdvance,
        attackPose: () => strike ? Math.min(.999, swingTime / (strike === Action.heavy ? .92 : .5)) : 0,
        cinematic: () => startTime / 2.5,
        repositionAlly(x, z) { allyNearX = x - 1; allyNearZ = z - 1; },
        getTarget: () => lockTarget?.rig.root.position };
}
