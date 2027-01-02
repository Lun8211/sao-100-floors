// 天空全景（等距長方 2:1）與兩圈遠景岩嶺（4:1 透明、水平平鋪兩次）。桌機 2048、手機 1024。
import * as T from '../floor-041/three.module.min.js';
import { picture } from './files.js';

export function buildSky(lowSpec) {
  const res = lowSpec ? 1024 : 2048, CLEAR = 'rgba(0,0,0,0)';
  // 圖還沒到或下載不到時的底色：天空是上下漸層，遠山先不畫
  const stand = { 'sky-day': ['#3f86c8', '#a9d3ec', '#dcebe6'], 'sky-night': ['#0a1330', '#1c2c55', '#33466e'] };
  const tex = (name, wrap) => {
    const t = picture(T, `./textures/${name}-${res}.webp`, stand[name] ?? [CLEAR, CLEAR], { again: /^sky/.test(name) }); t.anisotropy = 4;
    if (/^sky/.test(name)) { t.generateMipmaps = false; t.minFilter = T.LinearFilter; } // 天空一直是放大著看，用不到縮小版
    if (wrap) { t.wrapS = T.RepeatWrapping; t.repeat.set(2, 1); }
    return t;
  };
  const maps = { day: tex('sky-day'), night: tex('sky-night') };
  const mat = new T.MeshBasicMaterial({ map: maps.day, side: T.BackSide, fog: false, depthWrite: false });
  const sky = new T.Mesh(new T.SphereGeometry(650, lowSpec ? 24 : 32, lowSpec ? 10 : 16), mat);
  sky.renderOrder = -3; sky.name = 'sky';
  // 岩嶺：開口圓柱，貼圖下緣埋在地平線以下
  const ridges = new T.Group(); ridges.name = 'ridges';
  for (const [name, R, H, y0] of [['ridge-far', 600, 170, -40], ['ridge-near', 540, 95, -30]]) {
    const g = new T.CylinderGeometry(R, R, H, lowSpec ? 48 : 96, 1, true); g.translate(0, y0 + H / 2, 0);
    const m = new T.Mesh(g, new T.MeshBasicMaterial({ map: tex(name, true), transparent: true, side: T.BackSide, fog: false, depthWrite: false }));
    m.renderOrder = name === 'ridge-far' ? -2 : -1; ridges.add(m);
  }
  return {
    sky, ridges, maps,
    setNight(on) {
      mat.map = on ? maps.night : maps.day;
      ridges.children.forEach((m, i) => m.material.color.set(on ? (i ? '#26324a' : '#34446a') : '#ffffff'));
    },
    follow(cam) { sky.position.copy(cam.position); ridges.position.set(cam.position.x, 0, cam.position.z); },
  };
}
