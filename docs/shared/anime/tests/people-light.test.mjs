import test from 'node:test';
import assert from 'node:assert/strict';
import { lightLead, lightPeople, setHeroLight, setLeadLight, setPeopleLight } from '../people-light.js';

const figure = () => { const material = { isMeshStandardMaterial:true }; return { material, traverse:f => f({ isMesh:true, material }) }; };
const compiled = root => { const shader = { uniforms:{}, fragmentShader:'void main() {\n  #include <opaque_fragment>\n}' }; root.material.onBeforeCompile(shader); return shader; };
const lit = (light, ...more) => { const root = figure(); light(root,...more); return compiled(root); };

test('everyone shares one shader; only the heroes take the light for the hero, and only when it is asked for', () => {
  const folk = lit(lightPeople), hero = lit(lightPeople,true), lead = lit(lightLead), lights = () => [folk,hero,lead].map(s => s.uniforms.heroLead.value);
  assert.equal(folk.fragmentShader,hero.fragmentShader);
  assert.equal(hero.fragmentShader,lead.fragmentShader);
  assert.match(folk.fragmentShader,/if \(heroLead > 0\.\)/,'at 0 the picture is untouched');
  assert.deepEqual(lights(),[0,0,0]);
  setPeopleLight(1); assert.deepEqual(lights(),[0,0,0]);
  setLeadLight(.6); assert.deepEqual(lights(),[0,.6,.6]);
  setHeroLight(1); assert.deepEqual(lights(),[0,1,1],'the stronger of the two holds');
  setHeroLight(0); assert.deepEqual(lights(),[0,.6,.6],'the dark place goes on after the win');
  setLeadLight(0); assert.deepEqual(lights(),[0,0,0]);
  setPeopleLight(0);
});

test('after dark lightLead keeps its full light, lightPeople(root,true) takes less', () => {
  assert.deepEqual([lit(lightLead),lit(lightPeople,true)].map(s => s.uniforms.heroLess.value),[0,1]);
});

test('the wide outline for a far camera is off unless asked for', () => {
  const { uniforms, fragmentShader } = lit(lightLead);
  for (const name of ['heroLead','heroLess','heroFar']) { assert.ok(uniforms[name]); assert.match(fragmentShader,new RegExp(`uniform float [^;]*${name}`)); }
  assert.match(fragmentShader,/if \(heroFar > 0\.\)/);
  setLeadLight(1); assert.deepEqual([uniforms.heroLead.value,uniforms.heroFar.value],[1,0]);
  setLeadLight(1,.5); assert.deepEqual([uniforms.heroLead.value,uniforms.heroFar.value],[1,.5]);
  setLeadLight(0); assert.deepEqual([uniforms.heroLead.value,uniforms.heroFar.value],[0,0]);
});
