// Simple shapes that cast the shadows of the teleport gate and its guard. The models themselves have
// 112,764 and 221,450 triangles, too many to draw a second time. Positions are scene metres.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const up = new T.Vector3(0,1,0);

function box(width, height, depth, x, y, z) {
  return new T.BoxGeometry(width,height,depth).toNonIndexed().translate(x,y,z);
}

// An outline of (x, y) points with some thickness in z.
function plate(points, z, depth, hole) {
  const shape = new T.Shape(points.map(p => new T.Vector2(...p)));
  if (hole) shape.holes.push(new T.Path(hole.map(p => new T.Vector2(...p))));
  return new T.ExtrudeGeometry(shape,{depth,bevelEnabled:false}).translate(0,0,z);
}

// A six-sided limb from a to b, `flat` times as deep as it is wide.
function limb(a, b, ra, rb, flat = 1) {
  const from = new T.Vector3(...a), axis = new T.Vector3(...b).sub(from);
  return new T.CylinderGeometry(rb,ra,axis.length(),6).toNonIndexed().scale(1,1,flat)
    .applyQuaternion(new T.Quaternion().setFromUnitVectors(up,axis.clone().normalize()))
    .translate(...from.addScaledVector(axis,.5).toArray());
}

const mirror = points => [...points,...points.slice(1).map(([x,y]) => [-x,y]).reverse()];

function step(width, depth, top) {
  return new T.CylinderGeometry(1,1,top-.8,8).toNonIndexed().rotateY(Math.PI/8)
    .scale(width/Math.cos(Math.PI/8)/2,1,depth/Math.cos(Math.PI/8)/2).translate(0,(top+.8)/2,-4.5);
}

// The jambs narrow towards the middle, so a deep wide arch holds a thin narrow one.
function gate() {
  const arch = (half, foot, rise) => [[-half,1],...[...Array(7).keys()].map(i =>
    [-half*Math.cos(i*Math.PI/6),foot+rise*Math.sin(i*Math.PI/6)]),[half,1]];
  return [
    step(6.3,5.5,.95), step(5.2,4.2,1.15),
    plate(mirror([[0,6.8],[1.55,5.3],[1.75,5.95],[1.95,5],[2.2,4.95],[2.3,4],[2.2,3.75],[2.2,1.9],[2.35,1.75],[2.35,.9]]),
      -5.45,1,arch(1.4,4,1.5)),
    plate(mirror([[0,6.4],[1.6,5.1],[1.6,.9]]),-5.15,.4,arch(.8,4,1.05))
  ];
}

function guard() {
  return [
    limb([3.52,.8,-3.1],[3.57,1.65,-3.1],.07,.09), limb([3.86,.8,-3.1],[3.81,1.65,-3.1],.07,.09),
    box(.14,.09,.32,3.51,.845,-3.07), box(.14,.09,.32,3.87,.845,-3.07),
    limb([3.69,1.55,-3.1],[3.69,2.26,-3.1],.2,.2,.6), limb([3.68,2.24,-3.07],[3.68,2.46,-3.07],.08,.1),
    limb([3.67,2.4,-3.08],[3.69,2.54,-3.08],.15,.09,1.1),
    limb([3.48,2.18,-3.1],[3.28,1.58,-3.04],.06,.04), limb([3.91,2.18,-3.1],[4.11,1.58,-3.04],.06,.04),
    box(.17,.22,.15,3.47,1.68,-3.08),
    plate([[3.6,2.2],[3.95,2.15],[4.16,1.73],[3.94,1.51],[3.66,1.48]],-3.22,.06)
  ];
}

// The same shapes as a statue seen from afar, in the mean colours of the models. The parts of the guard (legs, boots, coat, neck, hat, arms, pouch, shield) are in the order of guard().
const tones = {gate:[[0x7a756e,4]],guard:[[0x3b2824,2],[0x4a2c26,2],[0x5c322c,1],[0xb08468,1],[0x6a4234,1],[0xa67a66,2],[0x4a2c22,1],[0x5c322c,1]]};
export function farShape(name) {
  const parts = {gate,guard}[name](), tint = new T.Color(), list = tones[name].flatMap(([tone,count]) => Array(count).fill(tone));
  parts.forEach((part,i) => {
    tint.setHex(list[i] ?? list.at(-1));
    part.setAttribute('color',new T.Float32BufferAttribute(Array.from({length:part.attributes.position.count},() => tint.toArray()).flat(),3));
  });
  const mesh = new T.Mesh(mergeGeometries(parts),new T.MeshStandardMaterial({vertexColors:true,roughness:.8}));
  mesh.name = name+' from afar';
  mesh.visible = false;
  return mesh;
}

// Seen only by the light. Hiding the mesh would hide its shadow too, so outside the shadow pass its range starts
// behind its last triangle and three.js leaves the draw out.
export function shadowProxy(name) {
  const mesh = new T.Mesh(mergeGeometries({gate,guard}[name]()),new T.MeshBasicMaterial({colorWrite:false,depthWrite:false}));
  const {geometry} = mesh, rest = () => geometry.setDrawRange((geometry.index ?? geometry.attributes.position).count+3,0);
  mesh.castShadow = true;
  mesh.onBeforeShadow = () => geometry.setDrawRange(0,Infinity);
  mesh.onAfterShadow = rest;
  rest();
  return mesh;
}
