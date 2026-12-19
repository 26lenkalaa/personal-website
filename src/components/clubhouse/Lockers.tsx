"use client";

import { RoundedBox } from "@react-three/drei";
import { site } from "@/content/site";
import { C, body, display, useCanvasTexture } from "./helpers";
import { Hotspot } from "./Hotspot";

const N = 5;
const LW = 0.86;
const LH = 2.15;
const LD = 0.55;
const GAP = 0.04;
const MINE = 2; // the open locker in the middle
const NUMBERS = [7, 23, site.number, 4, 11];

function Jersey() {
  const tex = useCanvasTexture(512, 600, (ctx, w) => {
    // Shirt seen from the back
    ctx.fillStyle = C.kit;
    ctx.beginPath();
    ctx.moveTo(150, 30);
    ctx.quadraticCurveTo(256, 70, 362, 30);
    ctx.lineTo(500, 110);
    ctx.lineTo(450, 230);
    ctx.lineTo(395, 205);
    ctx.lineTo(400, 590);
    ctx.lineTo(112, 590);
    ctx.lineTo(117, 205);
    ctx.lineTo(62, 230);
    ctx.lineTo(12, 110);
    ctx.closePath();
    ctx.fill();
    // Sleeve cuffs and collar
    ctx.strokeStyle = C.chalk;
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.moveTo(500, 110);
    ctx.lineTo(450, 230);
    ctx.moveTo(12, 110);
    ctx.lineTo(62, 230);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(165, 36);
    ctx.quadraticCurveTo(256, 76, 347, 36);
    ctx.stroke();

    ctx.fillStyle = C.chalk;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const surname = site.name.split(" ").slice(-1)[0].toUpperCase();
    ctx.font = `600 54px ${body()}`;
    ctx.fillText(surname, w / 2, 150);
    ctx.font = `290px ${display()}`;
    ctx.fillText(String(site.number), w / 2, 370);
  });
  return (
    <mesh position={[0, 1.38, -LD / 2 + 0.12]}>
      <planeGeometry args={[0.66, 0.77]} />
      <meshStandardMaterial map={tex} transparent roughness={0.7} side={2} />
    </mesh>
  );
}

function NameRail() {
  const tex = useCanvasTexture(2048, 96, (ctx, w, h) => {
    ctx.fillStyle = "#0d1320";
    ctx.fillRect(0, 0, w, h);
    const slot = w / N;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    NUMBERS.forEach((n, i) => {
      const mine = i === MINE;
      if (mine) {
        ctx.fillStyle = C.kit;
        ctx.fillRect(i * slot + 8, 8, slot - 16, h - 16);
      }
      ctx.fillStyle = C.chalk;
      ctx.font = `60px ${display()}`;
      ctx.fillText(String(n).padStart(2, "0"), i * slot + slot / 2, h / 2 + 2);
    });
  });
  const width = N * LW + (N - 1) * GAP;
  return (
    <mesh position={[0, LH + 0.1, LD / 2 - 0.01]}>
      <boxGeometry args={[width, 0.12, 0.02]} />
      <meshStandardMaterial attach="material-4" map={tex} roughness={0.5} />
      <meshStandardMaterial attach="material-0" color="#0d1320" />
      <meshStandardMaterial attach="material-1" color="#0d1320" />
      <meshStandardMaterial attach="material-2" color="#0d1320" />
      <meshStandardMaterial attach="material-3" color="#0d1320" />
      <meshStandardMaterial attach="material-5" color="#0d1320" />
    </mesh>
  );
}

function Door({ tone }: { tone: string }) {
  return (
    <group>
      <mesh castShadow>
        <boxGeometry args={[LW - 0.04, LH - 0.06, 0.025]} />
        <meshStandardMaterial color={tone} metalness={0.55} roughness={0.45} />
      </mesh>
      {/* vents */}
      {[0, 1, 2, 3].map((i) => (
        <mesh key={i} position={[0, LH / 2 - 0.22 - i * 0.06, 0.014]}>
          <boxGeometry args={[LW * 0.55, 0.02, 0.005]} />
          <meshStandardMaterial color="#090d16" />
        </mesh>
      ))}
      {/* handle */}
      <mesh position={[LW / 2 - 0.12, 0, 0.025]}>
        <boxGeometry args={[0.03, 0.16, 0.03]} />
        <meshStandardMaterial color="#c9ced8" metalness={1} roughness={0.25} />
      </mesh>
    </group>
  );
}

function Locker({ index }: { index: number }) {
  const x = (index - (N - 1) / 2) * (LW + GAP);
  const mine = index === MINE;
  const tone = index % 2 ? C.metal : C.metalDark;
  return (
    <group position={[x, 0, 0]}>
      {/* body: an open-front box built from panels so the inside is visible */}
      <mesh position={[0, LH / 2, -LD / 2 + 0.01]} receiveShadow>
        <boxGeometry args={[LW, LH, 0.02]} />
        <meshStandardMaterial color={mine ? "#0c111c" : tone} roughness={0.7} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[(s * LW) / 2, LH / 2, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.02, LH, LD]} />
          <meshStandardMaterial color={tone} metalness={0.5} roughness={0.5} />
        </mesh>
      ))}
      <mesh position={[0, LH, 0]}>
        <boxGeometry args={[LW, 0.02, LD]} />
        <meshStandardMaterial color={tone} />
      </mesh>
      <mesh position={[0, 0.06, 0]}>
        <boxGeometry args={[LW, 0.12, LD]} />
        <meshStandardMaterial color="#0a0e17" />
      </mesh>

      {mine ? (
        <>
          {/* Door swung open on its left hinge */}
          <group position={[-LW / 2 + 0.02, LH / 2, LD / 2]} rotation-y={-1.95}>
            <group position={[(LW - 0.04) / 2, 0, 0]}>
              <Door tone={C.metal} />
            </group>
          </group>
          {/* Top shelf, hanger rail and the light inside */}
          <mesh position={[0, 1.88, 0]}>
            <boxGeometry args={[LW - 0.04, 0.02, LD - 0.04]} />
            <meshStandardMaterial color={tone} />
          </mesh>
          <mesh position={[0, 1.8, -0.02]} rotation-z={Math.PI / 2}>
            <cylinderGeometry args={[0.008, 0.008, LW - 0.04]} />
            <meshStandardMaterial color="#c9ced8" metalness={1} roughness={0.3} />
          </mesh>
          <mesh position={[0, LH - 0.03, 0.1]}>
            <boxGeometry args={[LW - 0.1, 0.015, 0.03]} />
            <meshBasicMaterial color={[3, 2.7, 2.2]} toneMapped={false} />
          </mesh>
          <pointLight position={[0, 1.9, 0.15]} intensity={1.2} distance={2} color="#ffe3b8" />
          <Jersey />
          {/* Boots */}
          {[-0.12, 0.12].map((bx) => (
            <group key={bx} position={[bx, 0.17, 0]}>
              <RoundedBox args={[0.1, 0.09, 0.27]} radius={0.035}>
                <meshStandardMaterial color="#0b0b0f" roughness={0.4} />
              </RoundedBox>
              <mesh position={[0.051, 0, 0]}>
                <boxGeometry args={[0.002, 0.03, 0.18]} />
                <meshBasicMaterial color={C.kit} />
              </mesh>
            </group>
          ))}
        </>
      ) : (
        <group position={[0, LH / 2, LD / 2]}>
          <Door tone={tone} />
        </group>
      )}
    </group>
  );
}

function Bench() {
  return (
    <group position={[0, 0, 1.15]}>
      <mesh position={[0, 0.45, 0]} castShadow receiveShadow>
        <boxGeometry args={[4.2, 0.06, 0.38]} />
        <meshStandardMaterial color={C.wood} roughness={0.6} />
      </mesh>
      {[-1.8, 0, 1.8].map((x) => (
        <mesh key={x} position={[x, 0.21, 0]} castShadow>
          <boxGeometry args={[0.05, 0.42, 0.3]} />
          <meshStandardMaterial color="#1c2232" metalness={0.6} roughness={0.4} />
        </mesh>
      ))}
      {/* Kit bag */}
      <RoundedBox args={[0.62, 0.3, 0.32]} radius={0.12} position={[1.2, 0.63, 0]} castShadow>
        <meshStandardMaterial color={C.kit} roughness={0.55} />
      </RoundedBox>
      <mesh position={[1.2, 0.63, 0.161]}>
        <planeGeometry args={[0.5, 0.04]} />
        <meshStandardMaterial color={C.chalk} />
      </mesh>
    </group>
  );
}

export function Lockers() {
  return (
    <Hotspot
      href="/about"
      label="My locker"
      sub="About"
      position={[-1.0, 0, -5 + LD / 2]}
      labelPosition={[0, LH + 0.45, 0.4]}
    >
      {Array.from({ length: N }, (_, i) => (
        <Locker key={i} index={i} />
      ))}
      <NameRail />
      <Bench />
    </Hotspot>
  );
}
