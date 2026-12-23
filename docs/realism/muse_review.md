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

## Full run-through (2026-12-23, after PR #55)

Verdict as received: **pass overall, no dead links by click-through, stadium screen lit.** What's left is polish and how loading feels, not anything broken.

Leftovers:

- Stadium screen: lit in live 3D ("LENKALA 19" over the pitch and floodlights). The still / no-GPU view doesn't show the jumbotron, so that mode is unverified.
- Jerseys and carpet: still partial. The shirts look flat, the bottom third of the frame is empty grey carpet, and the floor crest is cropped by the bottom edge.
- Boots: paired under the bench now, but the pink pair still looks flat, slipper-like and bright.
- Trophies: the trophy on the bench is unchanged. The big shield trophy has a blank plaque, and one gold cup seems to float above its base.
- Loading: deep links show a dark blank beat before the still room and the panel settle. A deep link opened in a fresh tab lands in the still view even after choosing live 3D elsewhere. Coming back from simple view re-runs the dark 3D load. The first live load took roughly 10–15 s in the cloud browser, with a "taking longer than usual" message.
- Simple view: the sticky nav's anchor jumps land clear, but the nav is translucent while scrolling, so text shows through at the top edge.
- Signs: RESUME still hovers above the tactics board with a visible gap. The BLOG sign looks the same.
- Text: "write-upunder" is missing a space in the WaterTracker card's DOM text (a line break hides it visually).

Passed: header, team sheet, all sections and four project cards, the image dialog, wrapping project arrows, the one-page Resume PDF, the blog post, simple view, the bottom-nav cycle, Escape, keyboard order/focus/Enter/kick-ball, tuck persistence both ways, and both themed 404s. In-room transitions are smooth once loaded. Links checked by clicking through: TaBet Live, the CVC GitHub repo, all GitHub repos and the PDF.

The reviewer flagged two checker artefacts, both confirmed against the source: a LinkedIn href with an invented suffix (the source is plain `abhinav-lenkala`), and a resume filename that is the download name rather than a broken link.

Unverified: mobile, share metadata, the LinkedIn profile, sound, kicking the ball with a mouse click.

EAFC verdict: closer (lit jumbotron, padded tunnel, mounted signs, closed cabinet, paired boots). Cloth, carpet, and floating signs and trophies keep it from fully landing.

Actions (round 7):

- Stadium screen in the still view: already lit. The Contact still (desktop and phone) shows the "LENKALA 19" screen; the home still is too far away to read it.
- Floor: the crest now sits in a woven centre circle, set back so it's whole at every common size (1280x720 up to 1920x1200, and phones both ways). Warm pools of light from the downlights fall on the carpet. If the circle doesn't fit, the overview framing raises the room first and only then widens the lens a little. No new furniture.
- Shirts: re-simulated so the sleeves hang down with weight and the shoulders slope over the hanger. Folds show as light and shade, with a polyester sheen on GPU, and each shirt casts a soft shadow on its locker.
- Signs: RESUME is clamped to a header bar across the whiteboard's posts and rests on the board. BLOG stands on the hutch's crown, the way PROJECTS sits on the cabinet.
- Trophies: the "floating gold cup" was Son's Golden Boot, held up on rods above its plinth; it now stands on its studs. The bench honours sat about 1 cm into the cushions; they now rest on them with contact shadows. The CVC shield is engraved (reeds, "SPECTRUM ANALYSIS", "CVC"). The honours stay on the bench, as the owner asked.
- Boots: the pink pair is now berry pink to plum, with a white soleplate, studs, white laces and a navy collar.
- Loading: every page's HTML carries its station's still, so there's no dark blank beat; the live room fades in over it. The live-3D choice is remembered across tabs and visits, and GPU-less visitors get a "Switch to the quick view" control. The room is kept, paused, behind the simple view, so coming back is instant. In software, the loader says up front that drawing takes a few seconds.
- Simple view: the sticky nav is opaque at every width. The narrow-screen fade was a mask on the whole bar; it's on the links now.
- "write-upunder": the hint is now one string. It was three text nodes, which some DOM readers join without the space.
- Ball: a mouse click kicks it (now covered by a test), and the "Kick me" label no longer flickers at the panel seams.

## Run-through after round 7 (2026-12-23, after PR #56)

Verdict as received: **pass with loading caveats.** A major overhaul since the previous night: most of the remaining nits are fixed, and nothing is broken once the room is warm.

Confirmed fixed:

- Loading: the static room shows under "Loading the room… / Warming up the floodlights", then the live room takes over, with no gate. (The reviewer's earlier "Step into the live 3D room" choice is now remembered, so every visit loads the live room.)
- Jerseys at home: all five backs are the same size, inside their dividers, on hanger hooks, with subtle shading and wrinkles.
- Carpet: the wider framing keeps the oval crest whole.
- Signs: BLOG is mounted on the corkboard frame and RESUME on posts above the tactics board; nothing hovers.
- Trophies: grounded, the shield plaque is engraved, and the gold cup stands on its base.
- Boots: the pink pairs read as cleats, one pair per locker cubby.
- Simple view: the sticky nav is opaque; the project write-ups and diagrams read well.
- "write-upunder" is fixed. The 404 reads "Page not found · That page isn't in the clubhouse".
- Stadium screen: lit in the live Contact view.

Still open:

- About close-up: the centre Lenkala shirt is oversized and overlaps the dividers. It looks flat and stiff, and the crest is mushy. The home shot is fixed; this close-up isn't.
- Cold loading (cloud browser, no GPU):
  - A deep link starts near-black, and the panel appears after about 20 s.
  - Coming back from the simple view showed over 35 s of dark loading.
  - One cold About click hung for minutes on "Loading the room…" until Escape (possibly the cloud GPU).
  - Warm navigation is instant; real-device times may differ.
- The pink cleats are still bright and flat up close. The silver bench trophy looks slightly wiry. The 404 panel sits over the loading room.

Passed: header, team sheet hide/show and its persistence, all sections and four project cards, the nav cycle, Escape, arrow keys, Tab focus, Enter kick, blog, simple view, the one-page PDF, and the sound toggle (audible). Links are exact, and click-through is verified (TaBet Live, CVC GitHub, LinkedIn, résumé PDF).

Unverified: mobile, share metadata, the LinkedIn/Instagram profiles, the jumbotron in the static/no-GPU view, kicking the ball with a mouse click, real-device load times.

Actions (round 8):

- About close-up:
  - My shirt no longer lifts out, grows and turns to show its front.
  - It hangs on its own hanger in its bay, back out and the same size as the other four, clear of the dividers.
  - On About, my bay's warm light comes up a little. With a GPU, the shirt sways gently on its hook and settles; with reduced motion it stays still.
- Cold loading without a GPU:
  - The loading ball's animation was starving the room of drawing time. The page's own frames are drawn on the CPU too, in the same process as WebGL. In software the ball now rests until the room has drawn: about 47% faster to the live room (home: 9 s → 5 s at a 4× slower CPU).
  - Two duplicate shader programs are no longer built.
- First paint:
  - Every page's HTML carries a tiny blurred copy of its station's still, so the first frame is a soft room, never near-black. The still itself is fetched at high priority.
  - The loader is a small panel over a light veil, no longer a dark screen.
  - A deep link's card is visible from the first paint.
- Don't hang: a lost WebGL context, an error in the room, or a watchdog (60 s in software, 90 s with a GPU, counted only while on screen and after downloads go quiet) falls back to the still room with "Try the live room again". Only the quick view forgets the live-room choice.
- Back from a fresh simple view: the home still shows at once, and the simple view fetches it at low priority when idle.
- 404: the card stands on the home still. No loader runs and no room downloads behind it.
- Props:
  - The pink cleats are calmer raspberry to plum, with a knit texture and a soft sheen on GPU.
  - The big-eared silver cup was re-modelled: broad domed ears, a stout stem and foot, an original design.
  - Without a GPU, gold, silver and steel now look like metal (cheap matcaps) instead of flat beige.
- Bug hunt fixes:
  - Alt/Cmd/Ctrl/Shift + arrow is left to the browser, in the room and on project cards.
  - The sound button hides under an open blog post.
  - The CVC shield sways in its close-up instead of spinning to show its blank back.

## Run-through after round 8 (2026-12-23, after PR #58)

Verdict as received: **pass, with one visual item still open.** Almost everything from the previous run-through is fixed or mitigated, with no regressions once warm.

Fixed or mitigated:

- Cold loading: the static room picture shows at once.
  - A deep link to About shows the picture and the card instantly, with no near-black panel. The software loader explains itself and offers "Switch to quick view", and the live room was up by about the 15-second check.
  - Coming back from the simple view is instant (it took over 35 s that morning), and an About click no longer hangs.
  - Timings are coarse and depend on the cloud GPU.
- About jersey: the centre Lenkala shirt is the same size and proportion as the others, with no overlap, legible and shaded. It still looks slightly flat next to its neighbours.
- Pink cleats: darker magenta with navy shading, and paired. The green pair is still bright, but paired and shaded.
- 404: the "Wrong turn." panel sits over the static room picture, with links home and to the simple view. Escape returns home.

Still open:

- King's bench trophy looks wiry, drippy and partly transparent, and shows a white L-shaped artefact while the room loads. It doesn't match Bale's solid silver cup.
- Naming: the 3D header says "Quick portfolio view" / "Switch to quick view", but the URL and the page title still say "simple". The simple view's tags for the Clubhouse project leave out "Blender", which the 3D card lists.

Passed: header, team sheet, all sections and four project cards, the diagram dialog, the bottom-nav cycle, Escape paths, arrow-key cycling with wrap-around, Tab focus and Enter, the sound toggle state, 404s. Links pass (TaBet Live, CVC GitHub, LinkedIn exact, one-page PDF). A checker artefact claimed the TaBet GitHub link points to a "TaBet-ML-Model-Edition" repo, but projects.ts has plain `TaBet`.

Unverified: mobile, share metadata, LinkedIn contents, actual sound output, kicking the ball with a mouse click, tuck persistence, exact cold-load seconds.

Actions (round 9):

- King's League Cup:
  - The white satin streamers draped over its handles read as drips and streaks, and caused the white L-shaped artefact.
  - The cup is re-exported without them (blender/agent-cups/league_cup.py, `RIBBONS=1` restores them), with handles 1.7× as thick. It now reads as solid silver next to Bale's cup, on GPU and in software.
- Naming:
  - /simple is the "Quick portfolio view" everywhere: header, 404, loader links and the page title. On a phone's narrow header it's "Quick view".
  - The GPU-less still was also called a "quick view" ("Switch to the quick view"). It's now the "picture view", so the two no longer share a name.
- Clubhouse tags: checker artefact. The simple view renders the same `tags` as the 3D card, and the live page lists Blender as a tag.
- Not changed: the slight flatness of my shirt next to its neighbours, and the bright green boots (paired and shaded, as reviewed).

## Run-through after round 9 (2026-12-23, after PRs #59–#61)

Verdict as received: **pass overall.** King's trophy is confirmed fixed in every view: a solid silver cup on a base, as solid as Bale's. That was the last open visual item from earlier in the day.

Held: loading (a lit static scene at once, with the no-GPU panel), deep-link cards over the picture view, uniform jerseys, darker pink cleats, mounted signs, a framed carpet, the stadium lit, and the blog and PDF. The 404 now reads "This page isn't here / Back to the room" over the static backdrop.

Reported as a regression: coming back from the simple view showed the loading overlay again (ready by about the 17-second check), and Escape from a 404 to home did a full reload (about 70 s, including failed reads in the cloud browser). In-app moves stay instant. The ball resets to centre after those reloads.

Still open, minor:

- The green cleats under Son are still bright neon.
- The page is the "Quick portfolio view" in its title and header, but its URL is still /simple/.
- The simple view's Clubhouse tags were reported as leaving out Blender.

Passed: header, team sheet and the four cards, the bottom nav, arrows, Escape paths, Tab focus and Enter, the picture-view choice carrying into a new deep-link tab, tuck persistence, kicking the ball with a mouse click (it rolled under the bench, with the kick sound), and the sound toggle. Links are exact; TaBet GitHub is plain `TaBet`.

Unverified: mobile, share metadata, LinkedIn contents, real-device and GPU load times, audio quality.

Actions (round 10):

- Return from the simple view: measured on round 8's build and today's, with a GPU and in software at a 4× slower CPU, by checking whether the room is drawn. Both behave the same: coming back is instant whenever the room was up before leaving, and the room finishes within about 0.6 s if you left early.
  - The gap that remained: the room waits up to 2.5 s for the page's own load before starting (PR #59). Leaving for the simple view inside that wait meant a cold room on the way back. It now starts at once, hidden, in that case.
  - What the reviewer saw fits a cold room after the 404's full reload.
- 404 full reload: a Next.js limit, not the site's code. Its router always does a full-page navigation away from its built-in not-found route (`NOT_FOUND_SEGMENT_KEY` in render-tree.js), and GitHub Pages serves that page for every unknown address. The 404 deliberately doesn't load the room, so the room starts fresh after it either way.
- Green cleats: olive-lime through deep green to navy, in knit, on a pale sole (they were highlighter yellow-green with a matching sole). The knit's sheen and flecks now follow each boot's colour.
- /simple/ URL: kept. Renaming the address would break links already shared; the page is named consistently everywhere it's shown.
- Blender tag: a checker artefact again. The live simple view's Clubhouse tags start with Blender.
- Bug hunt of the live site, run alongside this review (full notes in the session's BUGS.md):
  - Fixed: a page opened at its `index.html` address threw a hydration error, and loaded the room on posts and the simple view. `usePath()` now treats it as the same page everywhere.
  - Fixed: on a phone held sideways, the 404 card hid the bottom link bar.
  - Checked clean, including what the reviewer couldn't verify: share metadata (all pages; the og image is 1200×630), sound really playing, a mouse click kicking the ball, tuck persistence, keyboard use, back/forward spam, phones.
  - Left open (low): on a sideways phone the 404 card overlaps the name strip's corner by about 3 px; two links share the name "Back to the room" (the corner and the card's close button).
