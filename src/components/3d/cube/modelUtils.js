import * as THREE from "three";

export function fitModelToBox(originalModel, targetSize = 1) {
  const model = originalModel.clone(); // Clone to avoid mutating shared GLTF cache across re-renders
  const box = new THREE.Box3().setFromObject(model);
  const size = new THREE.Vector3();
  box.getSize(size);

  const maxDim = Math.max(size.x, size.y, size.z);
  const scale = targetSize / maxDim;

  model.scale.set(scale, scale, scale);
  
  // Re-center after scaling
  box.setFromObject(model);
  const center = new THREE.Vector3();
  box.getCenter(center);
  model.position.sub(center);

  return model;
}

