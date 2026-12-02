# CENTRIS — Colour-only website theme (v2, Next.js + Tailwind)

Reference: https://www.centris.ca/en
Version: 2.0 — December 2026. Replaces v1. Changes from v1 are listed in §12.

---

## 1. Mandatory implementation scope

Apply this colour system to the existing website across every page, component, breakpoint and interaction state. This is a **colour migration only**, not a redesign. Inspect the existing code and reuse its selectors, components, theme tokens and state logic. Do not replace components or copy Centris layouts.

**Accuracy:** HEX values are reconstructed visual approximations of Centris.ca (including hover/pressed colours), not verified computed CSS or official brand tokens. For exact matching, inspect Centris in a real browser and substitute verified values before implementation (§10 step 2). Do not claim exact fidelity without that check.

### Allowed changes

- Text, links, backgrounds, borders, dividers, icons, SVG UI fills and strokes, focus-ring colours, ring-offset colours, caret, placeholder, accent-color and selection colours.
- Colours in existing gradients, shadows, overlays, pseudo-elements, CSS variables, Tailwind colour utilities/config and existing animated colour keyframes.
- Colour-specific alpha channels where needed for contrast; preserve overall element opacity and existing animation opacity keyframes.
- Next.js `viewport.themeColor` value (browser UI colour).

### Prohibited changes

- No changes to layout, HTML/JSX structure, component hierarchy, content, images, logos, typography, font sizes or weights, line heights, spacing, alignment, sizing, breakpoints, border widths/styles/radii, shadow geometry, gradient geometry or ring widths/offsets.
- No changes to animation duration, easing, transforms, keyframes unrelated to colour, GSAP/Three.js/Framer Motion behaviour, scroll effects, transitions, interactions, routing, data fetching, APIs or functionality.
- Do not introduce new gradients, shadows, animations, underlines, focus-ring geometry or hover movement. Do not apply blanket selectors that override existing component intent.
- Do not recolour photos, favicons, external brand logos, map imagery/tiles or third-party brand marks (payment logos, social icons in brand colours, embedded widgets).

---

## 2. Colour palette and CSS tokens

White is the dominant surface, navy for text and primary actions, mint the main accent, blue/violet sparingly. Target balance: **~70% white/light surfaces, ~20% navy, ~10% accents** (guideline, not a measured audit). Preserve the existing distribution of sections and component variants.

Token names are illustrative; if the project already has tokens (e.g. shadcn `--primary`), map to those instead of creating a parallel theme (§3.3).

> **Emirate08 implementation:** colours are defined once, in the `@theme` block of `src/app/globals.css`, as `--color-*` tokens. Tailwind v4 generates the utilities (`bg-navy`, `text-ink`, …) and also exposes each token as a CSS variable on `:root`, so plain CSS uses `var(--color-navy)` etc. The raw `--brand-*` / `--surface-*` / `--text-*` names below are **not** defined in the project. Navy was later darkened to `#04022E` (hover `#1A1850`, pressed `#02011C`).

```css
:root {
  /* Brand */
  --brand-navy: #080653;
  --brand-navy-hover: #232068;      /* a.k.a. "navy-soft" in the PDF */
  --brand-navy-pressed: #05043D;
  --brand-mint: #41C9AE;
  --brand-mint-hover: #32B99E;
  --brand-mint-pressed: #28A68E;
  --brand-violet: #C77DD4;
  --brand-violet-hover: #B96BC8;
  --brand-violet-pressed: #B064C0;
  --brand-blue: #6399F8;
  --brand-blue-hover: #5087E9;
  --brand-blue-pressed: #4680E3;

  /* Surfaces */
  --surface-main: #FFFFFF;
  --surface-soft: #F7F8FB;
  --surface-mint: #EAF8F4;
  --surface-violet: #F7EEFA;
  --surface-blue: #EFF4FF;
  --surface-inverse: #080653;

  /* Text */
  --text-primary: #080653;
  --text-secondary: #5C607B;
  --text-placeholder: #5C607B;
  --text-on-dark: #FFFFFF;
  --text-on-dark-muted: #DFE2EB;
  --text-on-accent: #080653;        /* always navy on mint / violet / blue fills */

  /* Borders & decoration */
  --border-subtle: #DFE2EB;         /* decorative separation only — 1.3:1 */
  --border-control: #8589A1;        /* form controls, chips — 3.45:1 */
  --decorative-muted: #A4A8BB;      /* icons/illustration only — never text */

  /* Focus */
  --focus-light: #080653;
  --focus-dark: #FFFFFF;
  --focus-offset-light: #FFFFFF;
  --focus-offset-dark: #080653;

  /* Disabled */
  --disabled-bg: #F7F8FB;
  --disabled-text: #8589A1;
  --disabled-border: #DFE2EB;

  /* Status */
  --error: #B42318;
  --error-bg: #FFF1F0;
  --success: #176B50;
  --success-bg: #EAF8F4;
  --warning: #805400;
  --warning-bg: #FFF6DD;
  --info: #080653;
  --info-bg: #EFF4FF;

  /* Effects */
  --shadow-colour: rgb(8 6 83 / 8%);
  --shadow-hover-colour: rgb(8 6 83 / 12%);
  --overlay-colour: rgb(8 6 83 / 50%);

  /* RGB channels (Tailwind v3 opacity modifiers) */
  --brand-navy-rgb: 8 6 83;
  --brand-mint-rgb: 65 201 174;
  --brand-violet-rgb: 199 125 212;
  --brand-blue-rgb: 99 153 248;
}
```

### 2.1 Chart / data-viz palette (only if charts exist)

Order: `#080653`, `#41C9AE`, `#6399F8`, `#C77DD4`, `#8589A1`. Gridlines `#DFE2EB`, axis labels `#5C607B`. Do not encode meaning by colour alone; keep existing labels/legends.

### 2.2 Dark mode

Centris has no reference dark theme. Rule:
- If the project has **no** dark mode → nothing to do.
- If it **has** dark mode (`dark:` classes, `.dark`, `prefers-color-scheme`) → do not remove it. Use `--surface-inverse` (#080653) as dark page background, `--brand-navy-hover` (#232068) as raised surface, white / `#DFE2EB` text, mint accent, white focus ring. Verify contrast and **report** dark mode as an unverified extrapolation.

---

## 3. Tailwind & Next.js integration

First detect the setup: Tailwind **v4** (`@import "tailwindcss"` in CSS, `@theme`) or **v3** (`tailwind.config.{js,ts}`), and whether **shadcn/ui** is present (`components.json`, `components/ui/`). Tokens live in `app/globals.css` (App Router) or `styles/globals.css` (Pages Router).

### 3.1 Tailwind v4

```css
@theme inline {
  --color-navy: var(--brand-navy);
  --color-navy-hover: var(--brand-navy-hover);
  --color-navy-pressed: var(--brand-navy-pressed);
  --color-mint: var(--brand-mint);
  --color-mint-hover: var(--brand-mint-hover);
  --color-mint-pressed: var(--brand-mint-pressed);
  --color-violet: var(--brand-violet);
  --color-violet-hover: var(--brand-violet-hover);
  --color-violet-pressed: var(--brand-violet-pressed);
  --color-sky: var(--brand-blue);
  --color-sky-hover: var(--brand-blue-hover);
  --color-sky-pressed: var(--brand-blue-pressed);

  --color-surface: var(--surface-main);
  --color-surface-soft: var(--surface-soft);
  --color-surface-mint: var(--surface-mint);
  --color-surface-violet: var(--surface-violet);
  --color-surface-blue: var(--surface-blue);

  --color-fg: var(--text-primary);
  --color-fg-muted: var(--text-secondary);
  --color-fg-placeholder: var(--text-placeholder);
  --color-line: var(--border-subtle);
  --color-control: var(--border-control);

  --color-error: var(--error);       --color-error-bg: var(--error-bg);
  --color-success: var(--success);   --color-success-bg: var(--success-bg);
  --color-warning: var(--warning);   --color-warning-bg: var(--warning-bg);
}
```
Note: `sky` overrides Tailwind's default `sky-*` only for the bare `sky` key; numbered `sky-500` etc. still exist — replace those via §3.4.

### 3.2 Tailwind v3

Use RGB channels so `bg-navy/50` keeps working:

```js
// tailwind.config.js → theme.extend.colors (merge with existing, don't replace)
navy:   { DEFAULT: 'rgb(var(--brand-navy-rgb) / <alpha-value>)',   hover: '#232068', pressed: '#05043D' },
mint:   { DEFAULT: 'rgb(var(--brand-mint-rgb) / <alpha-value>)',   hover: '#32B99E', pressed: '#28A68E' },
violet: { DEFAULT: 'rgb(var(--brand-violet-rgb) / <alpha-value>)', hover: '#B96BC8', pressed: '#B064C0' },
sky:    { DEFAULT: 'rgb(var(--brand-blue-rgb) / <alpha-value>)',   hover: '#5087E9', pressed: '#4680E3' },
surface: { DEFAULT: '#FFFFFF', soft: '#F7F8FB', mint: '#EAF8F4', violet: '#F7EEFA', blue: '#EFF4FF' },
fg:      { DEFAULT: '#080653', muted: '#5C607B', placeholder: '#5C607B' },
line: '#DFE2EB',
control: '#8589A1',
error:   { DEFAULT: '#B42318', bg: '#FFF1F0' },
success: { DEFAULT: '#176B50', bg: '#EAF8F4' },
warning: { DEFAULT: '#805400', bg: '#FFF6DD' },
```
Do not set `theme.colors` (without `extend`) — that deletes the default palette and breaks unmigrated classes.

### 3.3 shadcn/ui variable mapping

Change only the values of existing variables; keep names and format.

| shadcn var | Tailwind v3 (HSL channels) | v4 (hex) |
|---|---|---|
| `--background` | `0 0% 100%` | `#FFFFFF` |
| `--foreground` | `242 87% 17%` | `#080653` |
| `--card` / `--popover` | `0 0% 100%` | `#FFFFFF` |
| `--card-foreground` / `--popover-foreground` | `242 87% 17%` | `#080653` |
| `--primary` | `242 87% 17%` | `#080653` |
| `--primary-foreground` | `0 0% 100%` | `#FFFFFF` |
| `--secondary` | `225 33% 98%` | `#F7F8FB` |
| `--secondary-foreground` | `242 87% 17%` | `#080653` |
| `--muted` | `225 33% 98%` | `#F7F8FB` |
| `--muted-foreground` | `232 14% 42%` | `#5C607B` |
| `--accent` | `221 100% 97%` | `#EFF4FF` (pale blue — shadcn uses accent for hover fills) |
| `--accent-foreground` | `242 87% 17%` | `#080653` |
| `--destructive` | `4 76% 40%` | `#B42318` |
| `--border` | `225 23% 90%` | `#DFE2EB` |
| `--input` | `231 13% 58%` | `#8589A1` |
| `--ring` | `242 87% 17%` | `#080653` |
| `--chart-1…5` | — | values from §2.1 |

Mint is a brand accent, not shadcn `--accent`; apply it through explicit `bg-mint` on selected states and mint CTAs.

### 3.4 Default Tailwind class → token mapping

Map by **role**, checking each usage. Typical mapping:

| Existing class (any shade in range) | Role | Replace with |
|---|---|---|
| `bg-white` | page / card | `bg-surface` (or keep `bg-white`) |
| `bg-gray-50`, `bg-slate-50`, `bg-zinc-50` | alt section | `bg-surface-soft` |
| `bg-gray-100/200` hover fills | hover | `bg-surface-blue` |
| `text-gray-900/800`, `text-black`, `text-slate-900` | headings/body | `text-fg` |
| `text-gray-500/600/700` | secondary text | `text-fg-muted` |
| `text-gray-300/400` used as **text** | low-contrast text | `text-fg-muted` (fixes contrast) |
| `placeholder-gray-*`, `placeholder:text-gray-*` | placeholder | `placeholder:text-fg-placeholder` |
| `border-gray-100/200`, `divide-gray-*` | separators | `border-line` / `divide-line` |
| `border-gray-300/400` on inputs/chips | control edge | `border-control` |
| `bg-blue-600`, `bg-indigo-600`, `bg-primary-*` (primary btn) | primary action | `bg-navy hover:bg-navy-hover active:bg-navy-pressed` |
| `text-blue-600` links | link | `text-navy hover:text-navy-hover` |
| `bg-blue-50`, `bg-indigo-50` | tinted surface | `bg-surface-blue` |
| `bg-emerald/teal/green-500` (brand, not status) | accent | `bg-mint text-navy` |
| `bg-emerald/teal-50` | tinted surface | `bg-surface-mint` |
| `bg-purple/violet-*` (brand) | accent | `bg-violet text-navy` / `bg-surface-violet` |
| `ring-blue-*`, `focus:ring-*`, `outline-blue-*` | focus | `ring-navy` (light) / `ring-white` (dark) |
| `ring-offset-*` colour | focus gap | `ring-offset-white` (light) / `ring-offset-navy` (dark) |
| `bg-gray-900`, `bg-slate-900`, `bg-black` sections | inverse | `bg-navy` |
| `red-*` / `green-*` / `amber-*` used for **status** | status | `error` / `success` / `warning` tokens |
| `from-* via-* to-*` brand gradients | gradient stops | navy / mint / sky / violet or pale surfaces — keep direction & stops |
| `shadow-*` with colour | shadow | `shadow-navy/8` (v4) or arbitrary `shadow-[…_rgb(8_6_83/8%)]` with **same geometry** |
| `bg-black/50` overlays | overlay | `bg-navy/50` (keep alpha) |

### 3.5 Next.js-specific locations

- `app/globals.css` / `styles/globals.css`: tokens, base styles, `::selection`, scrollbar.
- `app/layout.tsx` → `export const viewport = { themeColor: '#FFFFFF' }` (or `#080653` if the header is navy). Only change the colour value.
- Inline `style={{ color: … }}` and constants files (`theme.ts`, `colors.ts`, `config/*.ts`).
- SVG React components and `.svg` in `public/`: UI icons → `currentColor` or navy; leave logos/illustrations owned by third parties.
- CSS Modules (`*.module.css/scss`) and styled-jsx.
- `next/og` / `opengraph-image.tsx`: recolour only if it uses brand colours; flag rather than redesign.
- `manifest.ts` / `manifest.json` `theme_color`, `background_color`.
- Third-party UI themes (Swiper, Leaflet/Mapbox controls, react-select, date pickers, toasts): override their colour variables only.

### 3.6 Tailwind content-scanning pitfalls

- Class names built dynamically (`` `bg-${c}-500` ``) are not generated. Write full class names via a lookup object, or add to safelist (v3 `safelist`, v4 `@source inline(...)`).
- Variant maps (`cva`, `tailwind-variants`, `clsx` objects) are the main place to edit button/badge colours — update the variant definitions, not every call site.
- If using `tailwind-merge`, custom colour names (`navy`, `mint`, `fg`, `line`, `control`) are recognised automatically in recent versions; if conflicts don't resolve, extend its config with the new colour keys.

---

## 4. Button colour states

Each cell: background / foreground (text and UI icon). Keep shape, size, border geometry and motion. Transparent means transparent, not white.

| Variant | Default | Hover | Active / pressed | Selected / on |
|---|---|---|---|---|
| Primary | #080653 / #FFFFFF | #232068 / #FFFFFF | #05043D / #FFFFFF | — |
| Mint CTA | #41C9AE / #080653 | #32B99E / #080653 | #28A68E / #080653 | — |
| Outline | #FFFFFF / #080653 | #080653 / #FFFFFF | #05043D / #FFFFFF | — |
| Ghost | transparent / #080653 | #EFF4FF / #080653 | #DFE2EB / #080653 | #EAF8F4 / #080653 + navy indicator* |
| Icon / favourite | #FFFFFF / #080653 | #EAF8F4 / #080653 | #EAF8F4 / #080653 | #41C9AE / #080653 + navy filled icon* |
| Text link | transparent / #080653 | transparent / #232068 | transparent / #05043D | — |
| Inverse on navy | #FFFFFF / #080653 | #EAF8F4 / #080653 | #41C9AE / #080653 | — |
| Disabled (all) | #F7F8FB / #8589A1 | unchanged | unchanged | unchanged |

\* A selected state must not rely on a pale or mint fill alone (mint vs white = 2.06:1, #DFE2EB vs white = 1.30:1). Use whatever indicator already exists (filled icon, border, underline, check) and colour it navy. If no non-colour indicator exists, **report it** — do not add geometry.

Rules:
- Outline border: navy (default, hover), pressed navy (active). Disabled border: #DFE2EB.
- Focus rings: navy on light surfaces, white on dark surfaces. Ring-offset colour = the surface colour behind the button (white on light, navy on dark), so a navy ring around a navy button stays visible. If the existing focus style has **no offset** on primary buttons, report it; do not add one without approval.
- Transparent controls on navy: white text/icons, pale mint (#EAF8F4) hover text.
- Mint CTA: use for at most one or two high-emphasis actions per view; navy remains the primary action colour.
- Never put white text on mint (2.06:1) or blue (2.82:1).
- Hover must never override disabled; selected/pressed persists independently of hover.

### 4.1 Tailwind example (colour classes only — keep all existing non-colour classes)

```tsx
// cva variants — edit colour classes only
primary:  'bg-navy text-white enabled:hover:bg-navy-hover enabled:active:bg-navy-pressed focus-visible:ring-navy focus-visible:ring-offset-white',
mint:     'bg-mint text-navy enabled:hover:bg-mint-hover enabled:active:bg-mint-pressed focus-visible:ring-navy',
outline:  'bg-white text-navy border-navy enabled:hover:bg-navy enabled:hover:text-white enabled:active:bg-navy-pressed enabled:active:border-navy-pressed',
ghost:    'bg-transparent text-navy enabled:hover:bg-surface-blue enabled:active:bg-line aria-pressed:bg-surface-mint',
link:     'text-navy hover:text-navy-hover active:text-navy-pressed',
disabled: 'disabled:bg-surface-soft disabled:text-control disabled:border-line aria-disabled:bg-surface-soft aria-disabled:text-control',
```
For `<a>`/`<div role="button">` (no `:enabled`), guard hover with `aria-[disabled=true]:` overrides or `not-aria-disabled:hover:` (v4). Preserve existing `@media (hover:hover)` guards.

### 4.2 Plain CSS example

```css
.btn-primary { background-color: var(--brand-navy); color: var(--text-on-dark); }
.btn-primary:not(:disabled):not([aria-disabled="true"]):hover { background-color: var(--brand-navy-hover); }
.btn-primary:not(:disabled):not([aria-disabled="true"]):active { background-color: var(--brand-navy-pressed); }
.btn:focus-visible { outline-color: var(--focus-light); }
.on-dark .btn:focus-visible { outline-color: var(--focus-dark); }
.btn:disabled, .btn[aria-disabled="true"] { background-color: var(--disabled-bg); color: var(--disabled-text); border-color: var(--disabled-border); }
```
Retain existing specificity, hover media queries, gradient layers and state precedence. For gradient buttons, replace colour stops only.

---

## 5. Component colour mapping

| Existing component | Default colours | Interaction colours |
|---|---|---|
| Page / hero | White bg; navy headings; #5C607B body | Keep overlays/effects; recolour only. Text over images: verify contrast with overlay |
| Alternate section | #F7F8FB or #EAF8F4 (pale violet/blue sparingly) | Existing states only |
| Inverse / navy section | #080653 bg; white headings; #DFE2EB body | Mint/pale-mint links & hovers; white focus ring |
| Navbar | White; navy links; #DFE2EB separator | Pale blue hover fill or #232068 text; navy active indicator |
| Dropdown / mega menu | White; navy text; #DFE2EB border | Pale blue hover; pale mint selected + navy indicator |
| Property / service cards | White; navy title; #5C607B metadata; #DFE2EB border | Navy border or pale blue fill on hover where existing; navy-tinted shadow |
| Price / key figure | Navy | — |
| Forms / search fields | White; navy text; #8589A1 border; #5C607B placeholder | Navy hover/focus border; error #B42318 border + text; disabled tokens |
| Labels / helper text | Navy label; #5C607B helper | Error helper #B42318 |
| Checkbox / radio / switch | White; #8589A1 border; `accent-color: #080653` | Checked: navy fill + white mark (preferred), or mint fill + navy mark with navy border |
| Filter chips / tabs | White; navy text; #8589A1 border | Hover pale blue; selected pale mint + navy border/text (or existing navy underline) |
| Pagination / carousel controls | White; navy text/icon; #8589A1 border | Pale blue hover; active navy fill + white text |
| Modal / drawer | White; navy text | Backdrop `rgb(8 6 83 / existing alpha)` |
| Tooltip | Navy bg; white text | — |
| Toast / alert | Status bg + status text (§2) | Close icon navy |
| Accordion / FAQ | White; navy heading/icon; #DFE2EB divider | Pale blue hover; pale mint expanded where a fill exists |
| Footer | White or navy per existing role | Navy links on white; white links on navy; pale mint hover on navy |
| Badges / tags | Pale blue, pale mint or pale violet bg; navy text | Hover → corresponding mid accent with navy text |
| Skeleton / loading | #F7F8FB base, #DFE2EB shimmer | Keep timing |
| Spinner / progress | Navy track-on #DFE2EB, or mint on navy | — |
| Scrollbar (if styled) | #F7F8FB track; #8589A1 thumb | Navy thumb on hover |
| Selection | `::selection` #41C9AE bg / #080653 text | — |
| Caret | `caret-color: #080653` | — |
| Map pins (UI overlay, not tiles) | Navy pin, white icon | Mint selected pin with navy outline |

SVG UI icons: navy or `currentColor`; keep fill vs stroke semantics and intentional `none`/transparency. Status indicators keep semantic colours.

---

## 6. Gradients, shadows and overlays

Only recolour effects already present.
- Brand gradient stops → navy, mint, blue or violet by role. Pale gradients → #EAF8F4, #EFF4FF, #F7EEFA, white.
- Keep gradient type, angle, stop positions, layer count and animation.
- Shadows: replace colour channel only with `rgb(8 6 83 / α)`; keep offsets, blur, spread, inset. Default α 8%, hover 12% unless the existing alpha differs — then keep existing alpha.
- Image overlays: navy channels, keep existing alpha unless contrast requires a change (report the change).
- Do not change global opacity, filters or photographs.

---

## 7. Accessibility

Verified ratios for this palette:

| Pair | Ratio | Use |
|---|---|---|
| Navy / white | 18.08 | ✅ all text |
| Navy / mint · mint-hover · mint-pressed | 8.78 · 7.38 · 5.97 | ✅ all text |
| Navy / violet · hover · pressed | 6.30 · 5.17 · 4.68 | ✅ all text |
| Navy / blue · hover · pressed | 6.41 · 5.15 · 4.70 | ✅ all text |
| Navy / any pale surface | ≥ 15.9 | ✅ |
| #5C607B / white · #F7F8FB · pale mint · pale blue | 6.15 · 5.79 · 5.63 · 5.58 | ✅ secondary text |
| #DFE2EB / navy | 13.96 | ✅ muted text on dark |
| Mint / navy | 8.78 | ✅ accent text on dark |
| Status text / status bg | 5.9 – 6.1 | ✅ |
| #8589A1 / white | 3.45 | ✅ control borders, ❌ body text |
| #8589A1 / #F7F8FB (disabled) | 3.25 | Disabled only (exempt) |
| #A4A8BB / white | 2.36 | ❌ decorative only |
| #DFE2EB / white | 1.30 | ❌ decorative separation only |
| White / mint | 2.06 | ❌ never |
| White / blue | 2.82 | ❌ never (large text included) |
| Mint fill / white page | 2.06 | ❌ cannot be the sole selected-state indicator |

Requirements: WCAG 2.2 AA — 4.5:1 normal text, 3:1 large text and essential non-text boundaries / focus indicators against adjacent colours. Verify actual rendered contrast including transparency, images and gradients. Preserve keyboard navigation and focus visibility. If a colour-only change cannot resolve an issue, report it.

---

## 8. Known issues to check and report (do not fix with geometry)

1. Focus ring with no offset on navy buttons → ring merges with button.
2. Selected states indicated by fill colour only (chips, icon toggles, tabs without underline).
3. Text over photos without an overlay.
4. Placeholder or helper text previously in `gray-300/400` (now upgraded to #5C607B — confirm intent).
5. Dark mode present → extrapolated values, unverified against Centris.
6. Third-party widgets whose colours cannot be themed.

---

## 9. Out of scope

Logos, favicons, photography, map tiles, third-party brand marks, email templates, PDFs, and any non-colour visual change.

---

## 10. Implementation and QA steps

1. **Detect setup:** Tailwind v3 vs v4, shadcn present, CSS Modules/SCSS, dark mode present, component-variant library (cva/tv).
2. **(Optional) Verify against Centris:** open centris.ca in a browser; inspect computed `color`, `background-color`, `background-image`, `border-color`, `outline-color`, `fill`, `stroke`, shadow colours on default/hover/active/focus-visible/selected/disabled, including pseudo-elements and mobile. Replace approximate tokens; list unverified states.
3. **Inventory colours:**
   ```bash
   grep -rnE "#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(|oklch\(" app components src styles lib --include=*.{tsx,ts,jsx,js,css,scss}
   grep -rnoE "\b(bg|text|border|ring|ring-offset|outline|fill|stroke|from|via|to|shadow|divide|placeholder|accent|caret|decoration)-(slate|gray|zinc|neutral|stone|blue|indigo|sky|cyan|emerald|teal|green|purple|violet|fuchsia|red|rose|amber|yellow|orange|black|white)(-[0-9]{2,3})?\b" app components src | sort | uniq -c | sort -rn
   ```
   Also check `tailwind.config.*`, `globals.css`, `components/ui/*`, `public/*.svg`, `layout.tsx` (themeColor), manifest, constants files. Mark third-party assets as excluded.
4. **Add tokens** (§2) to globals.css.
5. **Expose to Tailwind** (§3.1 or §3.2); map shadcn vars (§3.3) if present.
6. **Migrate by role** using §3.4: shared variants (cva/buttons/badges) first, then layout shell (nav, footer), then cards, forms, chips/tabs, modals, page-specific exceptions. Colour classes only.
7. **States:** apply §4 and §5 including hover, active, focus-visible, selected (`aria-selected`, `aria-pressed`, `data-[state=active|open|checked]`), disabled.
8. **Extras:** SVG icons, shadows, overlays, gradients, `::selection`, caret, placeholder, `accent-color`, scrollbar, `themeColor`, manifest, third-party widget variables.
9. **Build & test:** `next build`, lint, existing tests.
10. **Visual QA:** before/after screenshots at 375, 768, 1280/1440 px, same states. Keyboard-tab every page. Run axe/Lighthouse contrast. Check touch and hover. Check dark mode if present.
11. **Diff review:** every changed line must be a colour value or colour class. Flag the rest:
    ```bash
    git diff -U0 | grep -E "^\+[^+]" | grep -vE "(bg|text|border|ring|ring-offset|outline|fill|stroke|from|via|to|shadow|divide|placeholder|accent|caret|decoration|selection)-|#[0-9A-Fa-f]{3,8}|rgb\(|hsl\(|var\(--|color|themeColor"
    ```
    Revert unintended changes.
12. **Report:** changed files, colour mappings (old → new), verification results, §8 issues found, blockers. Do not claim successful testing or exact Centris matching unless verified.

---

## 11. Final instruction

Change colours only. Preserve the current website design, layout, typography, animations, content and functionality. If any requested change requires a non-colour modification, leave it unchanged and report the issue.

---

## 12. Changes from v1

- Added Tailwind v4 `@theme`, v3 config with RGB channels, shadcn/ui mapping, default-class mapping table, Next.js file locations and Tailwind scanning pitfalls (§3).
- Added tokens: `--brand-violet-pressed` (#B064C0), `--brand-blue-pressed` (#4680E3), `--text-placeholder`, `--text-on-accent`, `--surface-inverse`, focus-offset colours, `--disabled-border`, RGB channel tokens, chart palette, dark-mode rule.
- Pressed violet/blue chosen to keep navy text ≥ 4.5:1.
- Disabled text changed #5C607B → #8589A1 so disabled is distinguishable from secondary text.
- Icon/favourite pressed changed to pale mint; mint fill reserved for selected state, with a required non-colour indicator. Added "Selected" column.
- Focus ring-offset colour rule added.
- Placeholder defined (was ambiguous; #A4A8BB would fail at 2.36:1).
- Verified contrast table (§7) and known-issues checklist (§8).
- Naming aligned with PDF: `--brand-navy-hover` = PDF `--brand-navy-soft`.
- Mint CTA usage limited so navy stays the primary action colour.
