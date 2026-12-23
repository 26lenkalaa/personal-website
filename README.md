# Abhi's Clubhouse

Abhinav Lenkala's portfolio, built as a 3D football dressing room you explore instead of scroll.
Click an object and the camera glides to it, and a card opens beside it:

| Object | Section |
| --- | --- |
| The lockers (locker 19 is mine) | About |
| The trophy cabinet | Projects |
| The tactics board | Resume |
| The boot room | Blog |
| The players' tunnel | Contact |

**Live:** https://26lenkalaa.github.io/personal-website/ · **Plain one-page version:** [`/simple`](https://26lenkalaa.github.io/personal-website/simple/)

![The clubhouse overview](docs/screenshot.jpg)

The look aims for an EA Sports FC career-mode dressing room: navy, cream and gold, with
Barlow Condensed (signs, labels, kit lettering) and Cormorant Garamond (headings and reading text).

## Stack

- Next.js 16.5 (App Router, static export), React 19, TypeScript
- React Three Fiber 9, three.js r187 (`three@^0.187`), drei 10, `@react-three/postprocessing` 3
- Tailwind 4, `motion` 15
- Playwright 1.66 for browser tests

## Getting started

```bash
npm ci
npm run dev        # http://localhost:3000
```

Production build, served the way GitHub Pages serves it:

```bash
PAGES_BASE_PATH=/personal-website npm run build
PORT=4173 node scripts/serve-out.mjs     # http://localhost:4173/personal-website/
npm run test:smoke                       # checks the built files
```

The site is a GitHub Pages *project* site, so it lives under `/personal-website/`, not `/`.
`PAGES_BASE_PATH` makes every link and asset path carry that prefix; without it the built
site's links break. `serve-out.mjs` serves `out/` under the same prefix.

## Tests

```bash
npx playwright install chromium webkit   # first time
npx playwright test                      # all projects (needs a build in out/)
npx playwright test --project=chromium
```

- Four projects: `chromium` (desktop Chrome), `webkit` (desktop Safari), `android` (Pixel 7) and `iphone` (iPhone 15).
- `PORT=4205 npx playwright test` points the tests at a different port, so several checkouts can test their own builds side by side.
- `SOFTWARE_GL=1` renders WebGL on the CPU (SwiftShader), like CI's GPU-less machines.
- Machines without a GPU get a pre-rendered still of the room by default. The tests are about the live room, so the config sets `room:3d` in storage; `?room=3d` in the address does the same by hand. `e2e/still.spec.ts` clears it to test what a GPU-less visitor really gets.

## Deploy

[`.github/workflows/pages.yml`](.github/workflows/pages.yml) runs on every push to `main`:
build, lint and smoke test, then the Playwright jobs, then publish to GitHub Pages.

- Chrome (2 shards), Android (2 shards) and iPhone gate the publish.
- Desktop Safari (`e2e-safari`) runs as its own job and does **not** block it: it draws the 3D room in software on CI and takes 15 to 30+ minutes. Phone Safari (the `iphone` job) still gates.

## How the room is built

**Models and lighting.** The models in `public/models/*.glb` and the baked lighting are generated
from scripts in [`blender/`](blender) (Blender, headless). See [`blender/README.md`](blender/README.md)
for the full re-bake steps. In short:

- `bake_room.py` bakes the floor, walls and ceiling light from an export of the room (`export_room.mjs` makes that export), then `compose_lightmaps.py` mixes light and ambient occlusion, and `smooth_lightmaps.py` / `convert_prop_lightmaps.py` write the maps.
- The tunnel and the trophy cabinet have their own bake scripts (`blender/agent-architecture/`, `blender/agent-cabinet/cabinet/bake_cabinet.py`); their maps are kept when the shell is re-baked.
- Light maps are in `public/lightmaps/matchday/`. The per-surface gains go in [`lightmaps.ts`](src/components/clubhouse/lightmaps.ts).
- Look presets (exposure, grade, fog, floor, light-map set) are in [`looks.ts`](src/components/clubhouse/looks.ts) and chosen with `?look=` (default `matchday`; also `current`, `daylight`, `polished`, `programme`).

**Components** (`src/components/clubhouse/` unless noted):

| Piece | Files |
| --- | --- |
| Canvas, loader, fallbacks | `ClubhouseCanvas`, `StillRoom` |
| Scene, lights, post-processing, performance | `Scene`, `WarmthEffect`, `PrintEffect` |
| Camera moves and where each object's view is | `CameraRig`, [`src/content/stations.ts`](src/content/stations.ts) |
| The room shell and props | `Room`, `Ceiling`, `Props`, `Wear`, `Personal`, `Honours` |
| Lockers and shirts | `Lockers`, `LockerKit`, `Shirt` |
| Sections | `TrophyCabinet`, `Whiteboard`, `BootRoom`, `Tunnel`, `StadiumScreen` |
| Clickable areas | `Hotspot` |
| Overlay UI (`src/components/`) | `HUD`, `FocusCard`, `PostView`, `Sound`, `Gamepad`, `Analytics` |

Each section is also a real page (`/about`, `/projects/<slug>`, `/blog/<slug>`, ...), so links work
before the room loads. The route picks the station, and `CameraRig` eases the camera there.

## Reach and performance

- **No GPU** (software WebGL): visitors get a pre-rendered still of the room with working links ([`StillRoom`](src/components/clubhouse/StillRoom.tsx), images in `public/stills/`). They can opt into the live room. Re-capture the stills after any visual change, on a machine with a GPU:
  ```bash
  PAGES_BASE_PATH=/personal-website npm run build
  PORT=4205 node scripts/serve-out.mjs &
  node scripts/capture-stills.mjs http://localhost:4205/personal-website/
  ```
- **Software WebGL forced on** (the live room without a GPU): Lambert materials, no shadows, CPU-painted canvases, 0.75 pixel ratio.
- **On GPUs:** adaptive resolution (drei's `PerformanceMonitor` lowers the pixel ratio when frames run long; max 2x).
- **No WebGL:** a message with a link to the simple view. **No JavaScript:** a note and a link to `/simple`. Reduced-motion is respected.

## Content

All text lives in [`src/content/`](src/content):

| File | What's in it |
| --- | --- |
| `site.ts` | Name, tagline, bio, public links, experience, education, skills (drawn on the tactics board), resume path |
| `projects.ts` | Projects (each is a trophy in the cabinet) |
| `posts.ts` | Blog posts (each is a clipping in the boot room) |
| `stations.ts` | The five stations: route, label and camera view |

**Add a blog post:** append an object to `posts` in `posts.ts` with `slug`, `title`, `date` (YYYY-MM-DD),
`summary` (sentences quoted from the post), `body` (an array of paragraphs) and optional `signoff`.
It gets a page at `/blog/<slug>` and a clipping in the boot room. The boot room's "match stats" sheet
(post, word and latest-post counts) appears once there are 3 posts (`STATS_FROM` in `BootRoom.tsx`).


The resume PDF is `public/resume.pdf` (without a phone number).

## Extras

- **Sound:** optional synthesised effects, **off by default**; a switch at the bottom right turns it on (remembered in `localStorage`).
- **Controller:** gamepads work for moving between stations and going back (`Gamepad.tsx`).
- **Analytics:** [GoatCounter](https://26lenkalaa.goatcounter.com), cookie-free and anonymous. It loads only for real visitors: not on localhost and not in automated browsers (`navigator.webdriver`). Each section counts as a page view. The default account code is `26lenkalaa`; set the repository variable `GOATCOUNTER_CODE` to override it at build time.

## Repo layout

```
src/app/            routes: /, /about, /projects, /resume, /blog, /contact, /simple
src/components/     overlay UI; clubhouse/ holds the 3D room
src/content/        all site text and the station camera views
src/lib/            small helpers (render tier, sound, paths, readiness)
public/             models/, lightmaps/, stills/, textures/, projects/, resume.pdf
blender/            model, bake and export scripts (see blender/README.md)
scripts/            serve-out, capture-stills, smoke-test, make-icons
e2e/                Playwright tests
docs/               screenshot and design notes
.github/workflows/  pages.yml: build, test, deploy
```

Built with [Claude Code](https://claude.com/claude-code) as an AI pair programmer.
