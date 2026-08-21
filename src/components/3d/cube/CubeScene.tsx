import React, { useMemo, useState, useEffect, useRef, useCallback } from "react";
import { useThree, useFrame, type ThreeEvent } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { pointOnSphere, pointInSphere } from "./layout";
import { fitModelToBox } from "./modelUtils";
import { ipfsGatewayUrl } from "../../../utils/ipfsGateway";
import type { SelectedSlot, Vector3Tuple } from "../../../world/types";

const SPECIAL_CUBE_MODEL_URL = ipfsGatewayUrl(
  "QmRjJ4CUVXNrqT17DaKcBotJCaw7hh4nodPrr7DMW2XvTm"
);

const LAYERS = [
  { name: "inner", slots: 1024, radius: 2.5, wireColor: "#4FD1C5" },
  { name: "outer", slots: 1024, radius: 10.3, wireColor: "#38BDF8" },
  { name: "outer", slots: 1024, radius: 20.3, wireColor: "#38BDF8" },
];

const SPECIAL_MODEL_ID = 27;
const CELL_SIZE = 0.2;
const HOVER_SCALE = 1.8;
const HOVER_LERP = 0.2;
const LAYER_COLORS = [
  "#00ffff", // Bright Cyan
  "#ff00ff", // Magenta
  "#ffff00", // Yellow
  "#00ff00", // Bright Green
  "#ff0000", // Bright Red
  "#0000ff", // Bright Blue
];
const DISABLE_RAYCAST = () => null;

type LayoutMode = "surface" | "volume" | "plane";
type CubeLayer = (typeof LAYERS)[number];
type CubeSlot = SelectedSlot & {
  index: number;
  id: number;
  layerIndex: number;
  layer: CubeLayer;
  position: Vector3Tuple;
};

export type CubeSlotStatus = "available" | "taken" | "mine" | "unavailable";

type CubeSceneProps = {
  activeGlobalId?: number;
  onSelectSlot?: (slot: CubeSlot) => void;
  visibleLayerCount?: number;
  layoutMode?: LayoutMode;
  /** On-chain status per space id; undefined = plain layer colours. */
  slotStatus?: (globalId: number) => CubeSlotStatus;
};

const STATUS_COLORS: Record<CubeSlotStatus, string> = {
  available: "#22d3ee",
  taken: "#475569",
  mine: "#34d399",
  unavailable: "#1e293b",
};

type FocusTarget = {
  target: THREE.Vector3;
  desiredPos: THREE.Vector3;
};

type OrbitControlsLike = {
  target?: THREE.Vector3;
  update?: () => void;
  addEventListener?: (event: "start", listener: () => void) => void;
  removeEventListener?: (event: "start", listener: () => void) => void;
};

function spiralCoords(index: number): [number, number] {
  // Clockwise square spiral: right -> down -> left -> up (repeat)
  if (index === 1) return [0, 0];

  let x = 0;
  let z = 0;
  let dx = 1;
  let dz = 0;
  let segmentLength = 1;
  let segmentUsed = 0;
  let segmentRepeats = 0;

  for (let i = 2; i <= index; i++) {
    x += dx;
    z += dz;
    segmentUsed += 1;

    if (segmentUsed === segmentLength) {
      // rotate clockwise
      const nextDx = dz * -1;
      const nextDz = dx;
      dx = nextDx;
      dz = nextDz;
      segmentUsed = 0;
      segmentRepeats += 1;
      if (segmentRepeats === 2) {
        segmentRepeats = 0;
        segmentLength += 1;
      }
    }
  }

  return [x, z];
}

function pointOnPlane(
  order: number,
  totalSlots: number,
  maxRadius: number
): Vector3Tuple {
  // Single continuous square grid centered at origin, filled as a square spiral
  const side = Math.ceil(Math.sqrt(totalSlots)); // e.g., 3072 -> 56x56
  const spacing = Math.max(
    (maxRadius * 2) / Math.max(side - 1, 1), // fit inside overall visual radius
    CELL_SIZE * 2.5
  );

  const [gridX, gridZ] = spiralCoords(order);
  const x = gridX * spacing;
  const z = gridZ * spacing;
  const y = 0; // keep everything on one plane

  return [x, y, z];
}

function getPositionById(
  id: number,
  layer: CubeLayer,
  layoutMode: LayoutMode,
  layerIndex: number,
  planeOrder: number,
  totalSlots: number,
  maxRadius: number
): Vector3Tuple {
  if (layoutMode === "volume") {
    return pointInSphere(id, layer.radius) as Vector3Tuple;
  }
  if (layoutMode === "plane") {
    return pointOnPlane(planeOrder, totalSlots, maxRadius);
  }
  return pointOnSphere(id, layer.slots, layer.radius) as Vector3Tuple;
}

export default function CubeScene({
  activeGlobalId,
  onSelectSlot,
  visibleLayerCount = LAYERS.length,
  layoutMode = "surface", // "surface" | "volume" | "plane"
  slotStatus,
}: CubeSceneProps) {
  const [hoveredInstanceId, setHoveredInstanceId] = useState<number | null>(
    null
  );
  const { camera, controls } = useThree() as any as {
    camera: THREE.Camera & { position: THREE.Vector3 };
    controls?: OrbitControlsLike;
  };

  const focusRef = useRef<FocusTarget | null>(null);
  const selectionRef = useRef<THREE.Mesh>(null);
  const meshRef = useRef<THREE.InstancedMesh>(null); // colored wireframe instances
  const prevHoverRef = useRef<number | null>(null);
  const tempMatrix = useRef(new THREE.Matrix4()).current;
  const currentScaleRef = useRef<Map<number, number>>(new Map());
  const targetScaleRef = useRef<Map<number, number>>(new Map());
  const dirtyRef = useRef<Set<number>>(new Set());

  const positions = useMemo<CubeSlot[]>(() => {
    const count =
      typeof visibleLayerCount === "number"
        ? Math.min(Math.max(visibleLayerCount, 1), LAYERS.length)
        : LAYERS.length;
    const arr: CubeSlot[] = [];
    let globalId = 1;
    let planeOrder = 1;
    const totalSlots = LAYERS.slice(0, count).reduce(
      (sum, layer) => sum + layer.slots,
      0
    );
    const maxRadius = LAYERS[count - 1]?.radius ?? 1;

    LAYERS.slice(0, count).forEach((layer, layerIndex) => {
      for (let localId = 1; localId <= layer.slots; localId++) {
        const [x, y, z] = getPositionById(
          localId,
          layer,
          layoutMode,
          layerIndex,
          planeOrder,
          totalSlots,
          maxRadius
        );
        arr.push({
          index: arr.length,
          id: localId,
          globalId,
          layerIndex,
          layer,
          position: [x, y, z],
        });
        globalId += 1;
        planeOrder += 1;
      }
    });
    return arr;
  }, [visibleLayerCount, layoutMode]);

  const specialSlot = useMemo(
    () => positions.find((p) => p.globalId === SPECIAL_MODEL_ID),
    [positions]
  );

  const isSpecialHovered =
    specialSlot && hoveredInstanceId === specialSlot.index;
  const isSpecialActive = activeGlobalId === SPECIAL_MODEL_ID;

  const rawUserModel = useGLTF(SPECIAL_CUBE_MODEL_URL);
  const fittedUserModel = useMemo(
    () => (rawUserModel?.scene ? fitModelToBox(rawUserModel.scene, CELL_SIZE) : null),
    [rawUserModel]
  );

  const applyTransform = useCallback(
    (slot: CubeSlot | undefined, scale = 1) => {
      if (!slot) return;
      const mesh = meshRef.current;
      if (slot.globalId === SPECIAL_MODEL_ID) {
        tempMatrix.makeTranslation(9999, 9999, 9999);
      } else {
        tempMatrix.compose(
          new THREE.Vector3(...slot.position),
          new THREE.Quaternion(),
          new THREE.Vector3(scale, scale, scale)
        );
      }
      if (mesh) {
        mesh.setMatrixAt(slot.index, tempMatrix);
      }
    },
    [meshRef, tempMatrix]
  );

  useEffect(() => {
    if (!meshRef.current) return;
    // reset scale state whenever layout changes
    currentScaleRef.current = new Map();
    targetScaleRef.current = new Map();
    dirtyRef.current = new Set();

    positions.forEach((slot) => {
      currentScaleRef.current.set(slot.index, 1);
      targetScaleRef.current.set(slot.index, 1);
      applyTransform(slot, 1);
    });
    meshRef.current.instanceMatrix.needsUpdate = true;
  }, [positions, applyTransform]);

  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    // three@0.139: be explicit, otherwise instanceColor can remain null -> black
    if (!mesh.instanceColor) {
      mesh.instanceColor = new THREE.InstancedBufferAttribute(
        new Float32Array(mesh.count * 3),
        3
      );
    }
    const color = new THREE.Color();
    positions.forEach((slot) => {
      const layerColor =
        LAYER_COLORS[slot.layerIndex % LAYER_COLORS.length] || "#4FD1C5";
      color.set(slotStatus ? STATUS_COLORS[slotStatus(slot.globalId)] : layerColor);
      mesh.setColorAt(slot.index, color);
    });
    if (mesh.instanceColor) {
      mesh.instanceColor.needsUpdate = true;
    }
  }, [positions, slotStatus]);

  useEffect(() => {
    if (!activeGlobalId) {
      focusRef.current = null;
      return;
    }
    const slot = positions.find((p) => p.globalId === activeGlobalId);
    if (!slot) return;

    const target = new THREE.Vector3(...slot.position);
    // Keep the current direction from camera to target, but get closer
    const currentPos = camera.position.clone();
    const dir = currentPos.clone().sub(target).normalize();
    
    // Just move slightly closer than current distance, but respect minimum
    const currentDist = currentPos.distanceTo(target);
    const desiredDist = Math.max(3, currentDist * 0.6); // move 40% closer, but not too close
    const desiredPos = target.clone().add(dir.multiplyScalar(desiredDist));

    focusRef.current = { target, desiredPos };
  }, [activeGlobalId, positions, camera]);

  // Cancel auto-focus if user interacts with controls
  useEffect(() => {
    if (!controls) return;
    const onStart = () => {
      focusRef.current = null;
    };
    controls.addEventListener?.("start", onStart);
    return () => controls.removeEventListener?.("start", onStart);
  }, [controls]);

  useFrame(() => {
    if (!focusRef.current) return;
    const { target, desiredPos } = focusRef.current;

    // Slower, smoother lerp
    camera.position.lerp(desiredPos, 0.04);
    
    if (controls?.target) {
      controls.target.lerp(target, 0.04);
      controls.update?.();
    }

    if (camera.position.distanceTo(desiredPos) < 0.1) {
      // Don't snap exactly, just stop animating when close enough
      focusRef.current = null;
    }
  });

  useEffect(() => {
    if (!selectionRef.current) return;

    let slot = null;
    if (hoveredInstanceId !== null && hoveredInstanceId >= 0) {
      slot = positions[hoveredInstanceId];
    } else if (activeGlobalId != null) {
      slot = positions.find((p) => p.globalId === activeGlobalId);
    }

    if (!slot || slot.globalId === SPECIAL_MODEL_ID) {
      selectionRef.current.visible = false;
      return;
    }

    selectionRef.current.visible = true;
    selectionRef.current.position.set(
      slot.position[0],
      slot.position[1],
      slot.position[2]
    );
  }, [hoveredInstanceId, activeGlobalId, positions]);

  // Smoothly animate hover scaling instead of snapping
  useFrame(() => {
    if (!meshRef.current) return;
    const dirty = dirtyRef.current;
    if (!dirty.size) return;

    dirty.forEach((idx) => {
      const slot = positions[idx];
      if (!slot) {
        dirty.delete(idx);
        return;
      }
      const current = currentScaleRef.current.get(idx) ?? 1;
      const target = targetScaleRef.current.get(idx) ?? 1;
      const next = THREE.MathUtils.lerp(current, target, HOVER_LERP);
      currentScaleRef.current.set(idx, next);
      applyTransform(slot, next);

      if (Math.abs(next - target) < 0.001) {
        currentScaleRef.current.set(idx, target);
        dirty.delete(idx);
      }
    });

    meshRef.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <group>
      {layoutMode === "plane" && (
        <mesh
          rotation={[-Math.PI / 2, 0, 0]}
          position={[0, -CELL_SIZE * 2, 0]}
          receiveShadow
          raycast={DISABLE_RAYCAST}
        >
          <planeGeometry args={[120, 120, 1, 1]} />
          <meshStandardMaterial
            color="#0f172a"
            opacity={0.55}
            transparent
            side={THREE.DoubleSide}
          />
        </mesh>
      )}

      {/* Subtle center sphere so the space is not empty */}
      {layoutMode !== "plane" && (
        <mesh>
          <sphereGeometry args={[2.4, 32, 18]} />
          <meshStandardMaterial
            color="#a5b4fc"
            wireframe
            opacity={0.45}
            transparent
            emissive="#a5b4fc"
            emissiveIntensity={0.35}
          />
        </mesh>
      )}

      {/* Three orbiting electrons around the center */}
      {/* <OrbitingSatellite orbitRadius={orbRad + 0.5} sphereRadius={0.015} rotate={[0, 0, 0]} />
      <OrbitingSatellite
        orbitRadius={orbRad + 0.7}
        sphereRadius={0.012}
        rotate={[35, 15, 10]}
      />
      <OrbitingSatellite
        orbitRadius={orbRad + 0.9}
        sphereRadius={0.01}
        rotate={[-20, 45, -10]}
      /> */}

      <instancedMesh
        ref={meshRef}
        args={[undefined, undefined, positions.length]}
        frustumCulled={false}
        onPointerMove={(e: ThreeEvent<PointerEvent>) => {
          e.stopPropagation();
          const nextId = e.instanceId;
          if (nextId == null) return;
          if (nextId === hoveredInstanceId) return;

          const nextSlot = positions[nextId];
          if (!nextSlot) return;

          if (prevHoverRef.current != null && prevHoverRef.current !== nextId) {
            targetScaleRef.current.set(prevHoverRef.current, 1);
            dirtyRef.current.add(prevHoverRef.current);
          }

          targetScaleRef.current.set(nextId, HOVER_SCALE);
          dirtyRef.current.add(nextId);

          prevHoverRef.current = nextId;
          setHoveredInstanceId(nextId);
        }}
        onPointerOut={(e: ThreeEvent<PointerEvent>) => {
          e.stopPropagation();
          if (prevHoverRef.current != null) {
            targetScaleRef.current.set(prevHoverRef.current, 1);
            dirtyRef.current.add(prevHoverRef.current);
          }
          prevHoverRef.current = null;
          setHoveredInstanceId(null);
        }}
        onClick={(e: ThreeEvent<MouseEvent>) => {
          e.stopPropagation();
          const index = e.instanceId;
          if (index == null) return;
          const slot = positions[index];
          if (slot && onSelectSlot) {
            onSelectSlot(slot);
          }
        }}
      >
        <sphereGeometry args={[CELL_SIZE / 3, 18, 8]} />
        <meshBasicMaterial
          wireframe
          color="#ffffff"
          toneMapped={false}
          transparent
          opacity={0.95}
          depthWrite={false}
        />
      </instancedMesh>

      {specialSlot && (
        <group position={specialSlot.position}>
          {fittedUserModel && (
            <group
              onPointerOver={(e) => {
                e.stopPropagation();
                setHoveredInstanceId(specialSlot.index);
              }}
              onPointerOut={(e) => {
                e.stopPropagation();
                setHoveredInstanceId((current) =>
                  current === specialSlot.index ? null : current
                );
              }}
              onClick={(e) => {
                e.stopPropagation();
                if (onSelectSlot) {
                  onSelectSlot(specialSlot);
                }
              }}
            >
              <primitive object={fittedUserModel} />
            </group>
          )}

          <mesh
            visible={!!(isSpecialHovered || isSpecialActive)}
            raycast={DISABLE_RAYCAST}
          >
            <sphereGeometry args={[(CELL_SIZE * 1.05) / 2, 8, 8]} />
            <meshBasicMaterial color="#22C55E" wireframe />
          </mesh>
        </group>
      )}

      <mesh ref={selectionRef} visible={false} raycast={DISABLE_RAYCAST}>
        <sphereGeometry args={[CELL_SIZE / 2, 8, 8]} />
        <meshStandardMaterial color="#22C55E" />
      </mesh>
    </group>
  );
}

