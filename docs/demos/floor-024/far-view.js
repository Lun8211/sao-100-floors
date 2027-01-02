// What far things cost. A thing too small to make out on this screen is left out of the picture, a statue far away is drawn as its
// simple shape, and a person beyond talking distance wears the body of the far file (<name>_far.glb) on the same bones. The light
// body also casts the shadow at every distance. The rules at the top are plain numbers; three.js and the loader are passed in.

import { shadowIndex } from './fewer.js';

/** The body for afar: a townsperson has one of his own (<name>_far.glb) on both levels, a hero wears the phone's, if not on it already. */
/** The body between close by and afar on a laptop: the phone's. Its triangles lie on the same picture, so it wears the near body's own. */
export const midFile = file => /\/(folk|npc)_/.test(file) && !/_low\.glb$/.test(file) ? file.replace(/\.glb$/, '_low.glb') : null;
export const farFile = file => /\/(folk|npc|crowd)_/.test(file) ? file.replace(/(_low)?\.glb$/, '_far.glb')
  : /_low\.glb$/.test(file) ? null : file.replace(/\.glb$/, '_low.glb');
/** Pixels on the screen below which a thing is left out. */
export const smallest = 3;
/** Metres to the player within which a person wears his full body, those beyond which he wears the one for afar (nearer on a phone), and to which people cast a shadow (the sun's shadows reach about 13 m). */
export const close = 5, talking = 15, talkingPhone = 5.5, casting = 16;
/** So many people wear the full body at a time, the nearest (`most`; none beside the guard at the gate, who wears his): at the stalls of the market four or five stood within reach. */
export const fullest = 2;

/** Metres at which `size` metres fill `pixels` of a picture `height` pixels high, seen with a field of view of `fov` degrees. */
export const reachOf = (size, height, fov, pixels = smallest) => size*height/(2*Math.tan(fov*Math.PI/360)*pixels);
/** Slack at the edge: what is shown stays a little longer, so nothing flickers while the player stands on the line. */
export const within = (distance, reach, was, slack = reach*.05) => distance < reach+(was ? slack : 0);

/** Points over a box and `room` metres round it, in two upright planes: when none can be seen, the thing is behind the houses. */
export function lookouts({min, max}, room = 1.5, n = 5) {
  const points = [], part = (a,b,i) => a-room+(b-a+2*room)*i/(n-1), mx = (min.x+max.x)/2, mz = (min.z+max.z)/2;
  for (let i=0;i<n;i++) for (let j=0;j<n;j++) {
    const y = min.y+.2+(max.y+room-min.y-.2)*j/(n-1);
    points.push([part(min.x,max.x,i),y,mz],[mx,y,part(min.z,max.z,i)]);
  }
  return points;
}

/**
 * Things that stand still. `add(object, {size, detail, stand, swap})`: `size` in metres (by default the longest side of its box; then the
 * object stands at its own origin), `detail` the size of the pieces of a heap that goes when they are too small to make out, `stand` a
 * simple shape drawn in its place beyond `swap` metres, `wall(from, to)` whether a house stands between two points: a thing wholly behind houses is left
 * out until the first of its points comes into sight; the points reach `room` metres round its box, less for what is narrower than its box. Returns the object.
 */
export function createFarView(T) {
  const things = [], spot = new T.Vector3();
  // A few points a frame. Any point in sight shows the thing at once; it goes only after every point has been covered twice in a row.
  function hidden(t) {
    for (let k=0;k<8 && t.points.length;k++) {
      t.turn = (t.turn+1)%t.points.length;
      t.covered = t.wall(spot,t.points[t.turn]) ? t.covered+1 : 0;
      if (!t.covered) break;
    }
    return t.points.length > 0 && t.covered >= 2*t.points.length;
  }
  const cone = new T.Frustum(), matrix = new T.Matrix4(), ball = new T.Sphere();
  return {
    things,
    /**
     * Whether someone standing at a scene point can be in the picture. The room round him also covers a quick turn within one frame. With `wall`
     * someone behind the houses is not, once he is so far off that his shadow does not fall into the picture either.
     */
    person:(camera, wall = null) => (x, y, z) => {
      cone.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
      ball.center.set(x,y+.9,z);
      ball.radius = 1.5+.15*ball.center.distanceTo(camera.getWorldPosition(spot));
      if (!cone.intersectsSphere(ball)) return false;
      const dx = x-spot.x, dz = z-spot.z, d = Math.hypot(dx,dz);
      return !wall || d < casting+6 || [.3,1.2,2.3].some(up => [-1,0,1].some(side => !wall(spot,[x-dz/d*side,y+up,z+dx/d*side])));
    },
    add(object, {size, detail, stand = null, swap = Infinity, wall = null, room} = {}) {
      if (!object) return object;
      // A person's box would be measured bone by bone, so a size given by hand saves it.
      const box = size ? null : new T.Box3().setFromObject(object), side = box?.getSize(new T.Vector3());
      if (stand) stand.visible = false;
      things.push({object,stand,swap,at:box ? box.getCenter(new T.Vector3()) : object.getWorldPosition(new T.Vector3()),size:detail ?? size ?? Math.max(side.x,side.y,side.z),near:true,seen:true,wall,points:wall && box ? lookouts(box,room) : [],turn:0,covered:0});
      return object;
    },
    update(camera, height) {
      camera.getWorldPosition(spot);
      for (const t of things) {
        const d = t.at.distanceTo(spot), seen = within(d,reachOf(t.size,height,camera.fov),t.seen) && !hidden(t), near = !t.stand || within(d,t.swap,t.near,Math.max(1,t.swap*.05));
        if (seen === t.seen && near === t.near) continue;
        t.seen = seen;
        t.near = near;
        t.object.visible = seen && near;
        if (t.stand) t.stand.visible = seen && !near;
      }
    }
  };
}

/** Metres within which the points of a shadow body are joined: the shadow map shows nothing finer. */
const shadowCell = .045, shadowCellPhone = .08;

const shown = o => !o || o.visible && shown(o.parent);

/** Bodies with a light twin. `load(file)` gives a glTF; `joined(scene)` its one skinned mesh. */
export function createLightBodies(T, load, joined) {
  const people = new Set(), spot = new T.Vector3();
  // The light body once more, drawn by the sun alone: outside the shadow pass its range starts behind its last triangle, and three.js
  // then leaves it out altogether. An empty range at the start would still cost a draw call for every person in the picture.
  function shade(body, low) {
    const shape = new T.BufferGeometry(), light = low.geometry;
    for (const [name,attribute] of Object.entries(light.attributes)) shape.setAttribute(name,attribute);
    const shapes = [shadowCell,shadowCellPhone].map(cell => shadowIndex(T,light,cell));
    shape.setIndex(shapes[0]);
    shape.morphAttributes = light.morphAttributes;
    shape.morphTargetsRelative = light.morphTargetsRelative;
    const rest = () => shape.setDrawRange(shape.index.count+3,0);
    rest();
    const caster = new T.SkinnedMesh(shape,new T.MeshBasicMaterial({colorWrite:false,depthWrite:false,side:body.material.side}));
    caster.name = 'Light shadow';
    caster.position.copy(body.position); caster.quaternion.copy(body.quaternion); caster.scale.copy(body.scale);
    caster.bindMode = body.bindMode;
    caster.bind(body.skeleton,body.bindMatrix);
    caster.morphTargetInfluences = body.morphTargetInfluences;
    caster.morphTargetDictionary = body.morphTargetDictionary;
    caster.customDepthMaterial = body.customDepthMaterial;
    caster.frustumCulled = body.frustumCulled;
    caster.onBeforeShadow = () => shape.setDrawRange(0,Infinity);
    caster.onAfterShadow = rest;
    caster.userData.phone = phone => { if (shape.index !== shapes[+phone]) { shape.setIndex(shapes[+phone]); rest(); } };
    return caster;
  }
  return {
    people,
    /** A body that is light already: only its shadow gets lighter. */
    plain(body) {
      people.add({body,caster:shade(body,body),near:true,light:null});
    },
    /** Gives `body` its twin from `file`. `swap` false keeps the full body on the screen at every distance (the heroes). */
    async add(body, file, {swap = true, mid = null, finish = () => {}} = {}) {
      const low = joined((await load(file)).scene), bones = m => m.skeleton.bones.map(b => b.name).join();
      if (bones(low) !== bones(body)) throw Error(file+' 的骨架與原模型不同');
      finish(low);
      const caster = shade(body,low);
      const person = {body,caster,near:true,close:true,full:[body.geometry,body.material],mid:null,light:swap ? [low.geometry,low.material] : null};
      people.add(person);
      if (!swap || !mid) return;
      const between = joined((await load(mid)).scene);
      if (bones(between) !== bones(body)) throw Error(mid+' 的骨架與原模型不同');
      person.mid = [between.geometry,body.material];
    },
    /** `phone` brings the change nearer. While `hold`, a conversation, whoever is near keeps the body he wears. */
    update(player, {phone = false, hold = false, most = fullest} = {}) {
      const far = phone ? talkingPhone : talking, slack = phone ? 1.5 : 2;
      // A metre of slack, so that two at the same distance do not change bodies back and forth; in a conversation nobody loses his.
      const away = p => p.body.getWorldPosition(spot).distanceTo(player), rank = new Map([...people].filter(p => p.light && shown(p.body)).map(p => [p,away(p)-((phone ? p.near : p.close && p.near) ? hold ? 1e3 : 1 : 0)]).sort((a,b) => a[1]-b[1]).map(([p],i) => [p,i]));
      const first = p => (rank.get(p) ?? Infinity) < most;
      for (const p of people) {
        // Not before the first frame, so that nothing which goes through a figure while the page is built (the glow of a quest) counts it.
        if (!p.caster.parent) p.body.parent.add(p.caster);
        const d = p.body.getWorldPosition(spot).distanceTo(player);
        p.body.castShadow = false;
        if (p.light) p.caster.userData.phone(phone); // a hero keeps his
        p.caster.castShadow = within(d,casting,p.caster.castShadow,2);
        if (!p.light) continue;
        if (!(hold && p.near)) p.near = within(d,far,p.near,slack) && (!phone || first(p));
        if (!(hold && p.close)) p.close = within(d,close,p.close,1.5) && (phone || first(p));
        const wear = !p.near ? p.light : p.close || !p.mid ? p.full : p.mid;
        if (wear[0] !== p.body.geometry) [p.body.geometry,p.body.material] = wear;
      }
    }
  };
}
