// MIT · ai_assisted: true · human_reviewed: true
// 054 · 迎賓街三座攤亭（桂花攤、提籃攤、掛燈亭）的棚架木構。
// 原本棚頂是一片平板壓在兩支細銅桿上，板底全黑、兩端山牆是空的。這裡補上看得出厚度的木料：
// 桿頂各一根橫擔，橫擔上兩根簷下縱梁，板底四根格柵，兩端山牆各一支中柱與兩片人字木。
// 只用 outside.js 傳入的 box 併進街景既有的 wood 批次，不取亂數、不加光源、發光面或碰撞。
// a 由攤心橫向（東西），v 沿攤長（南北），尺寸對齊 outside.js 的攤亭迴圈：
// 銅桿在 v=±1.28，桿頂石墊 y 3.025–3.215，棚板 y 3.165–3.375、半寬 .875、半長 1.57，
// 兩片瓦面中心 (±.48, 3.68)、厚 .19、斜 .64 rad、半長 1.59；掛燈亭的吊鉤在 v=0、±.46、±.92。
const oak=0x986245;
export const stallFrame=Object.freeze({
  saddle:Object.freeze({v:1.28,y:2.97,long:1.5,tall:.13,wide:.16}),
  plate:Object.freeze({a:.66,y:3.1,wide:.12,tall:.13,long:3.02}),
  joists:Object.freeze([-.69,-.23,.23,.69]),joist:Object.freeze({y:3.115,long:1.2,tall:.1,wide:.09}),
  gable:Object.freeze({v:1.53,pitch:.64,rafter:Object.freeze({a:.2903,y:3.6094,long:1.06,tall:.15,wide:.09}),
    post:Object.freeze({y:3.6475,wide:.1,tall:.545,deep:.07})})
});

export function stallTimber({box},x,z){
  const {saddle,plate,joists,joist,gable}=stallFrame;
  // 橫擔穿過銅桿、頂在石墊下緣。掛燈亭的桿邊門燈（燈頂 y 2.85–3.05）正好吊在橫擔上。
  for(const e of [-1,1])box('wood',oak,x,saddle.y,z+e*saddle.v,saddle.long,saddle.tall,saddle.wide);
  for(const e of [-1,1])box('wood',oak,x+e*plate.a,plate.y,z,plate.wide,plate.tall,plate.long);
  // 格柵排在吊鉤之間，兩端抵住縱梁內側。
  for(const v of joists)box('wood',oak,x,joist.y,z+v,joist.long,joist.tall,joist.wide);
  // 山牆：人字木貼著瓦面底，由脊下斜到棚板、下端埋進板裡（不伸出簷口金邊），中柱立在棚板上頂到脊下。
  // 整組收在瓦面端部以內。
  for(const e of [-1,1]){
    const {rafter,post}=gable;
    for(const d of [-1,1])box('wood',oak,x+d*rafter.a,rafter.y,z+e*gable.v,rafter.long,rafter.tall,rafter.wide,0,0,-d*gable.pitch);
    box('wood',oak,x,post.y,z+e*gable.v,post.wide,post.tall,post.deep);
  }
}
