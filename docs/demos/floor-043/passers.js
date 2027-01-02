// 街上的路人。走路、換衣和讓路都用共用的 town-life，人物模型向第 24 層借。
import * as T from 'three';
import { createTownCrowd, routeFrom } from '../../shared/town-life/index.js';
import { getSmartGltfLoader } from '../../shared/models/rig-loader.js';
import { createDoorways } from './doorways.js';
import { markMoving } from './temporal.js';
import { createMurmurs, crowd as size, routes, share } from './passers-plan.js';

const wardrobe = new URL('../floor-024/', import.meta.url);
const body = (name, more) => ({ name, url: new URL(`${name}.glb`, wardrobe).href, ...more });
// 淺布、深布：漂白麻、靛藍、松木綠、鐵鏽紅、赭石、銀灰。
const outfits = [
  ['E8E0CE', '2F4A66'], ['D8C9A8', '6B4128'], ['C9D3D8', '35424F'], ['E6D2A6', '4E5F38'], ['EFE6D6', '7A3228'], ['BFCBC9', '4B3F36'],
  ['DDE2D2', '3A5A5E'], ['E2C39C', '39464A'], ['CFCDC6', '574E68'], ['EFDDBE', '8A5A2B'], ['B4C0CC', '42454B'],
];
const hair = ['1E1814', '3B2A1E', '6A3F22', '8C5A34', '9A9288'];

export function createPassers({ scene, camera, height, small, view, english }) {
  const lines = routes.map((o) => Object.assign(routeFrom([], { ...o, points: o.points.map(([x, z]) => [x, -z]) }), { limit: o.wide, home: o.home }));
  const frustum = new T.Frustum(),
    matrix = new T.Matrix4(),
    ball = new T.Sphere(new T.Vector3(), 1.3),
    dir = new T.Vector3(),
    word = new T.Vector3();
  let out = false;
  const town = createTownCrowd({
    scene, routes: lines, outfits, hair, share,
    models: {
      laptop: [body('crowd_f1'), body('crowd_m1'), body('crowd_f2'), body('crowd_m2'), body('folk_porter_low'), body('folk_matron_low'), body('folk_kid_boy_low', { neck: 0.78, kid: true }), body('folk_kid_girl_low', { neck: 0.78, kid: true }), body('folk_elder_man_low')],
      phone: [body('crowd_f1'), body('crowd_m1')],
    },
    load: (url) => getSmartGltfLoader().loadAsync(url),
    shader: markMoving,
    ground: (x, z) => height({ x, z }),
    quality: () => (small ? 'phone' : 'laptop'),
    caps: size.caps, reach: size.reach, pool: size.pool,
    walk: { room: 1.7 },
    look: () => camera.getWorldDirection(dir),
    // 貼在鏡頭前的人不畫，免得整個畫面都是後腦勺。
    seen: (x, y, z) => Math.hypot(x - camera.position.x, z - camera.position.z) > 1.3 && (ball.center.set(x, y + 0.9, z), frustum.intersectsSphere(ball)),
    shown: () => out,
    onError: (e) => console.warn('[floor-043] passers', e),
  });
  // 廣場滿員時，失敗的安置也要掃過全城的路點。分幀輪流重試，照常更新每個人的步態和讓路。
  const recycle = town.crowd.recycle;
  let attempts = 0, retry = 0, lastTried = -1;
  town.crowd.recycle = (member, ...args) => {
    if (member.leader || member.index < retry || attempts >= 2) return false;
    attempts++;
    lastTried = member.index;
    return recycle(member, ...args);
  };
  // 每個人腳下一塊淡影。
  const shades = new T.InstancedMesh(
    new T.CircleGeometry(0.4, 14).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ color: 0x1a1410, transparent: true, opacity: 0.32, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
    size.caps.laptop,
  );
  shades.name = 'floor43_passers';
  shades.frustumCulled = false;
  shades.count = 0;
  scene.add(shades);
  const doorways = createDoorways({ scene, height: (p) => height(p), small }),
    talk = createMurmurs(),
    label = document.createElement('p');
  label.id = 'murmur';
  label.hidden = true;
  document.body.append(label);

  function hide() {
    if (!out) return;
    out = false;
    for (const m of town.meshes.values()) m.visible = false;
    shades.visible = false;
    label.hidden = true;
    doorways.hide();
    talk.hush();
  }
  return {
    town,
    hide,
    // on：人在城裡的街上。others 是有名有姓、站在路上的人。
    update(dt, on, me, hour, others, noon = false) {
      if (!on) return hide();
      out = true;
      camera.updateMatrixWorld();
      frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      attempts = 0;
      town.update(me, noon ? 3 : hour, Math.min(dt, 0.1), undefined, others);
      retry = attempts === 2 ? (lastTried + 1) % town.crowd.members.length : 0;
      doorways.update(Math.min(dt, 0.1), town.crowd.members, hour, me);
      let n = 0;
      for (const mesh of town.meshes.values())
        for (let k = 0; mesh.visible && k < mesh.count && n < size.caps.laptop; k++) {
          mesh.getMatrixAt(k, matrix);
          word.setFromMatrixPosition(matrix);
          shades.setMatrixAt(n++, matrix.makeTranslation(word.x, word.y + 0.03, word.z));
        }
      shades.count = n;
      shades.visible = n > 0;
      shades.instanceMatrix.needsUpdate = true;
      const said = talk.update(dt, me, town.crowd.members, view);
      if (said) word.set(said.who.x, (said.who.h ?? 0) + 1.95, -said.who.y).project(camera);
      label.hidden = !said || word.z > 1 || Math.abs(word.x) > 0.95 || Math.abs(word.y) > 0.95;
      if (label.hidden) return;
      const text = said.text[english() ? 1 : 0];
      if (label.textContent !== text) label.textContent = text;
      label.style.transform = `translate(${((word.x + 1) / 2) * innerWidth}px, ${((1 - word.y) / 2) * innerHeight}px) translate(-50%, -100%)`;
    },
  };
}
