import * as THREE from "three";

export function fitModelToBox(model, targetSize = 1) {
  const box = new THREE.Box3().setFromObject(model);
  const size = new THREE.Vector3();
  box.getSize(size);

  const maxDim = Math.max(size.x, size.y, size.z);
  const scale = targetSize / maxDim;

  model.scale.set(scale, scale, scale);
  box.setFromObject(model);
  box.getSize(size);

  const center = new THREE.Vector3();
  box.getCenter(center);
  model.position.sub(center);

  return model;
}

