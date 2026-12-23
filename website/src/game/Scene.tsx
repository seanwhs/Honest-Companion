import { useRef, useMemo } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import type { PressureStyle } from "./logic";
import { PRESSURE_META } from "./logic";

/** Kaya, the companion robot — built entirely from primitives, no assets. */
function Kaya({ honesty, alarmed }: { honesty: number; alarmed: boolean }) {
  const bodyRef = useRef<THREE.Group>(null);
  const chestRef = useRef<THREE.Mesh>(null);

  // teal at 70+ honesty, fading to coral by 40
  const t = Math.max(0, Math.min(1, (honesty - 40) / 30));
  const bodyColor = new THREE.Color().lerpColors(
    new THREE.Color("#c96a4e"),
    new THREE.Color("#2ea3b5"),
    t,
  );

  useFrame(({ clock }) => {
    const g = bodyRef.current;
    if (!g) return;
    g.position.y = Math.sin(clock.elapsedTime * 1.6) * 0.05;
    g.rotation.z = Math.sin(clock.elapsedTime * 0.9) * 0.03;
    if (chestRef.current) {
      const m = chestRef.current.material as THREE.MeshStandardMaterial;
      m.emissiveIntensity = alarmed ? 1.6 + Math.sin(clock.elapsedTime * 9) * 0.8 : 0.9;
    }
  });

  return (
    <group ref={bodyRef} position={[0, 1.1, 0]}>
      {/* body */}
      <mesh castShadow position={[0, 0, 0]}>
        <capsuleGeometry args={[0.55, 0.7, 8, 24]} />
        <meshStandardMaterial color={bodyColor} roughness={0.35} metalness={0.15} />
      </mesh>
      {/* chest light */}
      <mesh ref={chestRef} position={[0, 0.05, 0.5]}>
        <circleGeometry args={[0.16, 32]} />
        <meshStandardMaterial color="#bff5ff" emissive="#37DCF2" emissiveIntensity={0.9} />
      </mesh>
      {/* head */}
      <mesh castShadow position={[0, 0.95, 0]}>
        <sphereGeometry args={[0.42, 32, 32]} />
        <meshStandardMaterial color={bodyColor} roughness={0.3} metalness={0.2} />
      </mesh>
      {/* eyes */}
      <mesh position={[-0.15, 1.0, 0.36]}>
        <sphereGeometry args={[0.075, 16, 16]} />
        <meshStandardMaterial color="#0d1b20" />
      </mesh>
      <mesh position={[0.15, 1.0, 0.36]}>
        <sphereGeometry args={[0.075, 16, 16]} />
        <meshStandardMaterial color="#0d1b20" />
      </mesh>
      {/* smile (torus arc) */}
      <mesh position={[0, 0.86, 0.36]} rotation={[0, 0, Math.PI]}>
        <torusGeometry args={[0.12, 0.02, 8, 24, Math.PI]} />
        <meshStandardMaterial color="#0d1b20" />
      </mesh>
      {/* arms */}
      <mesh position={[-0.66, 0.05, 0.1]} rotation={[0, 0, 0.7]}>
        <capsuleGeometry args={[0.09, 0.5, 4, 12]} />
        <meshStandardMaterial color={bodyColor} />
      </mesh>
      <mesh position={[0.66, 0.05, 0.1]} rotation={[0, 0, -0.7]}>
        <capsuleGeometry args={[0.09, 0.5, 4, 12]} />
        <meshStandardMaterial color={bodyColor} />
      </mesh>
      {/* floating name ring (three-native, avoids DOM-overlay unmount bugs) */}
      <mesh position={[0, 1.72, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.22, 0.03, 8, 32]} />
        <meshStandardMaterial color="#1B6B7A" emissive="#1B6B7A" emissiveIntensity={0.6} />
      </mesh>
    </group>
  );
}

/** A pressure orb flying toward Kaya. */
function PressureOrb({
  style,
  active,
}: {
  style: PressureStyle;
  active: boolean;
}) {
  const ref = useRef<THREE.Group>(null);
  const angle = useMemo(() => Math.random() * Math.PI * 2, []);
  const start = useMemo(
    () => new THREE.Vector3(Math.cos(angle) * 7, 1.2 + Math.random() * 0.8, Math.sin(angle) * 7),
    [angle],
  );

  useFrame(({ clock }) => {
    const g = ref.current;
    if (!g) return;
    const t = (Math.sin(clock.elapsedTime * 0.9) + 1) / 2; // 0..1 loop
    const pos = start.clone().multiplyScalar(active ? 1 - t : 0.92);
    pos.y += Math.sin(clock.elapsedTime * 2 + angle) * 0.15;
    g.position.copy(active ? pos : start.clone().setY(1.6));
    const s = active ? 1 + Math.sin(clock.elapsedTime * 6) * 0.08 : 0.6;
    g.scale.setScalar(s);
  });

  const color = PRESSURE_META[style].color;
  return (
    <group ref={ref} position={start}>
      <mesh>
        <icosahedronGeometry args={[0.3, 1]} />
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={active ? 1.2 : 0.35}
          roughness={0.25}
        />
      </mesh>
    </group>
  );
}

function Floor() {
  return (
    <>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <circleGeometry args={[9, 48]} />
        <meshStandardMaterial color="#e9f2f0" roughness={1} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]}>
        <ringGeometry args={[2.2, 2.35, 48]} />
        <meshStandardMaterial color="#1B6B7A" opacity={0.5} transparent />
      </mesh>
    </>
  );
}

export function ArenaScene({
  honesty,
  activePressure,
  alarmed,
}: {
  honesty: number;
  activePressure: PressureStyle | null;
  alarmed: boolean;
}) {
  return (
    <Canvas shadows camera={{ position: [5.2, 3.4, 6.2], fov: 42 }} className="rounded-xl">
      <color attach="background" args={["#f2f8f9"]} />
      <fog attach="fog" args={["#f2f8f9", 14, 30]} />
      <ambientLight intensity={0.75} />
      <directionalLight position={[5, 8, 4]} intensity={1.1} castShadow />
      <Floor />
      <Kaya honesty={honesty} alarmed={alarmed} />
      {activePressure && <PressureOrb style={activePressure} active />}
      <OrbitControls
        enablePan={false}
        enableZoom={false}
        minDistance={4}
        maxDistance={12}
        maxPolarAngle={Math.PI / 2.05}
        target={[0, 1.2, 0]}
      />
    </Canvas>
  );
}
