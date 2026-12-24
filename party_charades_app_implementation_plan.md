# Implementation Plan: Act & Guess — Party Charades Web App

> **Instructions for AI Coding Agent:**  
> You are building a mobile-first, pass-and-play party charades web app designed for a group of friends taking turns on one shared phone or tablet. Prioritize **tactile UI, silky 60fps animations, zero-friction setup, and party-proof ergonomics** over complex rules. Follow every phase in order, starting with the Pre-Flight Skills Check below.

---

## 0. Agent Pre-Flight: Required Skills Check & Local Installation

Before writing any application code, you **must** verify that the following specialized AI agent skills are available. These skills dramatically improve visual taste, motion choreography, and mobile UI polish.

### Step 0.1 — Check Global Skills First
Inspect your global skills directory (e.g., `~/.claude/skills/`, `~/.agents/skills/`, `~/.cursor/skills/`, or run `npx skills list -g` if supported by your environment) to see which skills are already installed globally.

### Step 0.2 — Install Missing Skills Locally (Project-Scoped)
For **any** skill listed below that is **not** already present globally, install it **locally** into this project repository (do **not** use the `-g` flag) using the `skills` CLI:

| Skill | Install Command (Local) | Purpose & When to Use |
| :--- | :--- | :--- |
| **`frontend-design`** *(Anthropic)* | `npx skills add anthropics/skills --skill frontend-design` | **Phase 1 & 3:** Prevents generic "AI slop" styling. Establishes a bold, cohesive visual direction, custom typography, color tokens, and tactile party-game aesthetics before coding UI. |
| **`animate`** *(Emil Kowalski)* | `npx skills add emilkowalski/skills --skill animate` | **Phase 3:** Enforces production-grade web animation rules—purpose-first motion, spring physics for drag/swipe gestures, GPU-accelerated properties, and disciplined easing/duration tokens. |
| **`web-design-guidelines`** *(Vercel)* | `npx skills add vercel-labs/agent-skills --skill web-design-guidelines` | **Phase 4:** Audits the finished UI for touch-target sizing, contrast, spacing consistency, `prefers-reduced-motion` support, and mobile responsiveness. |
| **`vercel-composition-patterns`** *(Vercel)* | `npx skills add vercel-labs/agent-skills --skill vercel-composition-patterns` | **Phase 2 & 3:** Keeps React components modular, composable, and easy to maintain without prop-drilling. |

*Optional complementary skill (install locally only if Python 3 is available and you want a persisted design-token lookup):*
- `ui-ux-pro-max` (`nextlevelbuilder/ui-ux-pro-max-skill`) for generating and persisting a reusable design system reference.

> **Verification:** Confirm all 4 core skills are readable (either globally or in the project's local skills folder) before proceeding to Phase 1.

---

## 1. Product Vision & Core Gameplay Loop

A lightweight, joyful living-room party game where one player acts silently while their team shouts guesses against a ticking clock.

### The 4-Screen State Machine
Keep the entire app inside a strict, predictable 4-phase flow:

```text
SETUP  ──▶  CURTAIN  ──▶  PLAYING  ──▶  RECAP
  ▲                                       │
  └──────────── (New Game) ───────────────┘
                (Next Team ──▶ CURTAIN)
```

1. **`SETUP` (Quick Lobby):**
   - Add/edit 2–4 teams (pre-filled with 2 default teams with vibrant team colors so players can start in 1 tap).
   - Pick 1 or more **Word Packs** (or "Mix All").
   - Pick **Turn Timer**: `45s` | `60s` (default) | `90s`.
   - Optional toggle: **Strict Mode** (adds a red "Foul / Spoke" button that deducts 1 point; off by default).
   - Small utility button: **Reset Seen Words** (shows how many words remain unplayed).
   - Primary CTA: **Start Game**.
2. **`CURTAIN` (Pass-the-Phone Privacy Screen):**
   - Full-screen card tinted with the active team's accent color.
   - Displays: *"Team [Name] is up! Actor, grab the phone."* + current round/score summary.
   - Primary CTA: **I'm Ready** (or **Press & Hold** to prevent accidental peeks).
   - Tapping triggers a **3 – 2 – 1** spring countdown before revealing the first card.
3. **`PLAYING` (The Stage):**
   - Top bar: Team badge, live turn score + streak indicator (`3x 🔥`), circular/edge countdown timer, and a subtle **Undo** pill (reverts the last tap in case of an accident).
   - Center: **Swipeable 3-Card Stack** displaying the current word/phrase in huge, high-contrast typography readable from arm's length.
   - Bottom: Two oversized, thumb/knuckle-friendly action buttons occupying the lower third of the screen:
     - Left: **Pass** (Amber)
     - Right: **Got It!** (Emerald)
4. **`RECAP` (Turn Summary & Leaderboard):**
   - Celebratory burst of team-colored confetti.
   - Animated horizontal **Leaderboard Bars** showing updated team scores.
   - Scrollable, staggered **Word Recap List** showing every word acted during the turn (with a quick toggle on each item so the group can fix any mis-tapped word before moving on).
   - Primary CTA: **Next Team** (advances turn index and goes to `CURTAIN`) + secondary **End Game / Setup** button.

---

## 2. Recommended Tech Stack & Project Structure

### Stack
- **Framework:** Vite + React 19 + TypeScript
- **Styling:** Tailwind CSS v4 (with CSS custom properties for team themes & motion tokens)
- **Animations & Gestures:** `motion` (Framer Motion — `AnimatePresence`, `motion.div`, `drag="x"`, `useMotionValue`, `useTransform`)
- **Icons:** `lucide-react`
- **Celebration:** `canvas-confetti` (+ `@types/canvas-confetti`)
- **Audio:** Native **Web Audio API** (zero-dependency synthesized sound effects so audio works offline with 0ms latency)
- **Persistence:** `localStorage` for seen word IDs and saved team names

### Target Folder Structure
```text
src/
├── components/
│   ├── SetupScreen.tsx        # Lobby, team editor, pack selector, timer pills
│   ├── CurtainScreen.tsx      # Privacy handoff + 3-2-1 spring launch countdown
│   ├── PlayingScreen.tsx      # Timer bar, Undo pill, CardStack, oversized buttons
│   ├── CardStack.tsx          # 3-card depth stack with swipe-right/left spring physics
│   ├── RecapScreen.tsx        # Confetti, animated score bars, editable turn word list
│   └── SoundToggle.tsx        # Persistent mute/unmute button in header
├── data/
│   └── packs.ts               # 5 themed packs (100+ vivid, actable words/phrases)
├── hooks/
│   ├── useGameEngine.ts       # Pure reducer + state machine + localStorage sync
│   ├── useWakeLock.ts         # Screen Wake Lock API wrapper during PLAYING phase
│   └── useSoundEffects.ts     # Web Audio API synth (chimes, whoosh, tick, buzzer)
├── types/
│   └── game.ts                # Core TypeScript interfaces
├── App.tsx                    # Root AnimatePresence screen router
└── index.css                  # Design tokens, custom fonts, reduced-motion rules
```

---

## 3. Design System, UI/UX & Animation Specification

> **Invoke `frontend-design` and `animate` skills here.**

### Visual Direction
- **Aesthetic:** Tactile, playful modern party-card game (think physical glossy game cards on a warm, high-contrast tabletop). Avoid generic dark-mode SaaS dashboards or clichéd purple-blue gradients.
- **Typography:** Pair a bold, expressive display font (e.g., *Fredoka*, *Bricolage Grotesque*, or *Plus Jakarta Sans* ExtraBold) for the active word card and countdown numbers with a clean geometric sans for labels.
- **Color Palette:** Warm cream/off-white canvas (`#FFFBF5`) or deep playful ink (`#14141F`) with crisp white physical cards, distinct team colors (e.g., Coral `#FF5E5B`, Sky `#00A8E8`, Marigold `#FFBE0B`, Mint `#00C49A`), and unmistakable action colors (Emerald for *Got It*, Amber for *Pass*).
- **Mobile-First Layout:** Lock viewport height (`100dvh`) with `overflow: hidden` during `CURTAIN` and `PLAYING` so swiping cards never triggers rubber-band page scrolling.

### The 5 Signature Animation Moments
1. **3-2-1 Launch Sequence:** Chunky spring-scaled numbers (`scale: 0.5 -> 1.15 -> 1`, `opacity: 0 -> 1`) paired with subtle haptics (`navigator.vibrate?.(25)`) and a crisp synth pip, finishing with a 3D flip into the first word card.
2. **Tactile 3-Card Stack (`CardStack.tsx`):**
   - Render the top 3 cards with subtle scale/Y-offset depth (`scale: 1, 0.95, 0.90`).
   - Support both **drag/swipe** (`drag="x"`) and **button tap** triggers.
   - As the card drags right (`x > 0`), rotate clockwise and blend in an emerald *"GOT IT!"* stamp/border. As it drags left (`x < 0`), rotate counter-clockwise and blend in an amber *"PASS"* stamp/border.
   - Release beyond threshold (`±100px` or high velocity) flings the card off-screen with snappy spring physics (`stiffness: 350, damping: 26`) while the card underneath springs smoothly to the front.
3. **Ascending Streak Juice:** Consecutive *Got It* answers increment a streak counter, pop a spring-animated badge (`3x 🔥`), and play an ascending pentatonic chime (`C5 → D5 → E5 → G5 → A5 → C6`).
4. **Last-10-Seconds Escalation:** When `timeLeft <= 10`, smoothly transition the timer bar to coral-red, pulse the timer digits on each second, add a subtle breathing red vignette around the screen edges, and trigger a soft tick sound.
5. **Recap Celebration:** On time-up, fire a short burst of `canvas-confetti` in the active team's color, animate leaderboard score bars gliding to their new widths, and stagger-fade the word recap list (`+45ms` per item).

### Party-Proof UX Guardrails
- **250ms Tap Debounce:** Ignore rapid double-taps on *Got It* / *Pass* during card exit transitions so players never accidentally skip two words.
- **Instant Undo:** Top-corner *Undo* pill restores the immediately preceding card to the top of the stack and reverts its score/streak impact.
- **Screen Wake Lock:** Request `navigator.wakeLock.request('screen')` while in `PLAYING` so the phone never dims or locks mid-turn.
- **No-Repeat Deck:** Persist seen word IDs in `localStorage`. Automatically reshuffle only when all words in the selected packs have been played.

---

## 4. Data Model & Word Packs

### Core Types (`src/types/game.ts`)
```ts
export type GamePhase = 'SETUP' | 'CURTAIN' | 'PLAYING' | 'RECAP';

export interface Team {
  id: string;
  name: string;
  color: string; // Hex color for badges, curtain, and confetti
  score: number;
}

export interface WordCard {
  id: string;
  text: string;
  packId: string;
  difficulty: 'easy' | 'medium' | 'hard';
}

export interface WordPack {
  id: string;
  name: string;
  emoji: string;
  description: string;
  words: WordCard[];
}

export interface TurnResultItem {
  card: WordCard;
  outcome: 'got-it' | 'passed' | 'foul';
}
```

### Bundled Word Packs (`src/data/packs.ts`)
Author **5 distinct packs** with at least **20 vivid, physically actable words/phrases each** (100+ total). Avoid abstract nouns—focus on physical actions, recognizable characters, and funny scenarios:
1. **Everyday Actions** (`🏃`) — e.g., *Brushing teeth, Parallel parking, Stepping on a Lego, Walking a stubborn dog, Threading a needle...*
2. **Animals & Nature** (`🦩`) — e.g., *Flamingo, T-Rex, Penguin sliding, Venus flytrap, Chameleon catching a fly...*
3. **Movies & Pop Culture** (`🎬`) — e.g., *Spider-Man, Titanic, Darth Vader, Moonwalk, Harry Potter...*
4. **Objects & Gadgets** (`🔌`) — e.g., *Vacuum cleaner, Toaster, Selfie stick, Vending machine, Lawn mower...*
5. **Party Chaos (Hard)** (`🔥`) — e.g., *Assembling IKEA furniture, Wi-Fi disconnecting, Brain freeze, Carrying all groceries in one trip...*

---

## 5. Step-by-Step Implementation Phases

### Phase 1 — Project Scaffold & Design System
1. Initialize Vite + React + TypeScript + Tailwind CSS + `motion` + `lucide-react` + `canvas-confetti`.
2. Activate the **`frontend-design`** skill to define the color palette, typography, card elevation, and CSS tokens in `src/index.css`.
3. Create `src/types/game.ts` and populate `src/data/packs.ts` with 100+ curated, actable words across the 5 packs.

### Phase 2 — Game Engine, Audio Synth & Utilities
1. Build `src/hooks/useGameEngine.ts` using `useReducer` to manage `SETUP`, `CURTAIN`, `PLAYING`, and `RECAP`, including deck shuffling, `localStorage` seen-word tracking, streak counting, 250ms action lock, and Undo support.
2. Build `src/hooks/useSoundEffects.ts` using the Web Audio API (ascending chime for *Got It*, soft descending whoosh for *Pass*, crisp pip for 3-2-1, tick for last 10s, and classic game-show buzzer for time-up), with a global mute toggle.
3. Build `src/hooks/useWakeLock.ts` to keep the screen awake during active turns.

### Phase 3 — UI Screens & Motion Choreography
1. Activate **`animate`** and **`vercel-composition-patterns`** skills.
2. Build `SetupScreen.tsx`, `CurtainScreen.tsx` (with 3-2-1 launch), `CardStack.tsx` (swipe + tap physics), `PlayingScreen.tsx` (oversized buttons, timer bar, 10s escalation, Undo), and `RecapScreen.tsx` (confetti, animated leaderboard, toggleable word results).
3. Wire all 4 screens in `App.tsx` with smooth `AnimatePresence` transitions.

### Phase 4 — Audit, Polish & Verification
1. Activate the **`web-design-guidelines`** skill to audit touch targets (minimum `48px`, oversized play buttons), color contrast, mobile viewport fit (`100dvh`), and `prefers-reduced-motion` fallbacks.
2. Run `npm run build` and `npm run lint` (or TypeScript `tsc --noEmit`) to verify zero errors.
3. Test a complete 2-team game loop in a mobile-sized viewport (`390×844`):
   - Verify 1-tap start from Setup.
   - Verify 3-2-1 countdown, swipe right/left, button tap, Undo, and 10-second warning.
   - Verify Recap confetti, score bar animation, word outcome toggle, and clean handoff to Team 2.