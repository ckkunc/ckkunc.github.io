Portfolio asset provenance
==========================

Observatory redesign
-------------------

- `src/lib/observatory.ts` draws the black hole, stars, and grass with characters. Layered mountain silhouettes carry sparse character marks along their ridges. Native scrolling controls the pullback, and slow orbital flow and occasional gusts animate the scene.
- The left valley holds a blue lake with an inverted reflection of the black hole. The right hill supports a shaded brass telescope with a finder scope and articulated tripod. Reduced motion shows a still landscape and name.
- `public/fonts/OpenAISans-Regular.woff2`: OpenAI Sans Regular, retrieved from OpenAI's official font CDN at https://cdn.openai.com/common/fonts/openai-sans/v2/OpenAISans-Regular.woff2. Typeface reference: https://openai.com/brand/.
- `public/og.png`: a 1200 × 630 render of the actual opening character art with the site's name in OpenAI Sans.
- `public/favicon.svg`: a small, original vector black-hole mark.

Build with `pnpm --filter @workspace/personal-site build`, type-check with `pnpm --filter @workspace/personal-site typecheck`, and run the scroll/reduced-motion/wind checks with `node --test artifacts/personal-site/src/lib/observatory.test.ts` from the repository root. Native macOS build packages are available alongside the existing Linux CI packages.

Valley lake and koi
-------------------

- Scrolling past the wide valley view glides toward the lake and fades into a wide view of the koi. `src/lib/pond.ts` draws lily pads, currents, ripples, and reflected starlight as characters.
- `src/lib/koi.ts` maps a shore route, a counterclockwise center route, and a shaded route on the left. Phones use two smaller routes above the About copy. Each koi drifts off its route, banks on turns, and rises and sinks on its own timing.
- `src/lib/koi-art.ts` shades each silhouette with muted colors, broad markings, and a short broken highlight. The fish retain their smooth turns, tail strokes, and changes in depth. Reduced motion shows a still frame.
- `public/og-pond.png` is an archived 1200 × 630 render of the pond.
- The About section sits beside the koi at `/#about`. The build generates a redirect for existing `/about/` links.
- Pond motion and ripple checks: `node --test artifacts/personal-site/src/lib/pond.test.ts`.

Archived cassette assets
-----------------------

- `public/images/story-cassette-player.png`: imagegen edit of the photograph supplied by Christopher Kim. Blue and silver body, orange headphones, and original composition preserved; the visible branding reads STORY and the glass is emptied for the interactive cassette. The application clips the photograph to the product silhouette.
- `public/images/cassette.png`: imagegen-created photographic cassette with a blank cream paper label. A CSS color blend recolors only the exposed middle stripe to each company's color, preserving the paper, housing, and photographic texture. Live HTML centers the company name above the reels and a smaller monochrome logo in the lower cream label; the hubs rotate and the entire cassette changes on navigation.
- `public/images/databricks-logo.svg`: Simple Icons / react-icons, SiDatabricks.
- `public/images/amazon-logo.svg`: Font Awesome / react-icons, FaAmazon.
- `public/images/mercor-logo.svg`: https://www.mercor.com/images/m_logo.svg
- `public/images/fidelity-logo.ico`: https://digital.fidelity.com/ctgw/digital/prelogin/assets/favicon.ico
- `public/Christopher-Kim-Resume.pdf`: supplied by Christopher Kim.

The cassette source is 1536 × 1024 pixels. Shelf tapes render at full opacity without rotation, and labels remain live vector text/logo elements. A requested higher-resolution imagegen edit returned the same dimensions with a baked background, so it was not substituted for the cleaner original. The shelf detail view shows the original at a larger scale without stretching its pixels.

Cassette loading reuses the original image and live lettering in a temporary, noninteractive overlay. The overlay moves continuously from the shelf into the glass using the SVG window's actual screen transform; the original shelf button remains focusable. Liner notes open immediately on landing, alongside a brief glass glint. Repeated selections and canceled loads cannot open stale notes. Reduced motion skips transport and glint. Liner notes use the existing Radix dialog primitives, with CSS paper folds, company-colored spines, and internally scrolling content on small screens. Lighting uses layered shadows and a transient CSS gradient over the glass; no new raster assets were needed.

Company marks identify the organizations listed in the portfolio. Source icon licenses remain available in the installed react-icons package.

The four cassette lettering styles are self-hosted WOFF2 subsets from Google Fonts, limited to each company name (about 17 KB total): Barlow Condensed 700 for Databricks, Permanent Marker 400 for Mercor, Caveat 700 for Amazon, and Special Elite 400 for Fidelity. Each font's license is included beside it in `public/fonts/`. Sources: https://fonts.google.com/specimen/Barlow+Condensed, https://fonts.google.com/specimen/Permanent+Marker, https://fonts.google.com/specimen/Caveat, and https://fonts.google.com/specimen/Special+Elite. These subsets are for the fixed cassette labels only; additional lettering requires a new subset.

Local development uses the existing pnpm workspace. Build the portfolio with `pnpm --filter @workspace/personal-site build`. Run TypeScript checks with `pnpm --filter @workspace/personal-site typecheck` and the navigation/loading tests with `node --test artifacts/personal-site/src/lib/player.test.ts artifacts/personal-site/src/lib/tape-loading.test.ts` from the repository root (Node 24).
