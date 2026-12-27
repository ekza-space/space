import { appConfig, getSocketUrl } from "../../config/appConfig";
import { tr } from "../../i18n";
import PropModel from "../props/Model";
import { referencedProp } from "../props/catalog";
import {
  Component,
  createContext,
  useContext,
  useState,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  type ReactNode,
  type RefObject,
  type MutableRefObject,
} from "react";
import { Html, TransformControls } from "@react-three/drei";
import * as THREE from "three";
import { MODEL_LIMITS, ModelLoadQueue, RoomModelPool } from "./roomModelPool";
import { cloneRoomModel, loadRoomModel } from "./roomModel";
import { ipfsGatewayUrl } from "../../utils/ipfsGateway";
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import type { TransformControls as TransformControlsImpl } from "three-stdlib";
import type { RoomAssetInstance, RoomTransformMode } from "./types";
import type { Vector3Tuple } from "../../world/types";
import { ExperienceStage, useExperience } from "../../experiences/ExperienceHost";

type RoomObjectsProps = {
  roomId?: string;
  editing: boolean;
  nearbyGameId: string | null;
  objects: RoomAssetInstance[];
  selectedObjectId: string | null;
  transformMode: RoomTransformMode;
  onSelectObject: (id: string | null) => void;
  onUpdateObject: (
    id: string,
    patch: Partial<RoomAssetInstance>,
    options?: { pushHistory?: boolean }
  ) => void;
  onTransformInteractionStart?: () => void;
  onTransformInteractionEnd?: () => void;
  onTransformCommit?: () => void;
  onTransformStart?: () => void;
  onTransformEnd?: () => void;
  isTransforming?: boolean;
};

const toTuple = (vector: THREE.Vector3): Vector3Tuple => [
  Number(vector.x.toFixed(2)),
  Number(vector.y.toFixed(2)),
  Number(vector.z.toFixed(2)),
];

const SCALE_CENTER_HANDLE_SIZE = 0.24;

type TransformControlsWithPrivateGizmo = {
  gizmo?: { gizmo?: Record<string, THREE.Object3D> };
  _gizmo?: { gizmo?: Record<string, THREE.Object3D> };
};

type TransformControlsWithInteractionState = {
  axis?: string | null;
  dragging?: boolean;
};

const fixRedTranslateArrowDirection = (
  controls: TransformControlsImpl | null
) => {
  const controlsWithGizmo =
    controls as unknown as TransformControlsWithPrivateGizmo | null;
  const translateGizmo =
    controlsWithGizmo?.gizmo?.gizmo?.translate ??
    controlsWithGizmo?._gizmo?.gizmo?.translate;

  if (!translateGizmo) return;

  translateGizmo.traverse((node: THREE.Object3D) => {
    if (node.name !== "X") return;
    if (!(node instanceof THREE.Mesh)) return;
    if (node.geometry?.type !== "ConeGeometry") return;

    const baseRotationZ =
      typeof node.userData.ekzaBaseRotationZ === "number"
        ? node.userData.ekzaBaseRotationZ
        : node.rotation.z;
    node.userData.ekzaBaseRotationZ = baseRotationZ;
    node.rotation.z = baseRotationZ + Math.PI;
  });
};

// Subscribe only the selected gizmo, rather than every placement in the room.
function TranslateGizmo({ controls }: { controls: RefObject<TransformControlsImpl | null> }) {
  useFrame(() => fixRedTranslateArrowDirection(controls.current));
  return null;
}

function PrimitiveGeometry({ kind }: { kind: RoomAssetInstance["kind"] }) {
  if (kind === "cube") return <boxGeometry args={[1, 1, 1]} />;
  if (kind === "torus") return <torusGeometry args={[0.55, 0.18, 16, 48]} />;
  if (kind === "cone") return <coneGeometry args={[0.55, 1.2, 32]} />;
  if (kind === "link") return <boxGeometry args={[1, 0.2, 1]} />;
  return <sphereGeometry args={[0.6, 32, 16]} />;
}

const modelLoads = new ModelLoadQueue();
const ModelPool = createContext<RoomModelPool<THREE.Object3D> | null>(null);

function ModelPlaceholder({ failed = false }) {
  return (
    <mesh userData={{ ekzaModelError: failed }}>
      <boxGeometry args={[1, 1, 1]} />
      <meshBasicMaterial color={failed ? "#ef704c" : "#8edaf7"} wireframe />
    </mesh>
  );
}

class ModelBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? <ModelPlaceholder failed /> : this.props.children; }
}

function ImportedModel({ dataUrl, objectId }: { dataUrl: string; objectId: string }) {
  const pool = useContext(ModelPool);
  const [scene, setScene] = useState<THREE.Object3D | null>();
  const resolvedUrl = dataUrl.startsWith("ipfs://")
    ? ipfsGatewayUrl(dataUrl.slice("ipfs://".length))
    : dataUrl;

  useEffect(() => {
    if (!pool) throw new Error("Missing model pool");
    let removed = false;
    let instance: ReturnType<typeof cloneRoomModel> | undefined;
    const handle = pool.acquire(resolvedUrl);
    handle.ready.then((source) => {
      if (removed) return;
      instance = cloneRoomModel(source, objectId);
      setScene(instance.scene);
    }).catch(() => {
      handle.release();
      if (!removed) setScene(null);
    });
    return () => {
      removed = true;
      instance?.dispose();
      handle.release();
    };
  }, [pool, resolvedUrl, objectId]);

  if (!scene) return <ModelPlaceholder failed={scene === null} />;
  return <primitive object={scene} dispose={null} />;
}

const LINK_COLLIDER_COLOR = "#06b6d4";
const LINK_COLLIDER_OPACITY = 0.18;

function ScaleCenterHandle({
  targetRef,
  visible,
}: {
  targetRef: MutableRefObject<THREE.Group>;
  visible: boolean;
}) {
  const handleRef = useRef<THREE.Group>(null);
  const camera = useThree((state) => state.camera);

  useFrame(() => {
    const handle = handleRef.current;
    const target = targetRef.current;
    if (!handle || !target || !visible) return;

    target.getWorldPosition(handle.position);
    handle.quaternion.copy(camera.quaternion);
  });

  if (!visible) return null;

  return (
    <group ref={handleRef} renderOrder={30}>
      <mesh raycast={() => null} renderOrder={30}>
        <boxGeometry
          args={[
            SCALE_CENTER_HANDLE_SIZE * 1.35,
            SCALE_CENTER_HANDLE_SIZE * 1.35,
            0.025,
          ]}
        />
        <meshBasicMaterial
          color="#020617"
          depthTest={false}
          transparent
          opacity={0.92}
        />
      </mesh>
      <mesh raycast={() => null} renderOrder={31}>
        <boxGeometry
          args={[
            SCALE_CENTER_HANDLE_SIZE,
            SCALE_CENTER_HANDLE_SIZE,
            0.035,
          ]}
        />
        <meshBasicMaterial
          color="#f8fafc"
          depthTest={false}
          transparent
          opacity={0.95}
        />
      </mesh>
    </group>
  );
}

function RoomObject({
  object,
  editing,
  nearby,
  selected,
  transformMode,
  onSelectObject,
  onUpdateObject,
  onTransformInteractionStart,
  onTransformInteractionEnd,
  onTransformCommit,
  onTransformStart,
  onTransformEnd,
  isTransforming,
}: {
  object: RoomAssetInstance;
  editing: boolean;
  nearby: boolean;
  selected: boolean;
  transformMode: RoomTransformMode;
  onSelectObject: (id: string) => void;
  onUpdateObject: (
    id: string,
    patch: Partial<RoomAssetInstance>,
    options?: { pushHistory?: boolean }
  ) => void;
  onTransformInteractionStart?: () => void;
  onTransformInteractionEnd?: () => void;
  onTransformCommit?: () => void;
  onTransformStart?: () => void;
  onTransformEnd?: () => void;
  isTransforming?: boolean;
}) {
  const experience = useExperience();
  const playingHere = experience.active && experience.instanceId === object.id;
  const openGame = () => {
    if (object.releaseId) experience.open(object.releaseId, object.id, object.manifestUrl);
  };
  const groupRef = useRef<THREE.Group>(null!);
  const transformControlsRef = useRef<TransformControlsImpl>(null);
  const transformInteractionActiveRef = useRef(false);

  useEffect(() => {
    const group = groupRef.current;
    if (!group) return;
    group.position.set(...object.position);
    group.rotation.set(...object.rotation);
    group.scale.set(...object.scale);
  }, [object.position, object.rotation, object.scale]);

  const persistTransform = useCallback(() => {
    const group = groupRef.current;
    if (!group) return;
    onUpdateObject(
      object.id,
      {
        position: toTuple(group.position),
        rotation: toTuple(
          new THREE.Vector3(
            group.rotation.x,
            group.rotation.y,
            group.rotation.z
          )
        ),
        scale: toTuple(group.scale),
      },
      { pushHistory: false }
    );
  }, [object.id, onUpdateObject]);

  const beginTransform = useCallback(() => {
    if (transformInteractionActiveRef.current) return;
    transformInteractionActiveRef.current = true;
    onTransformStart?.();
    onTransformInteractionStart?.();
  }, [onTransformInteractionStart, onTransformStart]);

  const finishTransform = useCallback(() => {
    if (!transformInteractionActiveRef.current) return;
    transformInteractionActiveRef.current = false;
    onTransformInteractionEnd?.();
    persistTransform();
    onTransformCommit?.();
    onTransformEnd?.();
  }, [
    onTransformCommit,
    onTransformEnd,
    onTransformInteractionEnd,
    persistTransform,
  ]);

  const cancelTransform = useCallback(() => {
    const controls = transformControlsRef.current as unknown as
      | TransformControlsWithInteractionState
      | null;
    // three-stdlib does not handle native pointercancel. Clear its runtime
    // interaction state as well as Core's state so the next drag can start.
    if (controls) {
      controls.dragging = false;
      controls.axis = null;
    }
    finishTransform();
  }, [finishTransform]);

  useEffect(() => {
    if (!selected) {
      cancelTransform();
      return;
    }

    window.addEventListener("pointercancel", cancelTransform);
    window.addEventListener("blur", cancelTransform);
    return () => {
      window.removeEventListener("pointercancel", cancelTransform);
      window.removeEventListener("blur", cancelTransform);
    };
  }, [cancelTransform, selected]);

  const isModel = object.kind === "model" && object.modelDataUrl;
  const prop = isModel ? referencedProp(isModel) : undefined;
  const mesh = (
    <group
      ref={groupRef}
      position={object.position}
      rotation={object.rotation}
      scale={object.scale}
      userData={{ ekzaRoomObject: true, ekzaRoomObjectId: object.id }}
      onClick={!editing && object.kind !== "experience" ? undefined : (event: ThreeEvent<MouseEvent>) => {
        if (isTransforming || experience.active) return;
        event.stopPropagation();
        if (editing) onSelectObject(object.id);
        else openGame();
      }}
    >
      {object.kind === "experience" && object.releaseId ? (
        <>
          {playingHere ? (
            <ExperienceStage instanceId={object.id} releaseId={object.releaseId} />
          ) : (
            <>
              <mesh position={[0, -0.31, 0]} castShadow receiveShadow>
                <cylinderGeometry args={[0.88, 0.73, 0.22, 6]} />
                <meshStandardMaterial color="#292420" metalness={0.65} roughness={0.35} />
              </mesh>
              <mesh rotation={[0.18, 0.53, 0.2]} castShadow>
                <octahedronGeometry args={[0.49, 0]} />
                <meshStandardMaterial color="#f8cc8c" emissive="#e69636" emissiveIntensity={0.65} metalness={0.35} />
              </mesh>
              {nearby && !editing && !experience.active && (
                <Html center position={[0, 0.78, 0]} zIndexRange={[850, 100]} occlude>
                  <button type="button" onClick={(event) => {
                    event.stopPropagation();
                    openGame();
                  }} className="min-h-[44px] whitespace-nowrap rounded-lg border border-amber-200/50 bg-black/85 px-3 text-sm text-amber-100">
                    {tr("Play ·")} {object.label}
                  </button>
                </Html>
              )}
            </>
          )}
        </>
      ) : prop ? (
        <PropModel item={prop} />
      ) : isModel ? (
        <ModelBoundary key={object.modelDataUrl}>
          <ImportedModel dataUrl={object.modelDataUrl!} objectId={object.id} />
        </ModelBoundary>
      ) : (
        <mesh
          castShadow
          receiveShadow
          userData={{
            ekzaRoomObject: true,
            ekzaRoomObjectId: object.id,
          }}
        >
          <PrimitiveGeometry kind={object.kind} />
          <meshStandardMaterial
            color={object.kind === "link" ? LINK_COLLIDER_COLOR : object.color}
            emissive={selected ? object.color : "#000000"}
            emissiveIntensity={selected ? 0.2 : 0}
            roughness={0.45}
            transparent={object.kind === "link"}
            opacity={object.kind === "link" ? LINK_COLLIDER_OPACITY : 1}
          />
        </mesh>
      )}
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
    <>
      {mesh}
      <TransformControls
        ref={transformControlsRef}
        object={groupRef}
        mode={transformMode}
        space={transformMode === "translate" ? "world" : "local"}
        onMouseDown={beginTransform}
        onMouseUp={finishTransform}
        onObjectChange={persistTransform}
      />
      {transformMode === "translate" && <TranslateGizmo controls={transformControlsRef} />}
      <ScaleCenterHandle
        targetRef={groupRef}
        visible={transformMode === "scale"}
      />
    </>
  );
}

export default function RoomObjects({
  roomId,
  editing,
  nearbyGameId,
  objects,
  selectedObjectId,
  transformMode,
  onSelectObject,
  onUpdateObject,
  onTransformInteractionStart,
  onTransformInteractionEnd,
  onTransformCommit,
  onTransformStart,
  onTransformEnd,
  isTransforming = false,
}: RoomObjectsProps) {
  const pool = useMemo(() => new RoomModelPool((url, signal) => {
    if (!url.startsWith("ekza:asset:")) return loadRoomModel(url, signal);
    const hash = url.slice("ekza:asset:".length);
    if (!roomId || !/^[0-9a-f]{64}$/.test(hash)) throw new Error("Invalid room asset");
    const host = new URL(getSocketUrl() || "/", window.location.origin);
    // Use the same-origin rewrite for the hosted service and direct REST on custom room servers.
    const origin = host.origin === appConfig.realtime.productionSocketUrl ? window.location.origin : host.origin;
    const target = new URL("/api/v1/room-assets/" + encodeURIComponent(roomId) + "/" + hash, origin);
    return loadRoomModel(target.href, signal, true);
  }, MODEL_LIMITS.timeoutMs, modelLoads), [roomId]);
  return (
    <group
      onPointerMissed={editing ? () => {
        if (!isTransforming) onSelectObject(null);
      } : undefined}
    >
      <ModelPool.Provider value={pool}>
        {objects.map((object) => (
          <RoomObject
            key={object.id}
            object={object}
            editing={editing}
            nearby={nearbyGameId === object.id}
            selected={object.id === selectedObjectId}
            transformMode={transformMode}
            onSelectObject={onSelectObject}
            onUpdateObject={onUpdateObject}
            onTransformInteractionStart={onTransformInteractionStart}
            onTransformInteractionEnd={onTransformInteractionEnd}
            onTransformCommit={onTransformCommit}
            onTransformStart={onTransformStart}
            onTransformEnd={onTransformEnd}
            isTransforming={isTransforming}
          />
        ))}
      </ModelPool.Provider>
    </group>
  );
}
