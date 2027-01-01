// 團長登場（floors/floor-093/boss.md §2）：替樹根裡的沉睡者拂去肩上的霜 → 起身轉向玩家、花瓣在背後收攏成翼、光環亮起 → 回到庭院中央。
// 這趟遊玩第一次進庭院才會播（world.metCaptain），任何操作都能跳過。規則不變：她在規則裡一直站在庭院中央，這裡只改畫面。
import * as THREE from 'three';
import { quality } from '../core/env.mjs';
import { createSleeper } from '../models/sleeper.mjs';
import { smooth, sin, cos, PI, max, min, hypot, mix } from '../core/math.mjs';
export const AT = { tree: 1.3, tend: 4.1, rise: 6, end: 7.8 }; // 每一段在第幾秒結束
// burst：court.mjs 做飛散花瓣的函式
export function createOpening({ env, root, cap, camera, hud, sfx, sound, flash, t, burst, wings, fade }) {
  let breath = 0; // 沉睡者呼吸到第幾秒：跟著遊戲的時間走，選單開著就停
  const S = { on: false, brushed: -1, spoke: false, rose: false },
    eye = new THREE.Vector3(),
    aim = new THREE.Vector3();
  const frost = burst(
    90,
    'gl_FragColor = vec4(mix(vec3(.3, .37, .46), vec3(.62, .5, .57), vR), .85 * smoothstep(0., .06, vK) * smoothstep(1.3, .6, vK));',
    'vec3 c = vec3((aR.x - .5) * .3, (aR.y - .3) * .12, (aR.w - .5) * .22); c += vec3((aR.w - .5) * .7, .25 * (1. - t * 2.2) * aR.y - .1, (aR.x - .5) * .6) * t; c.y -= .9 * t * t;',
    0.3,
  );
  // 這一幕的沉睡者放在兩位遠景沉睡者的中間，場地外側的根壁前
  const A = 2.545,
    R0 = 36.55,
    nook = { a: A, x: sin(A) * R0, z: cos(A) * R0 },
    sleeper = createSleeper({ env, low: quality.low });
  sleeper.root.position.set(nook.x, 0, nook.z);
  sleeper.root.rotation.y = A + PI;
  root.add(sleeper.root);
  // 離沉睡者 r 公尺（往庭院中央）、左右偏 side
  const at = (r, side, y, v) => {
    const { a } = nook,
      R = hypot(nook.x, nook.z) - r;
    return v.set(sin(a) * R + cos(a) * side, y, cos(a) * R - sin(a) * side);
  };
  return {
    get on() {
      return S.on;
    },
    start(b) {
      S.on = true;
      S.brushed = -1;
      S.spoke = S.rose = false;
      sleeper.brush(0);
      b.dur = AT.end;
      b.tend = true;
      sound?.intensity(0.3, 0);
      document.body.classList.add('film');
    },
    stop(b) {
      if (!S.on) return;
      S.on = false;
      b.tend = false;
      b.dur = min(b.dur, b.t + 0.7);
      frost.visible = wings.visible = false;
      wings.userData.t = 9;
      cap.wings.grow?.(1); // 中途略過也要開滿
      sound?.intensity(1, 900);
      document.body.classList.remove('film');
      fade(0, 1);
      if (!S.spoke) hud.say(t('say.intro'), '', 2.4);
    },
    // 在庭院更新完之後呼叫：把她搬到根壁前，換鏡頭
    update(dt, b) {
      breath += dt;
      sleeper.breathe(breath);
      if (!S.on) return;
      const k = b.t;
      if (b.state !== 'intro' || k >= AT.end - 0.05) return this.stop(b);
      const near = k > AT.tree && k < AT.rise,
        dark = Math.abs(k - AT.tree) < 0.16 || Math.abs(k - AT.rise) < 0.16;
      fade(dark ? 1 : 0, dt * 5);
      if (k > AT.rise) {
        if (b.tend) {
          b.tend = false;
          frost.visible = wings.visible = false;
          wings.userData.t = 9;
          cap.wings.grow?.(1);
          sound?.intensity(1, 1400);
          document.body.classList.remove('film');
        }
        return;
      }
      if (!near) return;
      const up = smooth((k - AT.tend) / 0.9),
        turn = smooth((k - AT.tend - 0.15) / 1),
        lit = mix(0.1, 1.12, smooth((k - AT.tend - 0.7) / 0.7)),
        r = cap.root;
      at(mix(0.86, 1.02, up), 0.06, 0, r.position);
      r.rotation.y = nook.a + PI * turn;
      r.updateMatrixWorld(true);
      cap.update(0, { phase: 1, lit: flash.calm ? min(lit, 1) : lit });
      cap.wings.feathers.visible = cap.wings.twigs.visible = k > AT.tend + 0.55;
      cap.wings.grow?.(smooth((k - AT.tend - 0.55) / 1.1));
      cap.S.px = b.x;
      cap.S.pz = b.z; // 規則裡她沒有移動，速度要歸零，不然腳會走路
      const n = Math.floor((k - AT.tree) / 0.95);
      if (k < AT.tend - 0.35 && n !== S.brushed) {
        S.brushed = n;
        at(0.1, 0.2, 0.9, frost.material.uniforms.uO.value);
        frost.userData.t = 0;
        frost.visible = true;
        sfx('petal', { gain: 0.3, rate: 1.25 });
      }
      sleeper.brush(smooth((k - AT.tree) / 2.6));
      if (frost.visible) {
        frost.userData.t += dt;
        frost.material.uniforms.uT.value = frost.userData.t;
      }
      // 花瓣往回收：飛散的動畫倒著播
      wings.visible = k > AT.tend + 0.1 && k < AT.tend + 1.25;
      if (wings.visible) {
        const u = wings.material.uniforms;
        u.uO.value.set(r.position.x, 0, r.position.z);
        u.uF.value = r.rotation.y;
        u.uT.value = max(0.02, (AT.tend + 1.25 - k) * 1.5);
      }
      if (k > AT.tend + 0.2 && !S.rose) {
        S.rose = true;
        sfx('wing', { gain: 0.45, rate: 0.85 });
      }
      if (k > AT.tend + 0.85 && !S.spoke) {
        S.spoke = true;
        sfx(b.honour ? 'salute' : 'glint', { gain: 0.5 });
        hud.say(t('say.intro'), '', 2.8);
      }
      const tall = camera.aspect < 1,
        q = k < AT.tend ? smooth((k - AT.tree) / (AT.tend - AT.tree)) : 0,
        w = smooth((k - AT.tend) / 1.2);
      if (k < AT.tend) {
        at(mix(2.05, 1.6, q) * (tall ? 1.25 : 1), mix(1.8, 1.4, q) * (tall ? 0.85 : 1), 1.1, eye);
        at(0.42, 0.06, 0.8, aim);
      } else {
        at(mix(2.3, 3.5, w) * (tall ? 1.15 : 1), mix(1.5, 0.75, w), mix(1.12, 1.32, w), eye);
        at(0.8, 0.02, mix(0.8, 1.2, w), aim);
      }
      camera.position.copy(eye);
      camera.lookAt(aim);
      camera.updateMatrixWorld();
    },
    dispose() {
      document.body.classList.remove('film');
      sleeper.dispose();
    },
  };
}
