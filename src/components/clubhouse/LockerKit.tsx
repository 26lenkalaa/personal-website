"use client";

import { type ThreeElements } from "@react-three/fiber";
import { Later, Optional } from "./Optional";
import { useModel } from "./useModel";

/*
 * What each player keeps in his locker besides the matchday shirt: a second
 * garment behind it, things on the hooks and shelf, a folded kit on the seat
 * and the club crest plate under the nameplate. Modelled in Blender
 * (blender/agent-props/locker_kit.py); all positions are locker-local.
 */

// locker-local landmarks (see locker.glb)
const SHELF_TOP = 1.8725;

// The shelf kit arrives just after the room is revealed (about 100 KB the
// first view needn't wait for), so these models aren't preloaded.


function Model({ file, tweak, ...props }: { file: string; tweak?: Parameters<typeof useModel>[1] } & ThreeElements["group"]) {
  const object = useModel(file, tweak, { merge: true });
  return (
    <group {...props}>
      <primitive object={object} />
    </group>
  );
}











export function ShelfHeadphones() {
  return (
    <Optional>
      <Later>
        <Model file="headphones.glb" position={[0.16, SHELF_TOP, 0]} rotation-y={0.4} />
      </Later>
    </Optional>
  );
}

export function Cap() {
  return (
    <Optional>
      <Later>
        <Model file="cap.glb" position={[0.15, SHELF_TOP, 0]} rotation-y={-0.5} />
      </Later>
    </Optional>
  );
}

/* ------------------------------------------------------------- folded kit */






/* ------------------------------------------------------------- crest plate */



/** Shin pads on the top shelf (the original shelf item). */
export function ShelfShinPads() {
  return (
    <Optional>
      <Later>
        <Model file="shinpads.glb" position={[0.14, SHELF_TOP, -0.06]} />
      </Later>
    </Optional>
  );
}
