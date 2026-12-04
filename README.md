# Claude Academy — animated intro

A 20-second vertical (1080×1920, 60 fps) paper-cut intro, built only with code:
Canvas 2D (`src/anim.js`) rendered frame-by-frame in headless Chromium (Playwright), encoded with ffmpeg.

Output: `out/claude-academy.mp4`. Mascot reference: `reference/mascot.png`.

```bash
npm install
npm run render                                   # full MP4
node render.mjs --stills 3.5,9,18.6               # single frames -> out/stills/
node render.mjs --sheet --step 0.5 --from 7 --to 12   # contact sheet -> out/contact-sheet.png
```

## Tweaking
`animation.config.json`:
- `scenes` — seconds per scene (intro, workspace, modules, ecosystem, finale). Everything inside a scene stretches with it, so `"finale": 6` slows the ending down.
- `expressiveness.surprise` / `hopHeight` — how big the mascot's reactions and jumps are.
- `text` — every on-screen string.
- `fps`.

Choreography lives in `src/anim.js`, authored on a 20 s base timeline (`mascotState`, `boardRect`, `ITEMS`, `CARD_*`, `ENVS`).

# KUPER y AGENCIA BE — "Tu Agente de IA en WhatsApp" (10 s promo)

Same engine, separate scene: `src/kuper.js` / `src/kuper.html`, text, prices and background colour in `kuper.config.json`.

```bash
node render.mjs --page src/kuper.html --config kuper.config.json --out out/kuper-media.mp4
```

# Kuper Media — "Agentes de IA a la medida" (15 s explainer)

`src/agent.js` / `src/agent.html`, timings per scene + all text in `agent.config.json`.
The logo (`assets/kuper-logo.png`) is embedded via `assets/kuper-logo.js` and drawn unmodified on a paper plaque.

```bash
node render.mjs --page src/agent.html --config agent.config.json --out out/kuper-agente.mp4
```

# Tradius Hispana — sitio web (`site/`)

One-page site for Tradius Hispana (tradius.es), consultoría de importación y exportación
México – España. Layout and interactions follow the structure of terminal-industries.com
(floating glass nav, scroll-driven 3D hero with letter-by-letter headlines, grid wall, cards,
calculator, scrubbed steps with a rolling counter, tabbed carousel, contact form, tabbed FAQ) with
Tradius' own logo, partners, services, events and contact details taken from their current site.
Fonts (Inter Tight, JetBrains Mono — both OFL) are bundled in `site/fonts/`.

## Container ship 3D model (`site/ship/`)

Procedural Three.js container ship rebuilt from a top-down reference photo (hull loft, forecastle,
468 containers as one InstancedMesh, lashing bridges, superstructure). Only the top colour of each
container stack was sampled from the photo; everything else is generated geometry.
Three.js r170 is vendored in `site/ship/vendor/` (MIT, see `THREE-LICENSE`).
Open `/ship/` on the running site (views: `?view=top|three|side`).

## Sitio en PHP con panel de administración (`site/`)

The landing page is now PHP + SQLite (`site/index.php`). The hero is the 3D container ship
(`site/hero-ship.js`) driven by scroll: it sails in at sunset, the camera climbs to the top-down
view while a wireframe "digital twin" lights up at night.

**Requirements:** PHP 8.1+ with `pdo_sqlite` (GD optional, used to shrink uploaded images). No MySQL needed.

**Install:** upload the contents of `site/` to the hosting, make `site/data/` and `site/uploads/`
writable by PHP, then open `/admin/` once to create the administrator account (only possible while
no account exists).

**Panel (`/admin/`):** edit Eventos, Socios, Servicios and Preguntas frecuentes (add / edit / hide /
reorder / delete, with images), every text on the page (grouped by section, including contact
details and LinkedIn), the promotion (on/off, end date, discount, texts) and the newsletter box, and
see the promotion sign-ups, contact messages and newsletter subscribers, with CSV export for Excel.
Past events hide themselves; an event can show its date as text ("Diciembre 2026") when the day is
not known yet.

**Calculadora de importación:** customs value = goods + freight + insurance; duty = customs value ×
duty %; import VAT (21 / 10 / 4 %) on customs value + duty; plus clearance fees. It is an estimate:
the page says so and invites the visitor to confirm the duty rate with Tradius.

**Starting content:** partner logos and the Fruit Attraction picture ship in `site/img/` (the
panel can replace them; replaced bundled images are not deleted). The privacy text is a starting
point copied from tradius.es — have it reviewed. No analytics or advertising cookies are used, only
the technical session cookie the forms need, so no cookie banner is required.

**Security notes:** CSRF tokens on every form, prepared statements, rate limits on login and forms,
honeypot against bots, uploads checked by content type and re-encoded, PHP disabled in `uploads/`.
On Apache the `.htaccess` files block `data/` and `includes/`. On Nginx add:

```nginx
location ~ ^/(data|includes)/ { deny all; }
location ~ ^/uploads/.*\.php$ { deny all; }
```

The database file gets a random name, and `KUPER_DATA_DIR` can point it outside the web root.

**Run locally:** `cd site && php -S 127.0.0.1:8080` then open http://127.0.0.1:8080 and /admin/.
