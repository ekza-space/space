import { Box3, Sphere, type InstancedBufferAttribute, type InstancedBufferGeometry } from "three";

export function setGrassBounds(geometry: InstancedBufferGeometry, bladeHeight: number, bladeWidth: number) {
  // Three sees only the blade at the origin. The shader adds the field offsets
  // and rotates a blade stretched to at most 2.8 times its original height.
  const offsets = geometry.getAttribute("offset") as InstancedBufferAttribute;
  const sphere = new Box3().setFromBufferAttribute(offsets).getBoundingSphere(new Sphere());
  sphere.radius += 2.8 * bladeHeight + bladeWidth;
  geometry.boundingSphere = sphere;
}

export function setGrassCount(geometry: InstancedBufferGeometry, count: number) {
  const capacity = geometry.getAttribute("offset").count;
  geometry.instanceCount = Math.max(0, Math.min(capacity, Math.floor(count))) || 0;
}
