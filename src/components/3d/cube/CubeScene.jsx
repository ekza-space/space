import React, { useMemo, useState, useEffect, useRef, useCallback } from "react";
import { useThree, useFrame } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { pointOnSphere, pointInSphere } from "./layout";
import { fitModelToBox } from "./modelUtils";
import { OrbitingSatellite } from "../OrbitCube";

// @ts-nocheck
const orbRad = 3.3;

const LAYERS = [
  { name: "inner", slots: 777, radius: 2.5, wireColor: "#4FD1C5" },
  { name: "outer", slots: 1000, radius: 10.3, wireColor: "#38BDF8" },
  { name: "outer", slots: 1000, radius: 20.3, wireColor: "#38BDF8" },
];

const LAYOUT_MODE = "surface"; // "surface" | "volume"
const SPECIAL_MODEL_ID = 27;
const CELL_SIZE = 0.2;
const HOVER_SCALE = 1.8;
const HOVER_LERP = 0.2;

function getPositionById(id, radius, slots) {
  if (LAYOUT_MODE === "volume") {
    return pointInSphere(id, radius);
  }
  return pointOnSphere(id, slots, radius);
}

export default function CubeScene({
  activeGlobalId,
  onSelectSlot,
  visibleLayerCount = LAYERS.length,
}) {
  const [hoveredInstanceId, setHoveredInstanceId] = useState(null);
  const { camera, controls } = useThree();

  const focusRef = useRef(null);
  const selectionRef = useRef(null);
  const meshRef = useRef(null);
  const prevHoverRef = useRef(null);
  const tempMatrix = useRef(new THREE.Matrix4()).current;
  const currentScaleRef = useRef(new Map());
  const targetScaleRef = useRef(new Map());
  const dirtyRef = useRef(new Set());

  const positions = useMemo(() => {
    const count =
      typeof visibleLayerCount === "number"
        ? Math.min(Math.max(visibleLayerCount, 1), LAYERS.length)
        : LAYERS.length;
    const arr = [];
    let globalId = 1;
    LAYERS.slice(0, count).forEach((layer, layerIndex) => {
      for (let localId = 1; localId <= layer.slots; localId++) {
        const [x, y, z] = getPositionById(localId, layer.radius, layer.slots);
        arr.push({
          index: arr.length,
          id: localId,
          globalId,
          layerIndex,
          layer,
          position: [x, y, z],
        });
        globalId += 1;
      }
    });
    return arr;
  }, [visibleLayerCount]);

  const specialSlot = useMemo(
    () => positions.find((p) => p.globalId === SPECIAL_MODEL_ID),
    [positions]
  );

  const isSpecialHovered =
    specialSlot && hoveredInstanceId === specialSlot.index;
  const isSpecialActive = activeGlobalId === SPECIAL_MODEL_ID;

  const rawUserModel = useGLTF(
    "https://ekza.io/ipfs/QmRjJ4CUVXNrqT17DaKcBotJCaw7hh4nodPrr7DMW2XvTm"
  );
  const fittedUserModel = useMemo(
    () => (rawUserModel?.scene ? fitModelToBox(rawUserModel.scene, CELL_SIZE) : null),
    [rawUserModel]
  );

  const applyTransform = useCallback(
    (slot, scale = 1) => {
      if (!meshRef.current || !slot) return;
      if (slot.globalId === SPECIAL_MODEL_ID) {
        tempMatrix.makeTranslation(9999, 9999, 9999);
      } else {
        tempMatrix.compose(
          new THREE.Vector3(...slot.position),
          new THREE.Quaternion(),
          new THREE.Vector3(scale, scale, scale)
        );
      }
      meshRef.current.setMatrixAt(slot.index, tempMatrix);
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
    if (!activeGlobalId) {
      focusRef.current = null;
      return;
    }
    const slot = positions.find((p) => p.globalId === activeGlobalId);
    if (!slot) return;

    const target = new THREE.Vector3(...slot.position);
    const dir = target.clone().normalize();
    const distance = target.length() + 5;
    const desiredPos = dir.multiplyScalar(distance);

    focusRef.current = { target, desiredPos };
  }, [activeGlobalId, positions]);

  useFrame(() => {
    if (!focusRef.current) return;
    const { target, desiredPos } = focusRef.current;

    camera.position.lerp(desiredPos, 0.08);
    camera.lookAt(target);

    if (controls && controls.target) {
      controls.target.lerp(target, 0.08);
      controls.update();
    }

    if (camera.position.distanceTo(desiredPos) < 0.01) {
      camera.position.copy(desiredPos);
      if (controls && controls.target) {
        controls.target.copy(target);
        controls.update();
      }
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
      {/* Subtle center sphere so the space is not empty */}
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
        args={[null, null, positions.length]}
        frustumCulled={false}
        onPointerMove={(e) => {
          e.stopPropagation();
          const nextId = e.instanceId;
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
        onPointerOut={(e) => {
          e.stopPropagation();
          if (prevHoverRef.current != null) {
            targetScaleRef.current.set(prevHoverRef.current, 1);
            dirtyRef.current.add(prevHoverRef.current);
          }
          prevHoverRef.current = null;
          setHoveredInstanceId(null);
        }}
        onClick={(e) => {
          e.stopPropagation();
          const index = e.instanceId;
          const slot = positions[index];
          if (slot && onSelectSlot) {
            onSelectSlot(slot);
          }
        }}
      >
        <sphereGeometry args={[CELL_SIZE / 3, 18, 8]} />
        <meshBasicMaterial color="#4FD1C5" wireframe />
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

          <mesh visible={!!(isSpecialHovered || isSpecialActive)} raycast={null}>
            <sphereGeometry args={[(CELL_SIZE * 1.05) / 2, 8, 8]} />
            <meshBasicMaterial color="#22C55E" wireframe />
          </mesh>
        </group>
      )}

      <mesh ref={selectionRef} visible={false} raycast={null}>
        <sphereGeometry args={[CELL_SIZE / 2, 8, 8]} />
        <meshStandardMaterial color="#22C55E" />
      </mesh>
    </group>
  );
}

