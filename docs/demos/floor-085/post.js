// 後製：場景先畫進 HDR 目標，亮度門檻只抓發光部位（水晶、燈、水面高光、環紋）做泛光，
// 再於合成時做 ACES 色調映射、暖色調色與暗角。手機預設關閉（?post=1 可強制開）。
import * as T from '../floor-041/three.module.min.js';

const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

export class Post {
  constructor(renderer, { threshold = 2.4, strength = 0.9 } = {}) {
    this.r = renderer; this.enabled = true;
    // three.js 每次 render 會在畫完陰影後把計數歸零；改成由 render() 每幀歸零一次，統計才是整幀（陰影＋場景＋後製）
    renderer.info.autoReset = false; this.stats = { calls: 0, triangles: 0 };
    const hf = { type: T.HalfFloatType, depthBuffer: false };
    this.scene = new T.WebGLRenderTarget(2, 2, { type: T.HalfFloatType, samples: 4 });
    this.a = new T.WebGLRenderTarget(2, 2, hf); this.b = new T.WebGLRenderTarget(2, 2, hf);
    this.cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new T.Mesh(new T.PlaneGeometry(2, 2)); this.quad.frustumCulled = false;
    this.qs = new T.Scene(); this.qs.add(this.quad);
    const px = { value: new T.Vector2() };
    this.bright = new T.ShaderMaterial({ vertexShader: VS, uniforms: { src: { value: null }, px, th: { value: threshold } }, fragmentShader: `
      varying vec2 vUv; uniform sampler2D src; uniform vec2 px; uniform float th;
      void main(){ vec3 c = vec3(0.0);
        for (int i = 0; i < 4; i++) { vec2 o = vec2(float(i % 2), float(i / 2)) * 2.0 - 1.0; c += texture2D(src, vUv + o * px).rgb; }
        c *= 0.25; float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
        gl_FragColor = vec4(c * smoothstep(th, th * 1.6, l) / max(1.0, l * 0.25), 1.0); }` });
    this.blur = new T.ShaderMaterial({ vertexShader: VS, uniforms: { src: { value: null }, dir: { value: new T.Vector2() } }, fragmentShader: `
      varying vec2 vUv; uniform sampler2D src; uniform vec2 dir;
      void main(){ vec3 c = texture2D(src, vUv).rgb * 0.227;
        c += (texture2D(src, vUv + dir * 1.385).rgb + texture2D(src, vUv - dir * 1.385).rgb) * 0.316;
        c += (texture2D(src, vUv + dir * 3.231).rgb + texture2D(src, vUv - dir * 3.231).rgb) * 0.070;
        gl_FragColor = vec4(c, 1.0); }` });
    this.comp = new T.ShaderMaterial({ vertexShader: VS, uniforms: {
      src: { value: this.scene.texture }, bloom: { value: this.a.texture }, strength: { value: strength }, exposure: { value: 1.15 },
      warm: { value: new T.Vector3(1.05, 1.0, 0.92) }, grade: { value: 1 },
      tint: { value: new T.Vector3(1, 1, 1) }, sat: { value: 1 }, vig: { value: 0.45 }, con: { value: 1 } }, fragmentShader: `
      varying vec2 vUv; uniform sampler2D src, bloom; uniform float strength, exposure, grade, sat, vig, con; uniform vec3 warm, tint;
      vec3 aces(vec3 x){ return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
      vec3 srgb(vec3 c){ return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
      void main(){
        vec3 c = texture2D(src, vUv).rgb + texture2D(bloom, vUv).rgb * strength;
        c = aces(c * exposure);
        if (grade > 0.5) {
          c *= warm * tint; // 分區調色：tint／sat／con／vig 由 world.js 依玩家所在區域混合
          float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
          c = max(mix(vec3(l), c, sat), 0.0);
          c = max((c - 0.42) * con + 0.42, 0.0); l = dot(c, vec3(0.2126, 0.7152, 0.0722));
          c = mix(c, c * vec3(1.06, 0.98, 0.9), smoothstep(0.4, 1.0, l)); // 亮部偏金
          c += vec3(0.012, 0.008, 0.02) * (1.0 - l);          // 暗部微提藍紫
          vec2 d = vUv - 0.5; c *= max(0.0, 1.0 - dot(d, d) * vig);    // 暗角（中央亮、四周暗）
        }
        gl_FragColor = vec4(srgb(clamp(c, 0.0, 1.0)), 1.0); }` });
    this.px = px;
  }
  setSize(w, h) {
    const pr = this.r.getPixelRatio(), W = Math.max(1, Math.floor(w * pr)), H = Math.max(1, Math.floor(h * pr)), qW = Math.max(1, W >> 2), qH = Math.max(1, H >> 2);
    this.scene.setSize(W, H);
    this.a.setSize(qW, qH); this.b.setSize(qW, qH);
    this.px.value.set(1 / W, 1 / H);
  }
  pass(mat, target) { this.quad.material = mat; this.r.setRenderTarget(target); this.r.render(this.qs, this.cam); }
  render(scene, camera) {
    this.r.info.reset();
    this.draw(scene, camera);
    const { calls, triangles } = this.r.info.render;
    this.stats = { calls, triangles };
  }
  /** 在和 draw() 相同的輸出設定下做一件事：先編著色器時要用，設定不同會編成另一份 */
  as(run) {
    const r = this.r, tm = r.toneMapping; if (this.enabled) { r.toneMapping = T.NoToneMapping; r.setRenderTarget(this.scene); }
    try { run(); } finally { r.toneMapping = tm; r.setRenderTarget(null); }
  }
  draw(scene, camera) {
    const r = this.r;
    if (!this.enabled) { r.setRenderTarget(null); r.render(scene, camera); return; }
    const tm = r.toneMapping; r.toneMapping = T.NoToneMapping;
    r.setRenderTarget(this.scene); r.render(scene, camera);
    this.bright.uniforms.src.value = this.scene.texture; this.pass(this.bright, this.a);
    const w = this.a.width, h = this.a.height;
    for (let i = 0; i < 2; i++) {
      this.blur.uniforms.src.value = this.a.texture; this.blur.uniforms.dir.value.set(1 / w, 0); this.pass(this.blur, this.b);
      this.blur.uniforms.src.value = this.b.texture; this.blur.uniforms.dir.value.set(0, 1 / h); this.pass(this.blur, this.a);
    }
    this.pass(this.comp, null);
    r.toneMapping = tm;
  }
}
