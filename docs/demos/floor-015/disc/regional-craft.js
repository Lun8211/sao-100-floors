// ai_assisted: true · human_reviewed: false
// 線性色票，按布染、礦物及聚落用途配色。24 位整數可無損寫入批次的 Float32 藍色通道。
// 屋瓦與石雕只取色相，染布保留濃度，避免整個地區被同一色罩染。
export const dyes = {
  market: 0x105168, plaza: 0x8d1d14, saltworks: 0x168479, cave: 0x343a8a,
  whitefold: 0x396074, oatrow: 0xb85c16, ebbchapel: 0x192d89, charcoal: 0x70291a,
  oldsluice: 0x235852, windrow: 0x9f5213, bellstones: 0x473b70, northpass: 0x632031,
  shepherd: 0x68722c, basaltpit: 0x964717, ropewalk: 0x0b4855, fenstilt: 0x235940,
  reedhut: 0x426038, quenchyard: 0xa9290c, orchard: 0x912429, apiary: 0xc27915,
  swbeacon: 0xab3210, herring: 0x126680, tidegraves: 0x413454, rivetpost: 0x921b10,
  southgate: 0x780f22, selight: 0x194b96, pinevale: 0x18513a, sawmill: 0x754322,
  hunters: 0x314f22, saltinn: 0x8a172e, terracefarm: 0x627133, barrow: 0x4c2c51,
  gullcliff: 0x235774, eastmill: 0x995120, pineshrine: 0x175641, cliffwalk: 0x315272,
  saltmine: 0x236b72, vanguard: 0x871b20, lakewatch: 0x1f4581, labferry: 0x174369,
  eastfold: 0x576c39, beaconhill: 0xa23713, tidegauge: 0x166264, westlookout: 0x363674,
  southfarm: 0xa36126, cloudfarm: 0x347064, driftcamp: 0x944722, saltersrow: 0x186479,
  rimfold: 0x51663b, windgap: 0x4a3466, cragshrine: 0x592858, eastrim: 0x782130,
  ambermine: 0xbb5512
};
