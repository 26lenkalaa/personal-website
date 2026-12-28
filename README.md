# abhinav lenkala

My personal site: one plain page, made for reading.

**Live:** https://26lenkalaa.github.io/personal-website/

Black, white and blue, set in Literata. The reeds beside the introduction are drawn in code
(`src/components/Reeds.tsx`) and bend in the wind; the blue one is for "man is but a thinking
reed", the line my first post is about.

## Editing it

| To change | Edit |
| --- | --- |
| My details, experience, education, skills | `src/content/site.ts` |
| Projects | `src/content/projects.ts` |
| Blog posts (each gets its own page) | `src/content/posts.ts` |
| Colours | the top of `src/app/globals.css` |
| The resume PDF | `python3 scripts/public_resume.py SOURCE.pdf public/resume.pdf`, which takes my phone number out |

## Running it

```bash
npm install
npm run dev
```

Next.js static export, Tailwind, and a handful of Playwright tests:

```bash
PAGES_BASE_PATH=/personal-website npm run build
npm test
```

Every push to `main` builds, tests and publishes to GitHub Pages.

## The old version

Until December 2026 this was a 3D room built with Blender and React Three Fiber. It's kept at the
[`clubhouse-3d`](https://github.com/26lenkalaa/personal-website/tree/clubhouse-3d) tag.
