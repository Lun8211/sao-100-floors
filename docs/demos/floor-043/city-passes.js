// 渲染時才借用平面名單。碰撞、投影、間接光仍可查原有場景樹。
// 主畫面和倒影共用一次遍歷，靜態批次按相機分開，演員不進入靜態背景。
export function cityPasses(renderer, world, crowd, actorLayer) {
  const scenery = [], actors = [], water = [], combined = [], moving = 1 << actorLayer;
  let built = false;
  function collect(node) {
    if (!node.visible || node === crowd.root) return;
    const children = node.children;
    // 保留帶排序規則的整組及有子網格的物件，避免角色骨架與特殊效果被重複提交。
    const group = node.isGroup || node.isBone || node.type === 'Object3D';
    if (group && !node.renderOrder && !node.isLOD) {
      for (let i = 0; i < children.length; i++) collect(children[i]);
      return;
    }
    const mask = children.length ? -1 : node.layers.mask;
    if (mask & 1) scenery.push(node);
    if (mask & moving) actors.push(node);
    if (mask & 4) water.push(node);
    if (mask & (1 | moving)) combined.push(node);
  }
  function draw(camera, reflected = false) {
    const mask = camera.layers.mask;
    if (mask !== 1 && mask !== moving && mask !== 4 && mask !== (1 | moving))
      return renderer.render(world, camera);
    const tree = world.children;
    if (!built) {
      scenery.length = actors.length = water.length = combined.length = 0;
      for (const node of tree) collect(node);
      built = true;
    }
    const list = reflected ? water : mask === moving ? actors : mask === 1 ? scenery : combined;
    const end = list.length;
    try {
      if (mask !== moving) {
        const batches = crowd.active(reflected);
        for (let i = 0; i < batches.length; i++) list.push(batches[i]);
      }
      world.children = list;
      renderer.render(world, camera);
    } finally {
      world.children = tree;
      list.length = end;
    }
  }
  return { draw, begin() { built = false; } };
}
