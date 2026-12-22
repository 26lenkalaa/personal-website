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
| 1 | Textures and edges look low-res or pixelated on shirts, lockers, trophies, ball and tactics board, especially zoomed in | materials, texture sizes, anti-aliasing | open |
| 2 | Lighting is clean but flat: little material sheen, depth falloff or shadow complexity | bake, materials | open |
| 3 | The room feels oversized and sparse: the ceiling and foreground carpet are large, fairly empty areas | camera, room proportions | open (the camera already moved a little closer and lower in #43) |
| 4 | The ball looks slightly floaty, with a faint shadow | ball contact shadow | open |
| 5 | The trophy cabinet's lower shelves are dark and empty | cabinet | open |
| 6 | The CONTACT tunnel is dark and empty from the room | tunnel lighting | open |
| 7 | Props under the bench (boots) are tiny and muddy | boots under bench | open |
| 8 | The team sheet is clipped by the bottom edge of the viewport | HUD / team sheet | open |
| 9 | The top-left bio and contact text lose contrast where they cross the ceiling and wall junction | HUD intro wash | open |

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
