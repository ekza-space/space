import { useEffect, useRef } from "react";
import { TransformControls } from "@react-three/drei";
import * as THREE from "three";
import type { ThreeEvent } from "@react-three/fiber";
import type { RoomAssetInstance } from "./types";
import type { Vector3Tuple } from "../../world/types";

type RoomObjectsProps = {
  objects: RoomAssetInstance[];
  selectedObjectId: string | null;
  onSelectObject: (id: string | null) => void;
  onUpdateObject: (id: string, patch: Partial<RoomAssetInstance>) => void;
};

const toTuple = (vector: THREE.Vector3): Vector3Tuple => [
  Number(vector.x.toFixed(2)),
  Number(vector.y.toFixed(2)),
  Number(vector.z.toFixed(2)),
];

function PrimitiveGeometry({ kind }: { kind: RoomAssetInstance["kind"] }) {
  if (kind === "cube") return <boxGeometry args={[1, 1, 1]} />;
  if (kind === "torus") return <torusGeometry args={[0.55, 0.18, 16, 48]} />;
  if (kind === "cone") return <coneGeometry args={[0.55, 1.2, 32]} />;
  return <sphereGeometry args={[0.6, 32, 16]} />;
}

function RoomObject({
  object,
  selected,
  onSelectObject,
  onUpdateObject,
}: {
  object: RoomAssetInstance;
  selected: boolean;
  onSelectObject: (id: string) => void;
  onUpdateObject: (id: string, patch: Partial<RoomAssetInstance>) => void;
}) {
  const groupRef = useRef<THREE.Group>(null);

  useEffect(() => {
    const group = groupRef.current;
    if (!group) return;
    group.position.set(...object.position);
    group.rotation.set(...object.rotation);
    group.scale.set(...object.scale);
  }, [object.position, object.rotation, object.scale]);

  const persistTransform = () => {
    const group = groupRef.current;
    if (!group) return;
    onUpdateObject(object.id, {
      position: toTuple(group.position),
      rotation: toTuple(new THREE.Vector3(group.rotation.x, group.rotation.y, group.rotation.z)),
      scale: toTuple(group.scale),
    });
  };

  const mesh = (
    <group ref={groupRef} position={object.position} rotation={object.rotation} scale={object.scale}>
      <mesh
        castShadow
        receiveShadow
        onClick={(event: ThreeEvent<MouseEvent>) => {
          event.stopPropagation();
          onSelectObject(object.id);
        }}
      >
        <PrimitiveGeometry kind={object.kind} />
        <meshStandardMaterial
          color={object.color}
          emissive={selected ? object.color : "#000000"}
          emissiveIntensity={selected ? 0.2 : 0}
          roughness={0.45}
        />
      </mesh>
      {selected && (
        <mesh raycast={() => null}>
          <sphereGeometry args={[0.8, 16, 8]} />
          <meshBasicMaterial color="#ffffff" wireframe transparent opacity={0.45} />
        </mesh>
      )}
    </group>
  );

  if (!selected) return mesh;

  return (
    <TransformControls mode="translate" onMouseUp={persistTransform}>
      {mesh}
    </TransformControls>
  );
}

export default function RoomObjects({
  objects,
  selectedObjectId,
  onSelectObject,
  onUpdateObject,
}: RoomObjectsProps) {
  return (
    <group
      onPointerMissed={() => {
        onSelectObject(null);
      }}
    >
      {objects.map((object) => (
        <RoomObject
          key={object.id}
          object={object}
          selected={object.id === selectedObjectId}
          onSelectObject={onSelectObject}
          onUpdateObject={onUpdateObject}
        />
      ))}
    </group>
  );
}
