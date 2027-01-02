import { W, H, D } from './bounce.js';

// 五片花海和五境入口的間接光已預先算好存檔，由 tools/bake_light.py 產生，內容與當場計算逐位相同。
const BAKED = ['F01', 'F06', 'F07', 'F08', 'F09', 'W01', 'W02', 'W03', 'W04', 'W05'],
  files = new Map();
export const ready = new Map();
// 火境和土境的陽光白天就偏橘，晝夜共用先算好的那份，存檔也只有一份。值是存檔時的陽光顏色。
export const single = { W04: 0xff8744, W05: 0xffbc7a };
export const shelf = (id, evening) =>
  BAKED.includes(id) && !globalThis.floor43Bake ? id + (evening && !single[id] ? '-dusk' : '-day') : null;
async function read(name) {
  const file = await fetch(new URL(`./light/${name}.bin.gz`, import.meta.url));
  if (!file.ok) throw Error(name);
  let bytes = new Uint8Array(await file.arrayBuffer());
  // 有些伺服器會先解壓再送來。
  if (bytes[0] === 0x1f && bytes[1] === 0x8b)
    bytes = new Uint8Array(
      await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(),
    );
  const n = 4 * W * H * D;
  if (bytes.length !== 3 * n) throw Error(name);
  return { smooth: bytes.slice(0, n), moment: bytes.slice(n, 2 * n), daylight: bytes.slice(2 * n) };
}
export function fetchLight(name) {
  if (!files.has(name))
    files.set(
      name,
      read(name)
        .then((out) => {
          ready.set(name, out);
          return true;
        })
        // 讀不到就照舊當場計算。
        .catch(() => false),
    );
  return files.get(name);
}
