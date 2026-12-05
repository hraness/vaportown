// One upload per event window or HUD layout. Materials share a unit mesh and
// read four-component instance attributes directly in the vertex shader.
export const quad = {vertices: [0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0], indices: [0, 1, 2, 0, 2, 3]};
export function batch(
  T,
  scene,
  base,
  count,
  vertex,
  fragment,
  uniforms,
  order,
  {depth = false, write = false, add = false, dispose} = {}
) {
  const geometry = new T.InstancedBufferGeometry();
  geometry.setIndex(base.indices);
  geometry.setAttribute('position', new T.Float32BufferAttribute(base.vertices, 3));
  const material = new T.RawShaderMaterial({
    vertexShader: vertex,
    fragmentShader: fragment,
    uniforms,
    transparent: true,
    depthTest: depth,
    depthWrite: write,
    side: T.DoubleSide,
    blending: add ? T.AdditiveBlending : T.NormalBlending
  });
  const mesh = new T.Mesh(geometry, material);
  if (dispose) material.addEventListener('dispose', dispose);
  mesh.frustumCulled = false;
  mesh.renderOrder = order;
  scene.add(mesh);
  let capacity = 0;
  return (rows) => {
    if (rows.length > capacity || !capacity) {
      capacity = 2 ** Math.ceil(Math.log2(Math.max(8, rows.length)));
      geometry.dispose();
      for (let i = 0; i < count; i++)
        geometry.setAttribute(
          'a' + i,
          new T.InstancedBufferAttribute(new Float32Array(4 * capacity), 4).setUsage(T.DynamicDrawUsage)
        );
    }
    for (let i = 0; i < count; i++) {
      const attr = geometry.getAttribute('a' + i);
      for (let j = 0; j < rows.length; j++)
        for (let k = 0; k < 4; k++) attr.array[4 * j + k] = rows[j][i * 4 + k];
      attr.clearUpdateRanges();
      attr.addUpdateRange(0, rows.length * 4);
      attr.needsUpdate = true;
    }
    geometry.instanceCount = rows.length;
  };
}
export function strip(steps) {
  const vertices = [],
    indices = [];
  for (let i = 0; i <= steps; i++) {
    vertices.push(0, i / steps, 0, 1, i / steps, 0);
    if (i) {
      const k = i * 2;
      indices.push(k - 2, k - 1, k + 1, k - 2, k + 1, k);
    }
  }
  return {vertices, indices};
}
