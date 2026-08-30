# heyclicky landing — clone

A 1:1 static clone of the [heyclicky.com](https://www.heyclicky.com/) landing page:
the original server-rendered markup and stylesheet, every asset (videos, images,
fonts, sounds, Rive file), and a vanilla-JS port of the site's client runtime so all
interactions and animations behave like the original.

**Live:** https://clicky-landing-beta.vercel.app

> Built as a submission for the GrowthX build-week challenge — "rebuild
> heyclicky.com exactly as is." Not affiliated with or endorsed by heyclicky /
> Humansongs, Inc. All branding, copy, video and image assets belong to them and
> are included only so the replica renders; this repo is a study exercise, not a
> product, and nothing here is offered for reuse.

## Run locally

```sh
npm start          # → http://localhost:3000
```

## Deploy

`vercel.json` pins the project to a static deploy (`framework: null`, no build
step) and `.vercelignore` keeps `server.js` / `package.json` out of the upload so
Vercel doesn't mistake it for a Node backend. The `.vercel/` link directory is
gitignored — run `vercel link` once to point a clone at your own project.

```sh
vercel link        # first time only
vercel --prod
```

`server.js` is a tiny dependency-free static server with correct MIME types and
HTTP Range support (needed for `<video>` seeking / `preload="metadata"`). Any other
static host (Vercel, `npx serve`, nginx) works too — everything is plain files.

## Layout

```
index.html            original SSR markup (assets re-pointed to /assets, /fonts)
trust/index.html      /trust
changelog/index.html  /changelog (22 lazy-loaded demo videos)
careers/index.html    /careers (roles modal, glass CTA)
privacy-policy/…      /privacy-policy
about/index.html      /about (timeline, in-view videos, FAQ)
new/index.html        /new (noindex variant of the home page, as on the original)
404.html              Next-style "404: This page could not be found."
api/sink.mjs          POST event sink (204) — same contract as the original's beacons
api/subscribe.mjs     mobile "send it to me" endpoint (acknowledges; no mailer)
robots.txt, sitemap.xml, opengraph-image.jpg
styles.css            original stylesheet (font URLs re-pointed to /fonts)
pages.css             the four per-route stylesheets, concatenated
app.js                vanilla port of the client runtime (see below)
server.js             static server (npm start); serves dir/index.html for clean URLs
assets/               all site media incl. footer.riv + rive.wasm, changelog/, avatars/
fonts/                Inter, Geist Mono, Instrument Serif (woff2, the site's exact files)
vendor/rive.js        @rive-app/canvas 2.38.4 UMD runtime (footer wordmark animation)
clicky/assets/        mobile control-center gloss texture
```

## What `app.js` reproduces

- **Menubar** — live clock, battery (real `navigator.getBattery` when available,
  otherwise a time-of-day curve), Wi-Fi / now-playing / Bluetooth hover pills,
  the headphones "now playing" YouTube player with volume ducking, blinking logo
  (CSS), and the mobile control-center menu.
- **Hero** — draggable clutter (windows drag by their title bar), hover-to-grow
  video windows with play/scrub/volume controls, the `hello.mov` player with the
  liquid-glass "play video" pill that follows the cursor, green-dot zoom into a
  fullscreen window modal (and back), folder easter eggs (team photo / trailer),
  and the songs that play while dragging the phone or Pikachu.
- **Features** — the three demo rows are built client-side like the original:
  animated voice bars, chat bubbles with SVG-shaped tails and typewriter text,
  and the row nearest the viewport centre auto-plays its demo while the others dim.
- **The dream** — arches video plays only in view; scroll-reveal groups.
- **Feedback** — spring-physics marquee driven by scroll; "join them" scrolls up.
- **Pricing** — WebGL cloud sky shader (static image fallback on low-power /
  no-WebGL), liquid-glass SVG filters for cards and the toggle, monthly/yearly
  toggle with the sliding pill, per-digit price pop animation, "save $x/mo"
  badges, scroll parallax spring, tap-scale feedback.
- **FAQ** — spring-animated accordion (one open at a time, rotating plus icon).
- **Footer** — reveal on scroll, Rive wordmark animation, hidden "heals" egg,
  folder → demo-day video modal, "support" copies the email to the clipboard,
  product links smooth-scroll.

- **Sub-pages** — `/trust`, `/changelog`, `/careers`, `/privacy-policy` with
  their own runtime bits: page-aware menubar/control-center nav, careers role
  modal + cursor-following glass CTA, changelog videos that load and play only
  in view.

Analytics (PostHog-style sink, Meta pixel, gtag) were intentionally left out; the
`track`/`metaTrack` calls are no-ops.

## Parity notes

- Fonts are the site's own woff2 files served from `/fonts`; with them, heading,
  nav, and button widths match the original to 0.01px at 390 / 1200 / 1440.
- Scroll-reveal works like the original: an inline `<body>` script adds
  `js-reveal` at parse time and removes it after 4 s if nothing has been
  revealed yet, so early scrollers get the fade-ins and full-page captures still
  paint every section.
- Head metadata (canonical, OG/Twitter image, JSON-LD on the home page),
  `/robots.txt`, `/sitemap.xml`, the 404 page, trailing-slash 308 redirects and
  the `/api` contracts match the original; third-party pixels (Meta, gtag,
  Vercel Analytics) are deliberately not loaded.
- Parity is checked with headless Chrome (`document.documentElement.scrollHeight`
  and key element widths are identical on all five routes).
