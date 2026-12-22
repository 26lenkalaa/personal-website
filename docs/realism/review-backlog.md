# Review backlog

Outside reviews of the live site, the points they raise, and what has been done
about each. Nothing here is started until Abhi says so.

## 2026-12-22: second AI review of the live site (after PRs #43–#46)

Overall: reads as an EA FC-style locker room at once, but as a polished,
stylised game-menu diorama rather than EA FC's cinematic, photoreal room. What
sells it is the composition: the five named shirt stalls with nameplates,
quilted seat backs and the long bench, the AL floor crest, and the five
stations with legible signs. The next jump is material and lighting fidelity,
not more props.

| # | Point | Where | Status |
|---|-------|-------|--------|
| 1 | Textures and edges look low-res or pixelated on shirts, lockers, trophies, ball and tactics board, especially zoomed in | materials, texture sizes, anti-aliasing | partly: shirts rebuilt (cloth sim, ribbed collar, stitching, knit); others open |
| 2 | Lighting is clean but flat: little material sheen, depth falloff or shadow complexity | bake, materials | partly: shaped floor light, cove, tunnel bake; deeper AO needs a re-bake |
| 3 | The room feels oversized and sparse: the ceiling and foreground carpet are large, fairly empty areas | camera, room proportions | done: operator's shot, a longer lens fit to the room's width |
| 4 | The ball looks slightly floaty, with a faint shadow | ball contact shadow | done: real size, contact shadows that follow it |
| 5 | The trophy cabinet's lower shelves are dark and empty | cabinet | done: glass case on a closed walnut cupboard |
| 6 | The CONTACT tunnel is dark and empty from the room | tunnel lighting | done: padded, branded, backlit tunnel, baked |
| 7 | Props under the bench (boots) are tiny and muddy | boots under bench | done: full size, in the light, side-on |
| 8 | The team sheet is clipped by the bottom edge of the viewport | HUD / team sheet | done: lifted, scaled on short windows, hidden under 640 px tall |
| 9 | The top-left bio and contact text lose contrast where they cross the ceiling and wall junction | HUD intro wash | done: navy panel with a gold rule |

Still standing from the first review (same day):

| # | Point | Status |
|---|-------|--------|
| A | More ambient occlusion around lockers, bench and furniture (needs a Blender re-bake) | open: suggested as its own job |
| B | Realistic material textures and reflections | open (overlaps 1 and 2) |
| C | Less ceiling and empty foreground | partly done (camera, #43); see 3 |
| D | Top-left serif replaced with a sans | done (Barlow, #43) |
| E | Subtle camera movement and smooth transitions | already in (broadcast drift, eased moves) |
| F | Floor crest distortion | done (stretched to read in proportion, #43) |

## Deploy speed: desktop Safari on GitHub's runners

Desktop Safari renders the room in software on CI. Since PR #46 its tests run
but don't gate publishing. Measured locally with SwiftShader at 1280 x 800:

| Build | Load to ready | Frame time (home) | Frame time (About) |
|-------|---------------|-------------------|--------------------|
| before today (80dcc29) | 12.0 s | 88 ms | 125 ms |
| now (fa6986b) | 16.0 s | 154 ms | 163 ms |

What costs the most, as the frame time with that part hidden (baseline 147-150 ms):

| Hidden | Meshes | Frame | Saving |
|--------|--------|-------|--------|
| every lit (Standard) material | — | 64 ms | ~85 ms |
| every Physical material (walls, shirts, seats) | 31 | 122 ms | ~28 ms |
| every transparent overlay (floor layers, cove, halos) | 59 | 136 ms | ~14 ms |
| room shell (walls, floor, ceiling) | 59 | 116 ms | ~31 ms |
| boot room unit and everything in it | 240 | 119 ms | ~28 ms |
| lockers and bench | 253 | 179 ms | slower: the walls behind cost more |

Candidate fixes, none started:
1. In software rendering only, draw Physical materials as Standard and skip the
   decorative transparent overlays (no change on real GPUs): about -40 ms.
2. Merge the boot room's many small meshes (boots, laces, cubby shades) into a
   few draws: part of its ~28 ms.
3. Then put desktop Safari back in the deploy gate, once it runs near its old
   15 minutes.

## Muse full audit (same day): further points

| Point | Status |
|-------|--------|
| Jerseys flat and stiff, no drape or detail up close | done: cloth-simulated drape, ribbed collar and cuffs, stitching, embroidered crest on locker 19 |
| Signs float slightly off the walls | done: stand-off barrels on wall signs, steel feet on furniture signs |
| Boot-room boots hang vertically or float, and single shoes | done: every cubby holds a grounded pair |
| Tunnel walls read as an accessible ramp | done: handrails gone, padded walls with light columns and crests |
| About zoom clips the motto behind the Back button | done |
| A tooltip stays on over the motto during a keyboard walk | done: labels reset on keyboard moves and never show for other spots |
| Escape after clicking an object doesn't go home (owner) | done: the canvas froze on GPU Chrome/Safari as depth of field unmounted; also Escape during a pending click |

The bug hunt's full log is in the integrator's scratch folder (BUGS.md); its fixes are tracked there.
