// plazakit.js — 第 61 层 转移门广场：把每一位石匠砌的东西合在一起（大门 pzgate、拱廊 pzarc、石台 pzmon、石台底下的圆坛 pztp、码头 pzquay）
//   每一支都有：build(M, S, tol)＝砌（generator，砌一样 yield 一次）、jobs()＝摆到哪里
import { finish, mason, place, tools } from './pzkit.js';
import * as gate from './pzgate.js';
import * as arc from './pzarc.js';
import * as mon from './pzmon.js';
import * as pad from './pztp.js';
import * as quay from './pzquay.js';
import * as grand from './pzgrand.js';
export const MODS = { gate, arc, mon, pad, quay, grand };
const pick = (only) => Object.keys(MODS).filter((k) => !only || only.includes(k));
export function* plazaSteps(only = null, tol = 0) { const M = mason(tol, true), S = tools(M); for (const k of pick(only)) { yield* MODS[k].build(M, S, tol); yield; } return finish(M, S); }   // tol＝省料版（远看的）
export const plazaJobs = (only = null) => pick(only).flatMap((k) => MODS[k].jobs());
export function* plazaShapes(only = null, tol = 0) { const k = yield* plazaSteps(only, tol); yield; return place(k, plazaJobs(only)); }
export const run = (g) => { for (;;) { const q = g.next(); if (q.done) return q.value; } };
export const TOLS = [0, 0.08, 0.42];                                                // 三级：近＝全部细节、中＝差 8 公分（220 米外、湖面倒影）、远＝差 42 公分（1200 米外）；换的时候差不到半个像素（层主的窗一米外 1061 点高）
export const plazaGeo = () => TOLS.map((t) => run(plazaShapes(null, t)));              // 开网页时在另外一条线先砌好（geow.js 的 plaza）；没有的话现场砌
