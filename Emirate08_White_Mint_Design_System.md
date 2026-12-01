# Emirate08 — White & Pale Mint Design System V2

## Design direction

Use a premium, white-first aesthetic for the property platform. Keep real estate photography prominent, layouts spacious, and pale mint accents restrained. Do not redesign existing functionality merely to apply this colour system.

## Colour palette

| Token | Hex | Usage |
|---|---|---|
| Pine | `#051F20` | Headings and primary text |
| Deep | `#0B2B26` | Optional dark surfaces only |
| Forest | `#163832` | Primary button hover |
| Green | `#235347` | Primary actions, links and icons |
| Sage | `#8EB69B` | Restrained decorative accents |
| Mint | `#DAF1DE` | Selected filters, highlights and soft panels |
| White | `#FFFFFF` | Main canvas, navigation and cards |
| Off-white | `#F5FAF6` | Alternate sections and footer |
| Light border | `#CFDFD4` | Subtle card borders and dividers |
| Control border | `#577267` | Input boundaries |

## Visual distribution

- 65% pure white
- 15% almost-white mint
- 10% pale mint
- 5% soft sage
- 3% forest green (`#235347`)
- 2% deep green (`#051F20`)

These are approximate visual targets, not strict pixel quotas. Dark text remains necessary for readability. The other original dark shades are reserved for interaction states or exceptional uses.

## Component application

| Component | Direction |
|---|---|
| Navigation | White background, dark text |
| Hero | White to off-white mint gradient |
| Search and filters | White inputs; pale mint selected chips |
| Property and broker cards | White surfaces, light borders, subtle shadows |
| Primary CTA | Green background, white text; forest hover |
| Secondary CTA | Transparent with dark outline; mint hover, as in supplied CSS |
| Community sections | Off-white backgrounds |
| Footer | Off-white with dark text |

Avoid full-width dark sections, dark navigation, dark cards, dark footers and heavy green gradients. The optional dark theme in the CSS is retained for compatibility, but must not be enabled by default or used merely for decoration.

## Developer implementation

Use the semantic CSS variables below globally. Reuse the existing font-loading pipeline for Inter. Preserve keyboard focus indicators, readable contrast, responsive layouts and reduced-motion support. Verify all interactive states on mobile and desktop. The CSS below is the complete original V2 stylesheet, reproduced without changes; the guidance above explains how to apply it.

## Complete CSS source

```css
/* Emirate08 - proposed colour system | 2026-12-01
   Source palette: supplied image, six exact hexes.
   Supplementary neutrals: white, off-white and soft borders.
   Usage: import this file globally, set data-theme="dark" where required.
*/
:root {
  color-scheme: light;
  --e08-pine: #051F20;
  --e08-deep: #0B2B26;
  --e08-forest: #163832;
  --e08-green: #235347;
  --e08-sage: #8EB69B;
  --e08-mint: #DAF1DE;
  --e08-white: #FFFFFF;
  --e08-off-white: #F5FAF6;
  --e08-border-light: #CFDFD4;

  --ui-bg: var(--e08-white);
  --ui-surface: var(--e08-white);
  --ui-surface-alt: var(--e08-mint);
  --ui-text: var(--e08-pine);
  --ui-text-muted: var(--e08-green);
  --ui-primary: var(--e08-green);
  --ui-primary-hover: var(--e08-forest);
  --ui-on-primary: var(--e08-white);
  --ui-accent: var(--e08-sage);
  --ui-on-accent: var(--e08-pine);
  --ui-border: var(--e08-border-light);
  --ui-focus: var(--e08-green);
  --ui-input-bg: var(--e08-white);
  --ui-control-border: #577267;

  --radius-sm: 10px;
  --radius-input: 14px;
  --radius-card: 18px;
  --radius-pill: 999px;
  --space-1: 4px;
  --space-2: 8px;
  --space-3: 12px;
  --space-4: 16px;
  --space-6: 24px;
  --space-8: 32px;
  --space-12: 48px;
  --space-16: 64px;
  --duration-fast: 160ms;
  --duration-medium: 220ms;
  --shadow-card: 0 10px 26px rgb(5 31 32 / 7%);
  --gradient-hero: linear-gradient(135deg,#FFFFFF 0%,#F5FAF6 100%);
  --gradient-mint: linear-gradient(135deg,#DAF1DE 0%,#FFFFFF 100%);
  --gradient-panel: linear-gradient(135deg,#F5FAF6 0%,#DAF1DE 100%);
}
[data-theme="dark"] {
  color-scheme: dark;
  --ui-bg: var(--e08-pine);
  --ui-surface: var(--e08-deep);
  --ui-surface-alt: var(--e08-forest);
  --ui-text: var(--e08-mint);
  --ui-text-muted: var(--e08-sage);
  --ui-primary: var(--e08-mint);
  --ui-primary-hover: var(--e08-sage);
  --ui-on-primary: var(--e08-pine);
  --ui-accent: var(--e08-sage);
  --ui-on-accent: var(--e08-pine);
  --ui-border: var(--e08-green);
  --ui-focus: var(--e08-sage);
  --ui-input-bg: var(--e08-forest);
  --shadow-card: 0 14px 32px rgb(0 0 0 / 15%);
}
/* Inter is a recommended web font. Load through your existing font pipeline. */
.e08-app {font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; background: var(--ui-bg); color:var(--ui-text);}
.e08-app *, .e08-app *::before, .e08-app *::after {box-sizing:border-box;}
.e08-button {display:inline-flex;align-items:center;justify-content:center;gap:10px;min-height:44px;padding:11px 20px;border:1px solid transparent;border-radius:var(--radius-pill);font-family:inherit;font-size:14px;font-weight:600;line-height:1.2;cursor:pointer;text-decoration:none;transition:transform var(--duration-fast) ease, background-color var(--duration-fast) ease, border-color var(--duration-fast) ease;}
.e08-button--primary {background:var(--ui-primary);color:var(--ui-on-primary);}
.e08-button--primary:hover {background:var(--ui-primary-hover);transform:translateY(-2px);}
.e08-button--secondary {background:transparent;border-color:var(--ui-text);color:var(--ui-text);}
.e08-button--secondary:hover {background:var(--ui-surface-alt);}
.e08-button:disabled {cursor:not-allowed;opacity:.46;transform:none;}
.e08-button:focus-visible,.e08-input:focus-visible,.e08-chip:focus-visible {outline:3px solid var(--ui-focus);outline-offset:3px;}
.e08-input {width:100%;min-height:48px;padding:11px 15px;border:1px solid var(--ui-control-border);border-radius:var(--radius-input);background:var(--ui-input-bg);color:var(--ui-text);font:400 16px/1.5 Inter,system-ui,sans-serif;}
.e08-input::placeholder {color:var(--ui-text-muted);opacity:1;}
.e08-card {background:var(--ui-surface);border:1px solid var(--ui-border);border-radius:var(--radius-card);box-shadow:var(--shadow-card);overflow:hidden;}
.e08-chip {display:inline-flex;align-items:center;justify-content:center;min-height:40px;padding:9px 16px;background:transparent;color:var(--ui-text);border:1px solid var(--ui-border);border-radius:var(--radius-pill);font:600 13px/1.1 Inter,system-ui,sans-serif;cursor:pointer;}
.e08-chip[aria-pressed="true"],.e08-chip[aria-selected="true"] {background:var(--e08-mint);color:var(--e08-pine);border-color:var(--e08-green);}
.e08-muted {color:var(--ui-text-muted);}
.e08-hero {background:var(--gradient-hero);color:var(--e08-pine);}
.e08-hero .e08-button--primary {background:var(--e08-green);color:var(--e08-white);}
.e08-hero .e08-button--primary:hover {background:var(--e08-forest);}
@media (max-width:767px) {
  .e08-container {padding-inline:16px;}
  .e08-property-grid {display:grid;grid-template-columns:1fr;gap:16px;}
  .e08-hero__title {font-size:clamp(32px,9vw,40px);line-height:1.1;}
}
@media (min-width:768px) {
  .e08-container {width:min(100% - 48px,1240px);margin-inline:auto;}
  .e08-property-grid {display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:24px;}
}
@media (min-width:1200px) {
  .e08-property-grid {grid-template-columns:repeat(3,minmax(0,1fr));}
}
@media (prefers-reduced-motion:reduce) {
  .e08-button,.e08-chip {transition:none;transform:none!important;}
}

```
