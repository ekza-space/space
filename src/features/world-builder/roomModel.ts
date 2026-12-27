import { roomFile } from "./roomFiles";
import { tr } from "../../i18n";
import * as THREE from "three";
import { DRACOLoader, GLTFLoader, MeshoptDecoder, SkeletonUtils } from "three-stdlib";
import { fetchModelData } from "./roomModelData";
import { MODEL_LIMITS, type ModelSource } from "./roomModelPool";

// Match Drei's decoder support. This loader owns the parsed scene exclusively,
// so eviction never clears R3F's cache or an avatar using the same URL.
const draco = new DRACOLoader()
  .setDecoderPath("https://www.gstatic.com/draco/versioned/decoders/1.5.5/")
  .setWorkerLimit(2);
const meshopt = MeshoptDecoder();

function disposeInstanceData(scene: THREE.Object3D) {
  const skeletons = new Set<THREE.Skeleton>();
  scene.traverse((node) => {
    if (node instanceof THREE.SkinnedMesh) skeletons.add(node.skeleton);
    if (node instanceof THREE.InstancedMesh) node.dispose();
  });
  skeletons.forEach((skeleton) => skeleton.dispose());
}

export function cloneRoomModel(source: THREE.Object3D, objectId: string) {
  const scene = SkeletonUtils.clone(source);
  scene.userData.ekzaModelRoot = true;
  scene.traverse((node) => {
    node.userData.ekzaRoomObject = true;
    node.userData.ekzaRoomObjectId = objectId;
    if (node instanceof THREE.Mesh) {
      node.castShadow = true;
      node.receiveShadow = true;
    }
  });
  // Materials, textures, and geometry are borrowed from the retained source.
  return { scene, dispose: () => disposeInstanceData(scene) };
}

export function inspectScene(scene: THREE.Object3D): ModelSource<THREE.Object3D> {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();
  const images = new Set<ImageBitmap>();
  const buffers = new Set<ArrayBufferLike>();
  let triangles = 0;
  let draws = 0;
  scene.traverse((node) => {
    if (!(node instanceof THREE.Mesh || node instanceof THREE.Line || node instanceof THREE.Points)) return;
    const geometry = node.geometry;
    const count = geometry.index?.count ?? geometry.attributes.position?.count ?? 0;
    const instances = node instanceof THREE.InstancedMesh ? node.count : 1;
    if (node instanceof THREE.InstancedMesh) {
      buffers.add(node.instanceMatrix.array.buffer);
      if (node.instanceColor) buffers.add(node.instanceColor.array.buffer);
    }
    // Charge a primitive per vertex for lines and points, which also cost GPU work.
    triangles += (node instanceof THREE.Mesh ? Math.ceil(count / 3) : count) * instances;
    draws += Math.max(1, geometry.groups.length);
    geometries.add(geometry);
    const list = Array.isArray(node.material) ? node.material : [node.material];
    list.forEach((material) => materials.add(material));
  });
  for (const geometry of geometries) {
    if (geometry.index) buffers.add(geometry.index.array.buffer);
    const attrs = [...Object.values(geometry.attributes), ...Object.values(geometry.morphAttributes).flat()];
    for (const attr of attrs) if (attr) buffers.add(attr.array.buffer);
  }
  for (const material of materials) {
    for (const value of Object.values(material)) {
      if (value instanceof THREE.Texture) textures.add(value);
    }
  }
  let memory = 0;
  buffers.forEach((buffer) => { memory += buffer.byteLength; });
  let oversized = false;
  for (const texture of textures) {
    const image = texture.image as { width: number; height: number } | null;
    if (typeof ImageBitmap !== "undefined" && image instanceof ImageBitmap) images.add(image);
    const width = image?.width ?? 0;
    const height = image?.height ?? 0;
    if (width > MODEL_LIMITS.textureSide || height > MODEL_LIMITS.textureSide) oversized = true;
    // Approximate RGBA8 plus a full mip chain.
    memory += Math.ceil(width * height * 4 * 4 / 3);
  }
  const dispose = () => {
    disposeInstanceData(scene);
    geometries.forEach((geometry) => geometry.dispose());
    materials.forEach((material) => material.dispose());
    textures.forEach((texture) => texture.dispose());
    images.forEach((image) => image.close());
  };
  if (oversized || memory > MODEL_LIMITS.memory || triangles > MODEL_LIMITS.triangles ||
      draws > MODEL_LIMITS.draws) {
    dispose();
    throw new Error(tr("Room model exceeds rendering budget"));
  }
  return { scene, triangles, draws, memory, dispose };
}

export async function loadRoomModel(url: string, signal: AbortSignal, uploaded = false) {
  const resources = await fetchModelData(url, signal);
  try {
    const manager = new THREE.LoadingManager().setURLModifier(resources.resolve);
    const loader = new GLTFLoader(manager).setDRACOLoader(draco).setMeshoptDecoder(meshopt);
    const gltf = await loader.parseAsync(resources.data, "");
    const source = inspectScene(gltf.scene);
    if (uploaded || roomFile(url)) {
      // Imported files can use arbitrary origins and units. Keep old linked scenes unchanged.
      const bounds = new THREE.Box3().setFromObject(source.scene);
      const size = bounds.getSize(new THREE.Vector3());
      const extent = Math.max(size.x, size.y, size.z);
      if (!Number.isFinite(extent) || !extent || !source.triangles) {
        source.dispose();
        throw new Error(tr("Invalid GLB"));
      }
      const center = bounds.getCenter(new THREE.Vector3());
      source.scene.position.sub(center.setY(bounds.min.y)).multiplyScalar(2 / extent);
      source.scene.scale.multiplyScalar(2 / extent);
    }
    return source;
  } finally {
    resources.dispose();
  }
}
