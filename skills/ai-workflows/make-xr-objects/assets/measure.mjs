// Lists what the running game draws, with real sizes in meters. Copy to the game's scripts/ folder, because IWSDK only runs scripts from there.
//   npm run runtime -- dev up --allow-browser-automation
//   npx --no-install iwsdk browser run scripts/measure.mjs > art/measured.json
// Reads the scene and changes nothing. Groups without a name show up as #1, #2. Name them, so they can be replaced.
//   size, min, max   in the object's own axes, seen from its own origin, so a tilted lever still gets its real length
//   spot             where a new model with its origin under its center goes, inside that object. Often not 0, 0, 0
//   at               where the object's origin is in the world
export default ({ page, frame }) => (frame ?? page).evaluate(() => {
  const world = globalThis.FRAMEWORK_MCP_RUNTIME?.world;
  if (!world) throw Error('No IWSDK world on this page. Use the dev server, not the production build');
  const round = n => Math.round(n * 1000) / 1000;
  world.scene.updateMatrixWorld(true);

  // Everything drawn below an object. Hidden children don't count.
  function measure(root) {
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity], w = root.matrixWorld.elements;
    const own = root.matrixWorld.clone().invert(), scale = [0, 4, 8].map(i => Math.hypot(w[i], w[i + 1], w[i + 2]));
    let triangles = 0, drawCalls = 0;
    const visit = o => {
      if (o !== root && !o.visible) return;
      const g = o.geometry;
      if (o.isMesh && g?.attributes?.position) {
        if (!g.boundingBox) g.computeBoundingBox();
        const { min: a, max: b } = g.boundingBox, e = own.clone().multiply(o.matrixWorld).elements;
        for (const x of [a.x, b.x]) for (const y of [a.y, b.y]) for (const z of [a.z, b.z]) for (let i = 0; i < 3; i++) {
          const v = (e[i] * x + e[4 + i] * y + e[8 + i] * z + e[12 + i]) * scale[i];
          min[i] = Math.min(min[i], v); max[i] = Math.max(max[i], v);
        }
        triangles += (g.index ? g.index.count : g.attributes.position.count) / 3 * (o.isInstancedMesh ? o.count : 1);
        drawCalls += Array.isArray(o.material) ? o.material.length : 1;
      }
      o.children.forEach(visit);
    };
    visit(root);
    return { min, max, triangles, drawCalls };
  }

  const objects = [];
  (function walk(o, path, shown) {
    o.children.forEach((child, i) => {
      const label = child.name || (child.children.length ? '#' + (i + 1) : ''), here = label ? [...path, label] : path, visible = shown && child.visible;
      const m = label && measure(child);
      if (m?.drawCalls) objects.push({
        path: here.join('/'), ...(visible ? {} : { hidden: true }), size: m.max.map((v, i) => round(v - m.min[i])), min: m.min.map(round), max: m.max.map(round),
        spot: [round((m.min[0] + m.max[0]) / 2), round(m.min[1]), round((m.min[2] + m.max[2]) / 2)],
        at: [12, 13, 14].map(i => round(child.matrixWorld.elements[i])), triangles: Math.round(m.triangles), drawCalls: m.drawCalls,
      });
      walk(child, here, visible);
    });
  })(world.scene, [], true);
  const all = measure(world.scene);
  return { triangles: Math.round(all.triangles), drawCalls: all.drawCalls, objects };
});
