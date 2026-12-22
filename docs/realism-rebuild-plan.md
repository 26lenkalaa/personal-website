# Realism rebuild plan

Goal: move the room from a stylised, game-lobby look toward a premium real-time
render, in the spirit of a modern football game's menus. That means believable
materials, light that bounces and shades every object, soft contact shadows,
reflections and a cinematic camera. It is a quality target, not a copy of any
game: the room, its layout, props and branding stay ours.

Honest ceiling: a web page that also runs on phones won't match a console game
(no huge texture budgets, no ray tracing). It can look clearly more
photographic than today.

## What stays fixed

- The room's concept, layout, stations, camera moves and every word of copy.
- The design rules: Spurs navy, white and gold (no red); calm, with no glare,
  bloom shimmer or specks; lettering readable at a glance; nothing cropped at
  the screen edges; don't make the room darker overall.
- Reliability: the room still loads on a flaky first visit (retries,
  fallbacks), and the simple view and no-WebGL fallback still work.
- Phones still get the room.

## Why the quick pass barely showed

Photographic textures and ambient occlusion (the `visual-realism` branch) made
a real but small difference. The look is dominated by three other things:

1. **Lighting.** Only the walls, floor and ceiling have baked light. Every
   prop is lit live by five spotlights with one shadow, so nothing gets bounced
   light, soft shadow or colour bleeding. This is the biggest gap.
2. **Material response.** Surfaces are flat colour with little variation in
   roughness, so nothing catches light like varnish, vinyl, steel or fabric.
3. **Detail and mood.** Simple silhouettes, a matte floor that reflects
   nothing, even brightness everywhere, and a camera that sees everything sharp.

## Budgets

| | Desktop | Phones |
| --- | --- | --- |
| Extra download | up to about 6 MB | up to about 3 MB (smaller textures) |
| Frame time | 8 ms or less at 2x on an M-series Mac | 30 fps or better on a recent phone |
| Room load (good connection) | within about 1 s of today | within about 1.5 s of today |
| Lighthouse | accessibility, best practices and SEO stay 100; phone performance stays in the 60s or better | |

## Phases

Each phase ends with before/after screenshots, the full test suite, and a
Lighthouse run. Each one ships on its own branch and PR once you've seen it.

### Phase 0: foundation (on the `visual-realism` branch)

`SurfaceLoader` (retries, neutral fallbacks), a `useSurface` hook, versioned
`/textures`, and photographic plaster, carpet, oak and walnut (CC0, Poly
Haven, 580 KB, no measurable frame-time cost). Fold it into Phase 2 rather
than shipping it alone. Realtime ambient occlusion (N8AO) was tried and
dropped: it cost about 7 ms a frame at any quality setting, more than the
whole room costs today. Phase 3 bakes it instead.

### Phase 1: tooling and look target (done 2026-12-21)

- Blender 5.3.1 reinstalled in `~/Applications` from blender.org. The SHA-256
  checksum and Blender Foundation signature were verified.
- The headless scripts run again: `ball.py` rebuilt `ball.glb` byte-for-byte
  identical to the committed file, and Cycles renders on the M4 Pro's GPU
  through Metal.
- Look target and measured baselines: `docs/realism/look-target.md`.
  Screenshots of every view: `docs/realism/baseline/`.

### Phase 2: materials on everything (first pass done 2026-12-21)

Done, on `visual-realism`:
- **Room reflections.** Once the room has drawn, it's captured into a cube map
  from the middle of the room and used as the environment. Chrome, gold, glass
  and varnish reflect the real room, and the props get the room's own bounced
  light, so the artificial fill lights are turned down to match (measured: the
  lockers are exactly as bright as before). One capture, so no per-frame cost.
  It's skipped in software rendering, where the old fill stays.
- **Clear varnish** on the oak and walnut, and **satin lacquer** on the navy
  locker frames and ends.
- Frame time 5.5 ms (baseline 5.1). Lettering unchanged.

Finding: with all fill lights off, the lockers are still 93% as bright. The
five live spotlights do almost all of the lighting, so material finishes can
only show as much as that light lets them. The big visible step is Phase 3.
The rest of Phase 2 (detail baked from high-poly models: cushion seams, shirt
folds, bevels) moves into the same Blender session as the Phase 3 light bake,
since both start from the same scene export.

Original scope:

- A physically based set for every material: navy lacquered panels,
  chrome and brushed steel, rubber, vinyl cushions, glass, gold, ceiling tiles
  and the tunnel. Each gets colour, relief and shine maps, from CC0 scans or
  baked in Blender.
- Hero props get detail baked from high-poly versions in Blender: quilted
  cushion seams, the shirts' real folds and stitching, bevelled locker edges
  and trophy engraving. That's detail that lighting can catch.
- Lettering (names, numbers, signs, nameplates) stays canvas-drawn on top,
  so it stays sharp.
- Texture format: WebP at 1K on desktop and 512 on phones (or KTX2 if memory
  becomes the limit).

### Phase 3: bake the light for every static object (in progress)

Approach (decided 2026-12-21):
- **Detail and a light-map layout per hero model.** locker, locker-ends,
  bench, cabinet, bookshelf, whiteboard, tunnel and wall-details are rebuilt
  in their `blender/` scripts with game-level detail. Each gets a second UV
  layer, "UVLight": non-overlapping and packed across all of the model's
  objects into one 0-1 square. They're exported with both UV sets (glTF
  TEXCOORD_1, three.js `uv1`). Every object and material name the code uses
  is kept, as are dimensions and origins.
- **One bake for everything static.** The live scene is exported (the export
  hook), with each model root named `bake:<group>` (`bake:locker-0` ...
  `bake:locker-4`, `bake:bench`, `bake:cabinet` ...). `bake_room.py` bakes the
  shell as before, plus one light map per group into the UVLight layer:
  direct and bounced light with soft shadows, no albedo. It's all one run, so
  everything shares one exposure scale.
- **How the site draws it.** A baked group's matte surfaces (wood, paint,
  vinyl, fabric, felt) become MeshBasicMaterial: their own colour map (photo
  texture or canvas lettering, kept sharp) times the baked light on uv1. Like
  the shell, they ignore live lights. Shiny parts (chrome, steel, gold, brass,
  glass) and everything that moves (trophies, ball, notebook, books, shirt
  hangers, magnets) keep MeshStandardMaterial with the live spotlights and the
  room reflections.
- Light maps: about 2-3 cm per texel, WebP, about 1 MB in all, in
  `public/lightmaps/props/`, loaded through LightmapLoader (retries,
  fallbacks).

Original scope:

- Extend `blender/bake_room.py` from the shell to every static object:
  lockers, bench, cabinet, bookshelf, tunnel, board, wall details. Bake direct
  and bounced light plus ambient occlusion into light maps, on a second UV set
  packed by Blender.
- Live lights stay only for shine, plus the things that move (the ball, the
  lifted trophy, the sliding book, the notebook). Their shadows are matched to
  the baked ones.
- Re-tune exposure so the room is no darker than today.

### Phase 4: reflections and the floor (1 session)

- Option A: a cheap baked reflection probe, giving box-projected environment
  reflections on varnish, chrome, glass and the floor's sheen.
- Option B: a real glossy floor with planar reflections, on desktop only. It
  looks most like a game menu but costs a second render. A reflective floor
  was removed earlier for speed, so this needs your call.

### Phase 5: camera and finish (1 session)

- A slightly longer lens at the stations and a subtle depth of field in
  close-ups on desktop: the object sharp, the room behind softly blurred.
- A gentle colour grade that keeps the navy, white and gold true, with
  AO and vignette re-tuned. Still no bloom shimmer or glare.

### Phase 6: performance tiers (1 session)

- High (desktop GPUs): everything.
- Medium (integrated GPUs): baked lighting and materials, half-res AO, no
  planar reflection or depth of field.
- Low (phones): baked lighting (cheap, and it carries most of the realism),
  512 textures, no AO, depth of field or reflections.
- Software rendering (Lighthouse, no GPU): today's minimal path.
- Large textures load after the room first appears, so load time barely moves.

### Phase 7: review and ship

- Side-by-side review with you, then deploy, the full test suite, and
  Lighthouse on the live site.

## Decisions needed

1. ~~Reinstall Blender~~ (done, approved 2026-12-21).
2. The download budget above (about +6 MB desktop, +3 MB phones)?
3. A glossy reflective floor (Phase 4, option B)?
4. Mood: a brighter "showroom" or a moodier "matchday" look (with the
   don't-darken rule)? Recommended: showroom brightness with matchday accents
   (see the look target).

## Risks

- **Load time and phone performance.** Mitigated by tiers and progressive
  loading; measured every phase.
- **Maintenance.** Moving a prop means re-baking. The bake stays scripted and
  documented, as today.
- **Lettering.** Baked shading over signs and shirts could soften them; lettering
  stays a separate, sharp layer.
- **Scope creep.** Each phase ships on its own, so you can stop at any point
  with a better room than before.
