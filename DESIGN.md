---
version: alpha
name: Nhà 33 Winter Cabin Party
description: Cozy Christmas Eve pass-and-play party game design system derived directly from the Nhà 33 Game Vui cabin logo.
---

## Overview

Anchored in the illustrated `logo.jpeg` cabin badge — a snow-roofed wooden house with a glowing game controller window, Santa hat chimney, **NHÀ 33** honey-gold lettering, **GAME VUI** glacier-teal ribbon, and **CHRISTMAS** crimson banner outlined in deep pine-navy — this theme replaces generic neon arcade colors with a warm winter theater stage. Deep pine-navy (`{colors.ink}`) frames every screen like a quiet snowy night, warm snow-cream paper cards (`{colors.cream}`) lift off the stage with hard offset shadows (`{colors.inkShadow}`), and holiday crimson, glacier teal, honey gold, and evergreen pine drive interactive clarity and festive warmth.

## Colors

Every core color is sampled or contrast-tuned directly from `logo.jpeg`. Dark-stage text uses snow cream (`#F8F5EC`) or frost ice (`#C2D7DE`) for comfortable AAA readability, while interactive buttons pair fills with high-contrast text meeting WCAG AA (4.5:1+) or AAA (7:1+).

```yaml
colors:
  primary: "#C93834"
  ink: "#142938"
  inkSurface: "#1E3A4E"
  inkShadow: "#0A1620"
  cream: "#F8F5EC"
  creamDeck: "#EAE0CC"
  crimsonLight: "#F47670"
  crimsonShadow: "#751A19"
  teal: "#2C7689"
  tealBright: "#59AEC2"
  tealShadow: "#184754"
  gold: "#F5BD4B"
  goldShadow: "#8F560E"
  pine: "#2A7A4B"
  pineBright: "#4EB374"
  pineShadow: "#134227"
  foul: "#941E2A"
  foulShadow: "#4B0B13"
  frost: "#C2D7DE"
  terracotta: "#E2854E"
```

- **Stage & Surfaces**: Deep pine-navy (`ink`) forms the full-viewport night stage with a subtle frost dot grid (`frost` at low alpha). Elevated panels, unselected pills, and modal chrome sit on `inkSurface`, grounded by hard arcade offset shadows in `inkShadow`.
- **Paper & Cards**: Word cards, active tabs, and team rows sit on exact logo snow-cream (`cream`), backed by peeking deck cards in gingerbread parchment (`creamDeck`).
- **Semantic Actions**:
  - `primary` (`#C93834`) — Holiday crimson for Act & Guess primary CTAs, urgency vignettes, and live status dots (`crimsonLight` for high-contrast error and timer text on dark ink; `crimsonShadow` for hard keycap depth).
  - `teal` (`#2C7689`) — Glacier teal for Alphabet Dash CTAs and ambient glow (`tealBright` for accents and high-contrast labels on dark ink; `tealShadow` for hard keycap depth).
  - `gold` (`#F5BD4B`) — Festive honey gold for **Pass**, Mix All, Turn/Rank badges, focus rings, and podium highlights (`goldShadow` for depth).
  - `pine` (`#2A7A4B`) — Evergreen pine for **Got It!** confirmation and solved tiles (`pineBright` for positive stats and particles on dark ink; `pineShadow` for depth).
  - `foul` (`#941E2A`) — Deep holly berry red for **Foul** penalties in strict mode (`foulShadow` for depth).
  - `terracotta` (`#E2854E`) — Gingerbread roof accent for streak flames and 3rd-place podium bronze (dark-stage AA `5.48:1`).

## Typography

Display headings, cards, buttons, and timers use **Bricolage Grotesque** (700–800) with tight negative tracking (`-0.03em` to `-0.04em`) and `tabular-nums` for clocks and scores. Supporting labels, Vietnamese translations, and controls use **Outfit** (400–700).

```yaml
typography:
  display:
    fontFamily: "Bricolage Grotesque, Avenir Next, sans-serif"
    fontSize: 36px
    fontWeight: 800
    lineHeight: 1.08
    letterSpacing: -0.04em
  heading:
    fontFamily: "Bricolage Grotesque, Avenir Next, sans-serif"
    fontSize: 24px
    fontWeight: 800
    lineHeight: 1.15
    letterSpacing: -0.02em
  body:
    fontFamily: "Outfit, Avenir Next, sans-serif"
    fontSize: 16px
    fontWeight: 500
    lineHeight: 1.45
  button:
    fontFamily: "Bricolage Grotesque, Avenir Next, sans-serif"
    fontSize: 22px
    fontWeight: 800
    lineHeight: 1.1
    letterSpacing: -0.01em
```

## Spacing

Spacing stays compact and thumb-friendly for one-handed pass-and-play phone use, honoring safe-area insets (`pt-safe` / `pb-safe`).

```yaml
spacing:
  xs: 4px
  sm: 8px
  md: 12px
  lg: 16px
  xl: 20px
  2xl: 28px
```

## Rounded

Chunky, sticker-like corners reinforce the illustrated cabin badge aesthetic across cards, keycap buttons, and pill badges.

```yaml
rounded:
  card: 26px
  button: 16px
  panel: 20px
  pill: 9999px
```

## Components

Interactive surfaces combine crisp `2px–3px` `ink` or `frost` borders with solid offset shadows (no soft muddy drop shadows) and spring/tactile press displacement. Shadow pairings are applied via CSS custom properties (`--ink-shadow`, `--crimson-shadow`, `--teal-shadow`, `--amber-shadow`, `--emerald-shadow`, `--foul-shadow`).

```yaml
components:
  primaryCta:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.cream}"
    rounded: "{rounded.button}"
    typography: "{typography.button}"
    padding: "{spacing.lg}"
  alphabetCta:
    backgroundColor: "{colors.teal}"
    textColor: "{colors.cream}"
    rounded: "{rounded.button}"
    typography: "{typography.button}"
    padding: "{spacing.lg}"
  passAction:
    backgroundColor: "{colors.gold}"
    textColor: "{colors.ink}"
    rounded: "{rounded.button}"
    typography: "{typography.button}"
    padding: "{spacing.md}"
  gotItAction:
    backgroundColor: "{colors.pine}"
    textColor: "{colors.cream}"
    rounded: "{rounded.button}"
    typography: "{typography.button}"
    padding: "{spacing.md}"
  foulAction:
    backgroundColor: "{colors.foul}"
    textColor: "{colors.cream}"
    rounded: "{rounded.button}"
    typography: "{typography.button}"
    padding: "{spacing.md}"
  wordCard:
    backgroundColor: "{colors.cream}"
    textColor: "{colors.ink}"
    rounded: "{rounded.card}"
    typography: "{typography.display}"
    padding: "{spacing.xl}"
  deckBacking:
    backgroundColor: "{colors.creamDeck}"
    textColor: "{colors.ink}"
    rounded: "{rounded.card}"
    padding: "{spacing.sm}"
  stagePanel:
    backgroundColor: "{colors.inkSurface}"
    textColor: "{colors.frost}"
    rounded: "{rounded.panel}"
    typography: "{typography.body}"
    padding: "{spacing.lg}"
  darkHeading:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.cream}"
    typography: "{typography.heading}"
    padding: "{spacing.sm}"
  positiveStat:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.pineBright}"
    typography: "{typography.heading}"
    padding: "{spacing.xs}"
  streakBadge:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.terracotta}"
    rounded: "{rounded.pill}"
    padding: "{spacing.xs}"
  alertText:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.crimsonLight}"
    typography: "{typography.body}"
    padding: "{spacing.xs}"
  tealAccent:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.tealBright}"
    typography: "{typography.body}"
    padding: "{spacing.2xl}"
  shadowPalette:
    backgroundColor: "{colors.inkShadow}"
    textColor: "{colors.cream}"
  crimsonDepth:
    backgroundColor: "{colors.crimsonShadow}"
    textColor: "{colors.cream}"
  tealDepth:
    backgroundColor: "{colors.tealShadow}"
    textColor: "{colors.cream}"
  goldDepth:
    backgroundColor: "{colors.goldShadow}"
    textColor: "{colors.cream}"
  pineDepth:
    backgroundColor: "{colors.pineShadow}"
    textColor: "{colors.cream}"
  foulDepth:
    backgroundColor: "{colors.foulShadow}"
    textColor: "{colors.cream}"
```

## Do's and Don'ts

- **Do** keep dark-stage typography in Snow Cream (`#F8F5EC`) or Frost (`#C2D7DE`), and use `crimsonLight` (`#F47670`) rather than raw `primary` crimson for small alert/timer text on `#142938`.
- **Do** preserve solid offset shadows (`inkShadow`, `crimsonShadow`, `tealShadow`, `goldShadow`, `pineShadow`, `foulShadow`) so the app retains its tactile physical game-card feel.
- **Do** frame the `favicon.png` logo badge inside a rounded Snow Cream (`#F8F5EC`) sticker container with an `ink` border so its light background looks intentional on the pine-navy stage.
- **Don't** reintroduce off-brand neon colors (`#14141F`, `#00A8E8`, `#FF5E5B`, `#FFBE0B`, `#047857`, `#FFFBF5`) into app chrome, buttons, or FX palettes.
- **Don't** pass CSS `var(...)` strings into `motion/react` `useTransform` color interpolation arrays; keep 6-digit hex strings matching the canonical tokens.
- **Don't** rely on color alone for game state; keep icons, stamps, text labels, and `forced-colors: active` borders intact.
