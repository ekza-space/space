import React, { useMemo, useState, useEffect, useRef } from "react";
import { useThree, useFrame, useLoader } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { pointOnSphere, pointInSphere } from "./layout";
import { fitModelToBox } from "./modelUtils";

// @ts-nocheck

const LAYERS = [
  { name: "inner", slots: 777, radius: 2.5, wireColor: "#4FD1C5" },
  { name: "outer", slots: 1000, radius: 10.3, wireColor: "#38BDF8" },
  { name: "outer", slots: 1000, radius: 20.3, wireColor: "#38BDF8" },
];

const LAYOUT_MODE = "surface"; // "surface" | "volume"
const SPECIAL_MODEL_ID = 27;
const CELL_SIZE = 0.2;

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
  const tempMatrix = useRef(new THREE.Matrix4()).current;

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

  useEffect(() => {
    if (!meshRef.current) return;
    positions.forEach((slot, index) => {
      if (slot.globalId === SPECIAL_MODEL_ID) {
        tempMatrix.makeTranslation(9999, 9999, 9999);
      } else {
        tempMatrix.makeTranslation(
          slot.position[0],
          slot.position[1],
          slot.position[2]
        );
      }
      meshRef.current.setMatrixAt(index, tempMatrix);
    });
    meshRef.current.instanceMatrix.needsUpdate = true;
  }, [positions, tempMatrix]);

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

  return (
    <group>
      <instancedMesh
        ref={meshRef}
        args={[null, null, positions.length]}
        frustumCulled={false}
        onPointerMove={(e) => {
          e.stopPropagation();
          setHoveredInstanceId(e.instanceId);
        }}
        onPointerOut={(e) => {
          e.stopPropagation();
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

