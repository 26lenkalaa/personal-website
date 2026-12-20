# Abhi's Clubhouse

My personal website: a 3D soccer locker room you explore instead of scroll.
Click an object and the camera glides to it: my locker for **About**, the trophy
cabinet for **Projects**, the bookshelf for the **Blog**, the tactics board for my
**Resume**, and the tunnel to the pitch for **Contact**.

**Live:** https://26lenkalaa.github.io/personal-website/ · **Plain version:** [/simple](https://26lenkalaa.github.io/personal-website/simple/)

![The clubhouse overview](docs/screenshot.jpg)

## How it works

- **Next.js (App Router) + TypeScript + Tailwind**, exported as static files and
  deployed to GitHub Pages by [`.github/workflows/pages.yml`](.github/workflows/pages.yml)
  on every push to `main`.
- **React Three Fiber / three.js** draw the room. Everything is procedural: geometry is
  built in code and textures (shirts, signs, the tactics board, the TV) are drawn on
  canvases at 2-3x resolution so lettering stays sharp. No imported models.
- **Routing drives the camera.** Each section is a real page (`/about`, `/projects/…`);
  [`CameraRig`](src/components/clubhouse/CameraRig.tsx) eases the camera to the matching
  object in [`stations.ts`](src/content/stations.ts), and a small card
  ([`FocusCard`](src/components/FocusCard.tsx)) slides in beside it.
- **Performance:** about 3 ms per frame at 2x resolution on an M4 Pro; shaders compile in
  the background (`gl.compileAsync`) behind a loader; shadows only re-render while
  something moves.
- **Fallbacks and accessibility:** a plain [simple view](src/app/simple/page.tsx), a
  message and link if WebGL isn't available or the room fails to load, reduced-motion
  support, and links that work before the 3D room has loaded.

## Run it locally

```bash
npm install
npm run dev        # http://localhost:3000
```

Build exactly as the deploy does, then check the output:

```bash
PAGES_BASE_PATH=/personal-website npm run build
npm run test:smoke
```

Then run the browser tests, which click through the room and pages in the
built site (`e2e/`). The first time, download the test browser with
`npx playwright install chromium`.

```bash
npm run test:e2e
```

## Editing content

All of the words live in [`src/content/`](src/content):

| File | What's in it |
| --- | --- |
| `site.ts` | Name, bio, links, experience, education, skills (drawn on the tactics board) |
| `projects.ts` | Projects (each one is a trophy) |
| `posts.ts` | Blog posts (each one becomes a book on the shelf) |
| `stations.ts` | Where the camera goes for each object |

Built with [Claude Code](https://claude.com/claude-code) as an AI pair programmer.
