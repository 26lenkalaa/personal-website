"use client";

import { useMemo, type ReactNode } from "react";
import { Box3, BoxGeometry, ExtrudeGeometry, Shape, type BufferGeometry, type Material, type Mesh, type MeshStandardMaterial, type Object3D } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { assetUrl } from "@/lib/assets";
import { useGLB } from "./loaders";
import { C, display, text, useCanvasTexture } from "./helpers";
import { crispOnCompile, mergeByMaterial } from "./useModel";
import { useMetalEnvironment } from "./surfaces";
import { Later, Optional } from "./Optional";
import { ContactShadows } from "./Wear";

/**
 * A nod to each legend in their locker: the honour they're best known for,
 * standing on the seat with an engraved plaque in front.
 */

/** A small brass plaque on a stand, engraved with the honour and the year. */
function Plaque({ title, detail }: { title: string; detail: string }) {
  const env = useMetalEnvironment();
  const tex = useCanvasTexture(512, 128, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "#d9b86c");
    g.addColorStop(1, "#b08d45");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "rgba(60,40,10,0.5)";
    ctx.lineWidth = 4;
    ctx.strokeRect(6, 6, w - 12, h - 12);
    ctx.fillStyle = C.navyDeep;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = display(40, 800);
    ctx.letterSpacing = "3px";
    ctx.fillText(title.toUpperCase(), w / 2, h * 0.4, w - 40);
    ctx.font = text(24, 600);
    ctx.letterSpacing = "1px";
    ctx.fillText(detail, w / 2, h * 0.74, w - 40);
  });
  return (
    <group position={[0, 0, PLAQUE_Z]}>
      {/* the plate's board and the walnut wedge it's screwed to, standing on the seat */}
      <mesh geometry={getBlock()}>
        <meshStandardMaterial color="#3a2a1a" roughness={0.6} />
      </mesh>
      <group rotation-x={-PLAQUE_TILT}>
        <mesh position={[0, 0.028, 0.0045]}>
          <planeGeometry args={[0.23, 0.054]} />
          {/* brushed brass, reflecting a lit room (useMetalEnvironment) so it reads as metal, not card */}
          <meshStandardMaterial map={tex} metalness={0.7} roughness={0.38} envMap={env} envMapIntensity={1.1} onBeforeCompile={crispOnCompile} />
        </mesh>
      </group>
    </group>
  );
}

// The plaque leans back this far (radians from upright), in front of the trophy.
const PLAQUE_TILT = 1.05;
const PLAQUE_Z = 0.16;
let block: BufferGeometry | null = null;
/**
 * The plaque's walnut: the plate's board, leaning back, and under it a wedge,
 * in profile (z forward, y up) flat on the seat, square at the back, its top
 * running down to the front under the board's back face, so the plate doesn't
 * lean on nothing. One geometry, shared by the four plaques.
 */
function getBlock() {
  if (!block) {
    const c = Math.cos(PLAQUE_TILT);
    const sn = Math.sin(PLAQUE_TILT);
    // the board's back face (it's 8 mm thick), as tilted, from its foot to its top edge
    const back = (y: number): [number, number] => [-sn * y - c * 0.004, c * y - sn * 0.004];
    const [zTop, yTop] = back(0.058);
    const [zFoot, yFoot] = back(0.004);
    const foot = zFoot - (yFoot * (zTop - zFoot)) / (yTop - yFoot);
    const shape = new Shape();
    shape.moveTo(foot, 0);
    shape.lineTo(zTop - 0.006, 0);
    shape.lineTo(zTop - 0.006, yTop);
    shape.lineTo(zTop, yTop);
    shape.closePath();
    const wedge = new ExtrudeGeometry(shape, { depth: 0.24, bevelEnabled: false });
    // the profile is drawn in (z, y); turn the extrusion to run across x, centred
    wedge.rotateY(-Math.PI / 2);
    wedge.translate(0.12, 0, 0);
    const board = new BoxGeometry(0.24, 0.06, 0.008).toNonIndexed();
    board.translate(0, 0.028, 0);
    board.rotateX(-PLAQUE_TILT);
    block = mergeGeometries([wedge, board], false);
    wedge.dispose();
    board.dispose();
  }
  return block;
}

/**
 * A trophy modelled in Blender (public/models), shown with the room's
 * reflections. Loaded on its own so the room never waits for it.
 */
function Model({ file, scale, rotationY = 0, fix }: { file: string; scale: number; rotationY?: number; fix?: (o: Object3D) => void }) {
  const { scene } = useGLB(assetUrl(`/models/${file}`));
  const env = useMetalEnvironment();
  const object = useMemo(() => {
    const o = scene.clone(true);
    const copies = new Map<Material, MeshStandardMaterial>();
    o.traverse((m: Object3D) => {
      const mesh = m as Mesh;
      if (mesh.isMesh) {
        mesh.castShadow = true;
        const source = mesh.material as MeshStandardMaterial;
        let mat = copies.get(source);
        if (!mat) {
          mat = source.clone();
          mat.envMapIntensity = 2.2;
          // The metals reflect a lit room all round (useMetalEnvironment): the
          // room's own reflections are black towards its open front, which the
          // honours face, so the silver cups came out black.
          if (mat.metalness > 0.5) mat.envMap = env;
          // polished gold: its own warm reflectance, satin enough to keep its shape
          if (mat.name.startsWith("Gold")) {
            mat.color.setRGB(0.9, 0.6, 0.2);
            mat.roughness = Math.min(mat.roughness, 0.28);
            mat.envMapIntensity = 1.6;
          }
          // polished silver: bright and faintly cool, with the room's light
          // strips and walls showing in it, so the cups read as silver
          if (mat.name === "Silver") {
            mat.color.setRGB(0.6, 0.62, 0.65);
            mat.roughness = 0.2;
            mat.envMapIntensity = 1.5;
          }
          copies.set(source, mat);
        }
        mesh.material = mat;
      }
    });
    fix?.(o);
    // stood on the seat by its lowest point, whatever its model's origin (at its scale, set below)
    o.updateMatrixWorld(true);
    o.position.y = -new Box3().setFromObject(o).min.y * scale;
    // parts sharing a finish draw as one mesh (the golden boot is 2, not 20)
    return mergeByMaterial(o);
  }, [scene, env, fix, scale]);
  return <primitive object={object} scale={scale} rotation-y={rotationY} />;
}

/**
 * The golden boot stood on two thin rods, 4 cm clear of its plinth: from the
 * room the boot read as floating over its base. Without them it stands on its
 * studs on the plinth, as the real trophy does, centred along it.
 */
function standBootOnPlinth(o: Object3D) {
  o.updateMatrixWorld(true);
  const box = new Box3();
  const plinth = box.setFromObject(o.getObjectByName("Plinth")!).clone();
  const studs = new Box3();
  const boot: Object3D[] = [];
  const rods: Object3D[] = [];
  for (const part of o.children) {
    if (/^Post/.test(part.name)) rods.push(part);
    else if (part.name !== "Plinth") boot.push(part);
    if (/^Stud/.test(part.name)) studs.union(box.setFromObject(part));
  }
  rods.forEach((r) => r.removeFromParent());
  // the lowest studs just bed into the plinth's top (half a millimetre)
  const drop = studs.min.y - plinth.max.y + 0.0005;
  const along = (plinth.min.z + plinth.max.z) / 2 - (studs.min.z + studs.max.z) / 2;
  for (const part of boot) {
    part.position.y -= drop;
    part.position.z += along;
  }
}

// Each honour's footprint on the seat (w x d, metres, and its turn), for its contact shadow.
type Footprint = [number, number, number];
const BOOT_TURN = Math.PI / 2 - 0.62;
const HONOURS: Record<string, { trophy: ReactNode; foot: Footprint; title: string; detail: string }> = {
  Kane: { trophy: <Model file="ballon-dor.glb" scale={0.82} rotationY={0.3} />, foot: [0.13, 0.13, 0.3], title: "Ballon d'Or", detail: "2026" },
  // side-on, so you see the boot's profile and studs
  Son: {
    trophy: <Model file="golden-boot.glb" scale={0.95} rotationY={BOOT_TURN} fix={standBootOnPlinth} />,
    foot: [0.095, 0.21, BOOT_TURN],
    title: "Golden Boot",
    detail: "Premier League 2021–22",
  },
  // the "big ears", tall enough to read as the famous cup from the locker view
  // (an original design: broad, thick ears, a stout stem, on a black plinth)
  Bale: { trophy: <Model file="champions-league.glb" scale={1.1} />, foot: [0.17, 0.17, 0], title: "Champions League", detail: "5× winner · 2014–2022" },
  // the 2008 trophy as Spurs lifted it: open cup, chased silver, white streamers
  King: { trophy: <Model file="league-cup.glb" scale={1} />, foot: [0.15, 0.15, 0], title: "League Cup", detail: "Winning captain · 2008" },
};

// the contact shadows under each trophy and its plaque's block, as ContactShadows takes them
const SHADOWS = Object.fromEntries(
  Object.entries(HONOURS).map(([player, { foot: [w, d, turn] }]) => [
    player,
    [
      [0, 0, w, d, turn],
      [0, PLAQUE_Z - 0.03, 0.25, 0.065, 0],
    ] as [number, number, number, number, number][],
  ]),
);

// The seat cushion's top (locker.glb's Cushion: flat at 0.5405 m across the
// middle of the seat), less the couple of millimetres a trophy presses into it.
// At 0.53 they sank a centimetre in: the Ballon d'Or's plate vanished into the
// leather and the others lost the foot of their bases.
const SEAT_Y = 0.5405 - 0.0025;

/** The honour for a player, if they have one, standing on their locker seat. */
export function Honour({ player }: { player: string }) {
  const h = HONOURS[player];
  if (!h) return null;
  return (
    <group position={[0, SEAT_Y, -0.08]}>
      {/* the honours arrive just after the room is revealed (170 KB the first view needn't wait for) */}
      <Optional>
        <Later>{h.trophy}</Later>
      </Optional>
      <Plaque title={h.title} detail={h.detail} />
      {/* where the trophy and the plaque's block press into the leather (ContactShadows lies 6 mm up) */}
      <group position-y={-0.0025}>
        <ContactShadows spots={SHADOWS[player]} opacity={0.55} />
      </group>
    </group>
  );
}

