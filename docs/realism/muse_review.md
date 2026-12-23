# Muse review of the live site (2026-12-22, after PRs #43–#46)

Two parts, as received: a quick first impression, then the full audit.

## Quick initial thoughts

Quick initial thoughts: yes, it reads as an EAFC-esque locker room immediately — but stylized, like a polished game-menu diorama, rather than EAFC's cinematic photoreal dressing room. The palette is still navy/white/wood with gold accents, so if you were expecting that to be replaced, it hasn't been; the composition is doing the work.

What sells it most: the central bank of named shirt stalls — Kane 10, Son 7, Lenkala 19, Bale 11, King 26 — with nameplates, quilted navy seat backs and the long padded bench, plus the big AL crest on the carpet, the RESUME tactics board, PROJECTS trophy cabinet, BLOG corkboard over boot cubbies, CONTACT tunnel, and the "MAN IS BUT A THINKING REED" motto tying into the blog. Signage and team sheet are legible, and identity/contacts/Quick view are still clear up top.

The gaps, honestly:

- Fidelity is the big one. Textures and edges look low-resolution/pixelated on shirts, lockers, trophies, ball, and tactics board, especially zoomed. Lighting is clean but flat — little material sheen, depth falloff, or shadow complexity.
- The room feels oversized and sparse. Ceiling and foreground carpet take up large, comparatively empty areas.
- Smaller stuff: the ball looks slightly floaty (faint shadow), trophy cabinet lower shelves and the CONTACT tunnel are dark/empty, props under the bench are tiny and muddy, the team sheet is clipped by the bottom edge of the viewport, and the small top-left bio/contact text loses contrast where it crosses the ceiling/wall junction.

Verdict: conceptually close, execution still charming low-poly diorama. If EAFC is the target, material/lighting fidelity — sheen, shadow depth, texture resolution — is where the next jump lives, not more props.

Full test is still running; I'll fold this into the complete report when it lands.

## Full audit

Audit's back — sorry it took 50 minutes. Bottom line: the new version is live and passes overall, and the deeper look is kinder than my quick first impression: the section zooms are where it really sells the EAFC feel.

### Visuals: genuinely EAFC-esque, big step up

The wide symmetrical room, five named shirt stalls, quilted navy bench with trophies/golden ball/bottles/laptop, boots underneath, glass trophy cabinet, wheeled tactics board, blog corkboard with "Thinking Reed" pinned, contact tunnel, black/gold signage, ceiling spots with wall light-cones, and the AL crest rug all land. The zooms sell it hardest: Projects cabinet doors open with four distinct trophies (selected one enlarges, others dim), Resume tactics board fills the frame, Blog becomes a corkboard newspaper, and Contact's tunnel opens onto a stadium pitch with crowd and floodlights. Lighting and materials — wood, quilted vinyl, glass, carpet — read far more EAFC than the old room. Recruiter path still passes: identity, contacts, and the white Quick view pill are immediately obvious, panels are high-contrast cream cards.

Visual nits worth fixing:

- Jerseys are flat and stiff, no fabric drape or crest/sponsor detail — the most obvious fidelity gap up close.
- Foreground carpet is a large empty expanse; signs float slightly off walls.
- Blog boot cubbies have boots hanging vertically/floating and single shoes.
- Contact tunnel walls are blank panels with handrails that read more "accessible ramp" than tunnel — ironic, since the stadium reveal at the end is great.
- Cabinet lower shelves are empty; About zoom clips the wall quote to "MAN…" behind the Back button; a "MY LOCKER / ABOUT ME" tooltip persisted over the quote during the keyboard walk.

### Function: pass across the board

First load, team sheet, all sections expanded, blog post, simple view, one-page PDF, bottom-nav cycle, Escape behavior, project arrows, keyboard tab order with visible focus, Enter on ALL PROJECTS and MID BLOG, tuck persistence, and every outbound link — no dead links anywhere. Two old nits are fixed: the date-range caption now reconciles 2022–26 whole dataset vs 760 matches 2024–26, and simple view's sticky nav is opaque with anchor jumps landing clear. Both 404s work. Performance: several seconds on cold load, smooth in-session zooms, no jank observed. One change to note: in simple view, "Thinking Reed" is now a disclosure with a "Read it on its own page" link rather than a linked title — intentional-looking and it works.

Cut short at your wrap-up, so unverified: parallax, kick-ball activation, expanded-state reload persistence, PDF link click-through, browser-back behavior — plus the usual mobile layout, share metadata, and LinkedIn profile behind its wall. Everything else on the checklist completed.

If you do one more visual pass, I'd spend it on jersey drape/detail and filling the foreground/tunnel — those are what separate this from EAFC's lived-in feel now, not the concept.

## Second look (2026-12-23, after PRs #47–#51)

Quick visual take, as received:

- Closer to EAFC; the tunnel is the clearest win (padded navy walls, vertical light strips, the AL crest over the doorway, the lit stadium with the "SIGNING WINDOW OPEN — LENKALA 19" billboard).
- Fixed: signs read as flush wall plaques (RESUME still hovered slightly above the tactics board); the cabinet's lower part is solid cupboard doors; the blog cubbies are filled with grounded pairs; the About zoom shows the full motto.
- The foreground is still a large carpet area, but the checkered texture, crest rug, ball and team sheet make it feel less empty.
- **Biggest remaining gap: the jerseys.** "Names/numbers are crisp with shading, but they read as stiff paper cutouts — no drape, folds, hanger weight, or fabric sheen, especially in the About zoom."
- The page first showed the static still with a "Load the 3D room anyway" button (the reviewer's browser has no GPU); clicking it loaded the room normally. "If a first-time visitor hits it unexpectedly, it's a speed bump before the wow."
- Nothing newly broken in home/About/Contact; overlays legible.

Actions: shirt rework in progress (drape, hanger, kit pattern); the RESUME sign now rests on the board; the still's button became an invitation ("Step into the live 3D room") with a short "quick view" note.
