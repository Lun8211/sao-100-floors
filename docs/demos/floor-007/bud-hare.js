// 芽角兔 bud-hare：引用生物庫試接包（docs/creature-library/kit，0.3.0-rc.1）。
// 原設定 @CyberNovaPixelPulse，CC BY-SA 4.0；試接程式 MIT。
// 模型來源經團隊確認，AI 協作尚待人工審閱（human_reviewed: false，見 CREDITS.md）。
// 2 隻懶載入外圈住宅草地，eco 不載；載入失敗只記 state.error，不擋場景。
export function buildBudHares(scene, { eco = false, heightAt = null, onModel = null } = {}) {
  const state = { loaded: false, error: null, calls: 0, tris: 0, count: 0 };
  let rabbits = null;
  if (!eco) {
    const start = async () => {
      try {
        const { attach } = await import('../../creature-library/kit/install.mjs');
        const cx = 48, cz = 48; // 外圈住宅區東南草地 r≈68
        rabbits = await attach({
          scene, x: cx, z: cz, yaw: -0.8, count: 2, respawn: 0,
          ground: (x, z) => heightAt?.(x, z) ?? 0,
          clear: (x, z, radius) => Math.hypot(x - cx, z - cz) + radius < 7,
        });
        state.count = rabbits.count;
        for (const a of rabbits.actors) onModel?.(a.group);
        for (const a of rabbits.actors) a.group.traverse((o) => {
          if (o.isMesh) { state.calls++; state.tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; }
        });
        state.loaded = true;
        console.info(`[floor-007] 芽角兔載入成功 count=${state.count} tris=${Math.round(state.tris)}`);
      } catch (e) { state.error = String(e?.message || e); console.warn('[floor-007] 芽角兔載入失敗，略過', e); }
    };
    setTimeout(start, 2500); // 首幀後懶載入，不擋場景
  }
  return {
    state,
    update(dt, observer) { rabbits?.update(Math.min(dt, 0.25), observer); },
  };
}
