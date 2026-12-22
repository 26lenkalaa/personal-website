# Look target

## The standard (set 2026-12-22)

**Goal:** stepping into the site should feel like stepping into a real, premium football dressing room, the kind EA Sports FC (FIFA) shows in a menu or a pre-match cutscene. **FIFA / EA FC dressing-room quality is the gold standard.** The test for every change is "would this pass as a frame from EA FC?"

It must also be:
- **Clear at a glance:** no small text; every sign and label reads instantly, on desktop and phone.
- **Calm:** no glare, shimmer, specks or busy clutter.
- **Human-designed:** a recognisable point of view, not templated or AI-generic.

Fixed choices:
- Navy, white and warm gold, and no red.
- Warm, bright lighting.
- Floor reflections at 25%; the floor stays pristine, and wear goes on the kit.
- Two typefaces: Cormorant Garamond and Barlow Condensed.
- The motto stays.
- Only a few pieces of clutter.


What "closer to a modern football game's menus" means for this room,
part by part, so each phase can be judged against it. Baseline screenshots of
today's room are in `baseline/` (desktop, 1440x900, overlays hidden).

The quality to aim for is a believable, photographed space: light that comes
from somewhere and bounces, surfaces that respond to it differently, and
shading that grounds every object. It is not any particular game's look; the
room stays ours.

## Light

- **Today:** even brightness everywhere. Props lit only by five spotlights,
  one of which casts a hard-edged shadow. No light bounces between objects.
- **Target:** light with a source and a direction.
  - The ceiling strips cast a soft, broad overhead light.
  - Warm pools on the lockers and the cabinet, as now, but with bounce: the
    wood warms the floor in front of it, and the navy panels darken toward the
    corners.
  - Every object has contact shading where it meets the floor, wall or shelf
    (baked ambient occlusion), and the lockers' recesses fall into soft shade.
  - Overall brightness at least as high as today (the don't-darken rule), with
    contrast coming from shade in recesses, not from dimming the room.

## Materials

- **Today:** mostly flat colour. Wood, plaster and carpet have photographic
  texture as of Phase 0; nothing else does.
- **Target:** each surface reads as what it is at a glance:
  - Wood: varnished, with visible grain and a soft sheen along edges.
  - Navy panels and locker frames: satin lacquer, catching the strip lights.
  - Cushions: matte vinyl with visible quilting seams and piping.
  - Chrome rails and trophy metal: sharp, bright reflections of the room.
  - Shirts: matte knit with real folds and stitching. Names and numbers stay
    perfectly sharp (they're drawn on top).
  - Floor: carpet pile up close; from the overview, a slight sheen where the
    light falls (Phase 4 decides how much).
  - Glass: clean, with faint reflections of the strip lights.

## Shadows

- **Today:** one hard shadow from the overhead spot, refreshed only while
  something moves.
- **Target:** soft, contact-hardening shadows. They're crisp where an object
  touches the floor and soft further away, baked for everything static.

## Reflections

- **Today:** a small generated environment gives the metal something to reflect.
- **Target:** reflections of the actual room on chrome, glass, varnish and gold
  (a baked reflection probe). A glossy floor is optional (Phase 4).

## Camera and finish

- **Today:** everything in focus; Neutral tone mapping and a light vignette.
- **Target:**
  - In close-ups on desktop, a subtle depth of field: the object sharp, the
    room behind it gently soft.
  - A colour grade that keeps the navy, white and gold true. Filmic AgX was
    tried in Phase 0 and turned the navy grey, so it isn't used.
  - Still no bloom shimmer, glare or light specks.

## Mood (open decision)

- **Showroom:** bright and even, like a club's stadium-tour dressing room.
  Closest to today; realism comes from materials and bounce light.
- **Matchday:** warmer pools, deeper shade in corners, the strip lights doing
  more of the work. More dramatic, but must not read as darker overall.
- **Recommendation:** showroom brightness with matchday accents. Keep today's
  overall exposure, and let the baked light add warm pools and shaded recesses.

## Measured baseline (2026-12-21)

| | Value |
| --- | --- |
| Frame time, overview, 1440x900 at 2x, M4 Pro | 5.1 ms (live) |
| Lighthouse, live home, phone | performance 75, accessibility 100, best practices 100, SEO 100 |
| Lighthouse, live home, desktop | performance 92, accessibility 100, best practices 100, SEO 100 |
| Transfer (home) | about 1.74 MB |
| Phase 0 textures | 580 KB, no measurable frame-time cost |
| Realtime ambient occlusion (N8AO) | +7 ms at any quality setting, so dropped; bake it instead (Phase 3) |
