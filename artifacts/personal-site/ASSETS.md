Portfolio asset provenance
==========================

Black hole and archived observatory
----------------------------------

- The homepage uses `src/lib/accretion.ts` and `src/lib/black-hole.ts` for the ASCII black hole. The camera looks toward the shadow from just above the disk. On resize, the renderer traces light paths from a finite distance in Schwarzschild geometry. The foreground covers the lower rim. The streams near the camera, the light from plunging gas, and the moving rim highlights are stylized for the character grid.
- The renderer caches 128 shades of ASCII characters at the screen’s pixel density and reuses them as the disk turns. Passing a pointer over visible gas displaces the letters and briefly brightens them. Reduced motion holds the opening frame and disables pointer effects.
- Visual reference for light bending and Doppler beaming is [NASA Goddard’s accretion disk visualization](https://science.nasa.gov/svs/black-hole-accretion-disk-visualization/). All frames are generated in the browser.
- `src/components/ObservatoryScene.tsx` retains the scroll-driven landscape, telescope, and pond for future use. The left valley holds a blue lake with an inverted reflection of the black hole.
- `public/fonts/OpenAISans-Regular.woff2`: OpenAI Sans Regular, retrieved from OpenAI's official font CDN at https://cdn.openai.com/common/fonts/openai-sans/v2/OpenAISans-Regular.woff2. Typeface reference: https://openai.com/brand/.
- `public/og.png` is a 1200 × 630 frame from the homepage renderer at 7.65 seconds with the site's name in OpenAI Sans.
- `public/favicon.svg`: a small, original vector black-hole mark.

Build with `pnpm --filter @workspace/personal-site build`, type-check with `pnpm --filter @workspace/personal-site typecheck`, and run the animation checks with `node --test artifacts/personal-site/src/lib/{accretion,black-hole,observatory}.test.ts` from the repository root. Native macOS build packages are available alongside the existing Linux CI packages.

Valley lake and koi
-------------------

- In the archived observatory scene, the pond follows the landscape as it scrolls out of view. `src/lib/pond.ts` draws the banks, stones, reeds, lily pads, and ripples using ASCII characters.
- `src/lib/pond-layout.ts` defines the shoreline used by the renderer and the fish routes. Phones frame the pond above the About copy. Each koi drifts off its route, banks on turns, and changes depth on its own timing.
- `src/lib/koi-art.ts` renders each moving silhouette as colored ASCII characters. Reduced motion shows a still frame.
- `public/og-pond.png` is an archived 1200 × 630 render of the pond.
- The archived About section sits beside the koi. The build redirects existing `/about/` links to the homepage.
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
