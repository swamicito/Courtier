"use client";

import { useMemo, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import * as THREE from "three";

const LINE = "#d8e94e";

function deterministicUnit(seed: number) {
  const value = Math.sin(seed * 12.9898) * 43758.5453;
  return value - Math.floor(value);
}

function CourtLines() {
  const material = useMemo(() => new THREE.MeshBasicMaterial({ color: LINE, transparent: true, opacity: 0.85, toneMapped: false }), []);
  const lines = useMemo(() => {
    // Doubles court: 78ft x 36ft scaled to units. Net at z=0, length along z.
    const specs: Array<[number, number, number, number]> = []; // [cx, cz, width, depth]
    const t = 0.035;
    const push = (cx: number, cz: number, w: number, d: number) => specs.push([cx, cz, w, d]);
    const halfLen = 3.9; // 39ft each side
    const doublesW = 1.8; // 36ft -> 3.6 wide total, half 1.8
    const singlesW = 1.35; // 27ft -> half 1.35
    const serviceZ = 2.1; // 21ft from net
    // baselines
    push(0, -halfLen, doublesW * 2, t);
    push(0, halfLen, doublesW * 2, t);
    // doubles sidelines
    push(-doublesW, 0, t, halfLen * 2);
    push(doublesW, 0, t, halfLen * 2);
    // singles sidelines
    push(-singlesW, 0, t, halfLen * 2);
    push(singlesW, 0, t, halfLen * 2);
    // service lines
    push(0, -serviceZ, singlesW * 2, t);
    push(0, serviceZ, singlesW * 2, t);
    // center service line
    push(0, -serviceZ / 2, t, serviceZ);
    push(0, serviceZ / 2, t, serviceZ);
    // net
    push(0, 0, doublesW * 2 + 0.3, t * 1.4);
    return specs;
  }, []);
  return (
    <group>
      {lines.map(([cx, cz, w, d], i) => (
        <mesh key={i} position={[cx, 0, cz]} material={material}>
          <boxGeometry args={[w, 0.02, d]} />
        </mesh>
      ))}
    </group>
  );
}

function GlowBall() {
  const ref = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (!ref.current) return;
    const t = clock.getElapsedTime() * 0.32;
    ref.current.position.set(Math.sin(t) * 1.15, 0.55 + Math.sin(t * 1.7) * 0.28, Math.cos(t * 0.7) * 1.4);
  });
  return (
    <group ref={ref}>
      <mesh>
        <sphereGeometry args={[0.09, 24, 24]} />
        <meshBasicMaterial color={LINE} toneMapped={false} />
      </mesh>
      <mesh scale={2.6}>
        <sphereGeometry args={[0.09, 16, 16]} />
        <meshBasicMaterial color={LINE} transparent opacity={0.12} depthWrite={false} />
      </mesh>
    </group>
  );
}

function Particles({ count = 220 }: { count?: number }) {
  const ref = useRef<THREE.Points>(null);
  const geometry = useMemo(() => {
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      positions[i * 3] = (deterministicUnit(i + 1) - 0.5) * 9;
      positions[i * 3 + 1] = deterministicUnit(i + 401) * 3.2 - 0.4;
      positions[i * 3 + 2] = (deterministicUnit(i + 801) - 0.5) * 9;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    return geo;
  }, [count]);
  useFrame(({ clock }) => {
    if (ref.current) ref.current.rotation.y = clock.getElapsedTime() * 0.014;
  });
  return (
    <points ref={ref} geometry={geometry}>
      <pointsMaterial color="#aeba8a" size={0.022} transparent opacity={0.5} sizeAttenuation depthWrite={false} />
    </points>
  );
}

function Rig({ children }: { children: React.ReactNode }) {
  const group = useRef<THREE.Group>(null);
  useFrame(({ pointer, clock }) => {
    if (!group.current) return;
    const targetX = 0.52 + pointer.y * 0.06;
    const targetZ = pointer.x * 0.14 + Math.sin(clock.getElapsedTime() * 0.1) * 0.02;
    group.current.rotation.x = THREE.MathUtils.lerp(group.current.rotation.x, targetX, 0.045);
    group.current.rotation.z = THREE.MathUtils.lerp(group.current.rotation.z, targetZ, 0.045);
    group.current.position.y = Math.sin(clock.getElapsedTime() * 0.4) * 0.045 - 0.35;
  });
  return <group ref={group}>{children}</group>;
}

export function HeroScene() {
  return (
    <Canvas
      camera={{ position: [0, 1.9, 4.6], fov: 42 }}
      dpr={[1, 1.75]}
      gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
      style={{ position: "absolute", inset: 0 }}
    >
      <Rig>
        <CourtLines />
        <GlowBall />
        <Particles />
      </Rig>
      <fog attach="fog" args={["#07100b", 5.5, 10.5]} />
    </Canvas>
  );
}
