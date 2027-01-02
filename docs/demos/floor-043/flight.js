// 塔內剖面與入口共用標高。距離單位為米。
export const floor = 284,
  landing = 8.64,
  turns = 12,
  steps = 160,
  pitch = (floor - landing) / turns,
  axis = 24.5,
  inner = 5.65,
  outer = 13.8;
export const bridges = [1, 2, 3].map((turn) => landing + turn * pitch);
export function flight(side, i, r = outer) {
  const a = (2 * Math.PI * i) / steps;
  return [side * (axis - r * Math.cos(a)), landing + (pitch * i) / steps, -r * Math.sin(a)];
}
export const weight = { bottom: 10.8, top: 19, width: 4.45, depth: 3.48 };
