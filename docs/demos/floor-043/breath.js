// 全城共用的幾個數字：五片花海的顏色、地面和花冠一起呼吸的時鐘、五境的順序。只有數字，不碰畫面。
// 花海的編號照 layout：0 金水淺藍、1 水木淺紫、2 木火淺白、3 火土淺橙、4 土金淺粉。
export const hues = [
  { a: 0x3f74ff, b: 0xb8dcff, c: 0x2342c8, bloom: [0x789ff2, 0xbad8ff, 0x516ecc] },
  { a: 0x8a4dff, b: 0xe6c6ff, c: 0x5a22b8, bloom: [0xb496dc, 0xefdeff, 0x7b52ae] },
  { a: 0xffdca0, b: 0xfffaf0, c: 0xff9a5c, bloom: [0xfff7d7, 0xfffef8, 0xffdc89] },
  { a: 0xff6414, b: 0xffb054, c: 0xd02c12, bloom: [0xff984b, 0xffcf8c, 0xed5527] },
  { a: 0xff5f9a, b: 0xffd0e4, c: 0xc8286e, bloom: [0xf096ad, 0xffd5de, 0xd85179] },
];
// 全城共用的時間和五境印記，地面和花一起呼吸。
export const breath = { clock: { value: 0 }, won: { value: [0, 0, 0, 0, 0] } };
// 五境的紋記順序和街道一樣。
export const realmOrder = ['metal', 'water', 'wood', 'fire', 'earth'];
