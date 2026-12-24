# Implementation Plan: Multi-Game Tabs & "Alphabet Dash" (Game 2)

> **Instructions for AI Coding Agent:**
>
> The app already has **Game 1: Act & Guess** (Party Charades) implemented. Your task is to:
> 1. Introduce a clean, tactile **Tab Switcher** so players can switch between **Act & Guess** and **Alphabet Dash** effortlessly.
> 2. Build **Game 2: Alphabet Dash**—a fast-paced, alphabetical word-guessing party game inspired by *Password Plus / Super Password*'s **Alphabetics** round, adapted for living-room play where the Clue-Giver can **act/gesture freely** while speaking **only 1 word at a time**.
>
> Reuse the existing design system (`src/index.css`), Web Audio synth (`useSoundEffects`), Screen Wake Lock (`useWakeLock`), `motion` spring physics, and `canvas-confetti` celebrations so both games feel like one cohesive party-game suite.
>
> **Pre-Flight Check:** Ensure the 4 project skills (`frontend-design`, `animate`, `web-design-guidelines`, `vercel-composition-patterns`) are active before modifying UI or motion code.

---

## 1. Game Research & Party Rules ("Alphabet Dash")

### Classic TV Inspiration: *Alphabetics* (*Password Plus* / *Super Password*)
In the classic television bonus round **Alphabetics**, a pair races a **60-second clock** to guess **10 words in consecutive alphabetical order** (e.g., `A → J`, or a random 10-letter streak like `M → V`, skipping rare letters like `X`/`Q`/`Z` when appropriate). On TV, the clue-giver could only speak **one-word clues**—no phrases, no hyphenated words, no saying part of the answer.

### Our Party-Friendly Twist: **1 Word at a Time + Actions Allowed**
For a loud, hilarious living-room game, we combine *Alphabetics* with physical comedy:
* **Alphabetical Progression:** Each turn gives the team a **10-letter alphabetical ladder** (default: 10 consecutive letters, e.g. `A–J`, `E–N`, or `M–V`, with a setting for **Full A–Z Marathon** if they want a longer round).
* **The Golden Rule (1 Word + Action):**
  * The Clue-Giver **can use body language, gestures, and acting** freely.
  * The Clue-Giver may speak **only 1 single word at a time** (e.g., *"Yellow!"* while miming peeling a banana).
  * After saying 1 word, they must pause for their team to shout a guess (or tap **Next Clue**) before saying another single word.
  * **Forbidden:** Multi-word phrases, saying any part/root of the target word, or spelling it out.
* **Pass & Loop Back:** If a team gets stuck on a letter (e.g., `G`), they can tap **Pass** to jump to `H`. Any passed letters **stay highlighted in amber** on the alphabetical ribbon and automatically loop back once the team reaches the end of the 10-letter ladder (if time remains).
* **Scoring & Bonus:**
  * **+1 point** per word guessed.
  * **All-10 Sweep Bonus (+3 pts):** Clearing all 10 letters before the buzzer triggers a special celebration!
  * **Optional Foul Button (Strict Mode):** If the Clue-Giver accidentally says 2 words or says the target word, tapping **Foul** marks that letter as burned (`✕`, 0 pts) and advances to the next letter.

---

## 2. Multi-Game Tab Navigation Architecture

### UX Rules for the Tab Switcher
* **Where it lives:** A sleek, pill-style **Segmented Tab Bar** pinned at the top of the `SETUP` screen (and accessible from `RECAP` if players want to switch games between rounds).
* **Hidden during active play:** Automatically hide the tab bar during `CURTAIN` and `PLAYING` so the Actor never accidentally switches games mid-turn and the screen stays distraction-free (`100dvh`).
* **Shared Teams, Independent Game State:**
  * Keep the **Teams list** (names + colors) shared across both tabs so friends don't have to re-type team names when switching from *Act & Guess* to *Alphabet Dash*.
  * Keep each game's phase, deck, and score state cleanly isolated (or offer a quick "Keep Scores / Reset Scores" toggle if desired, defaulting to independent per-game scores).
* **Motion Polish:** Use Framer Motion's `layoutId="activeGameTab"` on the active tab pill so switching between **🎭 Act & Guess** and **🔤 Alphabet Dash** glides with spring physics (`stiffness: 400, damping: 30`).

### Proposed Root Layout (`src/App.tsx`)
```
┌─────────────────────────────────────────┐
│  [ 🎭 Act & Guess ]  [ 🔤 Alphabet Dash ] │  ◀─ Shown on SETUP / RECAP only
├─────────────────────────────────────────┤
│                                         │
│         Active Game Router              │
│   (AnimatePresence mode="wait")         │
│                                         │
└─────────────────────────────────────────┘
```

---

## 3. "Alphabet Dash" 4-Screen Flow

Mirror the exact 4-phase rhythm of Game 1 so players already know how it works:

`SETUP` ──▶ `CURTAIN` ──▶ `PLAYING` ──▶ `RECAP`

### Screen 1: Alphabet Setup (`AlphabetSetupScreen.tsx`)
* **Shared Team Manager:** Reuses the existing team badges/editor.
* **Ladder Mode Selector:**
  * **Classic 10** *(Default — 10 consecutive letters, e.g., A–J or random starting letter, 60s)*
  * **Quick 7** *(7 letters, 45s — great for fast rounds)*
  * **A–Z Marathon** *(All 26 letters, 120s — high-energy endurance mode)*
* **Starting Letter Option:** **Random Streak** *(default)* vs. **Start at A**.
* **Timer Pills:** `45s` | `60s` (default) | `90s` | `120s`.
* **Strict Mode Toggle:** Shows/hides the red **Foul** button during play.
* **Primary CTA:** **Start Alphabet Dash**.

### Screen 2: Privacy Curtain (`AlphabetCurtainScreen.tsx`)
* Team-colored handoff card: *"Team [Name] is up! Clue-Giver, grab the phone."*
* Displays the **Letter Range Preview** (e.g., **"Your Ladder: C → L"**) and a crisp 1-line reminder: *"Act freely, but speak ONLY 1 WORD at a time!"*
* Tapping **I'm Ready** triggers the **3 – 2 – 1** spring countdown.

### Screen 3: The Alphabet Stage (`AlphabetPlayingScreen.tsx`)
* **Top Bar:** Team badge, live score (`4 / 10`), countdown timer with last-10-seconds red escalation, and **Undo** pill.
* **Alphabetical Progress Ribbon (Signature UI Element):**
  * A horizontal strip of letter tiles (e.g., `C` `D` `E` `F` `G` `H` `I` `J` `K` `L`) sitting right above the word card.
  * **Visual States per Letter Tile:**
    * **Current:** Scaled up (`scale: 1.15`), bold team-color ring, subtle bounce.
    * **Solved (`got-it`):** Flips/morphs into an emerald checkmark tile (`✓`).
    * **Passed (`passed`):** Amber dot/outline indicating it will loop back if time remains.
    * **Burned (`foul`):** Muted dark/red `✕` tile (cannot be retried).
    * **Upcoming:** Clean neutral tile.
* **Center Word Card (`AlphabetCard.tsx`):**
  * Oversized **Starting Letter Badge** in the top-left corner (e.g., giant `C`) so the Clue-Giver immediately anchors on the letter.
  * Huge, high-contrast target word (e.g., **CACTUS**) with a subtle category tag (e.g., *Nature*).
  * Supports both **Swipe Right / Left** and **Oversized Bottom Buttons** (**Pass** Amber | **Got It!** Emerald, plus optional compact **Foul** button if Strict Mode is on).

### Screen 4: Turn Recap (`AlphabetRecapScreen.tsx`)
* Fires `canvas-confetti` (extra big burst if they achieved an **All-10 Sweep!**).
* Displays the completed **Alphabetical Ribbon** as a visual trophy strip.
* Animated **Leaderboard Bars** + scrollable list of the turn's letters/words with quick outcome toggles to fix accidental taps.
* Primary CTA: **Next Team**.

---

## 4. Animation & Audio Polish Specific to Alphabet Dash

1. **Letter Tile Flip:** When a word is guessed, its letter tile in the top ribbon performs a crisp 3D flip (`rotateY: 0 -> 180`) into an emerald `✓` badge, accompanied by the ascending pentatonic chime.
2. **Loop-Back Whoosh:** When the player finishes the last letter of the ladder and still has **passed** letters remaining, animate a brief banner (*"Looping back to passed letters!"*) and spring-scroll the highlight back to the first amber tile.
3. **All-10 Sweep Fanfare:** If all letters in the ladder are solved before `timeLeft === 0`, immediately stop the timer, play a bright 3-note victory arpeggio via `useSoundEffects`, and transition to `RECAP` with a **"PERFECT SWEEP! +3 BONUS"** badge.
4. **250ms Tap Debounce & Undo:** Maintain the exact same party-proof debounce and instant Undo behavior from Game 1.

---

## 5. Data Model & Alphabetical Word Bank

### Types (`src/types/alphabet.ts`)
```ts
export type AlphabetLetterStatus = 'upcoming' | 'current' | 'got-it' | 'passed' | 'foul';

export interface AlphabetWord {
  id: string;
  letter: string; // 'A' through 'Z'
  word: string;
  category: string; // e.g., 'Animal', 'Object', 'Action', 'Food', 'Place'
  difficulty: 'easy' | 'medium' | 'hard';
}

export interface AlphabetTurnSlot {
  letter: string;
  word: AlphabetWord;
  status: AlphabetLetterStatus;
}

export interface AlphabetSettings {
  ladderLength: 7 | 10 | 26;
  startMode: 'random' | 'A';
  timerSeconds: 45 | 60 | 90 | 120;
  strictMode: boolean;
}
```

### Curated A–Z Word Bank (`src/data/alphabetWords.ts`)
* Populate **at least 6–8 vivid, fun, single-word (or iconic compound) targets per letter A–Z** (~180+ words total) so multiple rounds never feel repetitive.
* **Quality Rules for Words:**
  * Every word must be easy to clue with **1 word + physical action** (e.g., `A`: *Astronaut, Avocado, Accordion, Anchor, Alligator, Avalanche*; `B`: *Banana, Ballet, Boomerang, Broccoli, Batman, Bubble*).
  * For tricky letters (`Q`, `X`, `Z`), use universally recognizable words (*Queen, Quicksand, Question, Quilt*; *X-Ray, Xylophone*; *Zebra, Zipper, Zombie, Zoo*).
* **No-Repeat Tracking:** Persist seen `AlphabetWord.id` values in `localStorage` under a dedicated key (`alphabet_seen_ids`) so words don't repeat across turns.

---

## 6. Target Folder Additions & Refactoring

Keep Game 1 intact while organizing the shared shell cleanly:

```
src/
├── components/
│   ├── GameTabBar.tsx              # NEW: Spring-animated segmented tab switcher
│   ├── SharedTeamEditor.tsx        # REFACTORED: Reused by both Setup screens
│   ├── charades/                   # EXISTING: Game 1 components (or keep in place)
│   └── alphabet/                   # NEW: Game 2 components
│       ├── AlphabetSetupScreen.tsx
│       ├── AlphabetCurtainScreen.tsx
│       ├── AlphabetPlayingScreen.tsx
│       ├── AlphabetRibbon.tsx      # Horizontal letter-tile tracker with 3D flips
│       ├── AlphabetCard.tsx        # Swipeable/tappable letter-anchored word card
│       └── AlphabetRecapScreen.tsx
├── data/
│   ├── packs.ts                    # EXISTING: Game 1 packs
│   └── alphabetWords.ts            # NEW: 180+ curated A–Z words
├── hooks/
│   ├── useGameEngine.ts            # EXISTING: Game 1 engine
│   ├── useAlphabetEngine.ts        # NEW: Game 2 reducer (ladder generation, pass loop-back, sweep bonus, undo)
│   ├── useSoundEffects.ts          # EXTENDED: Add victory arpeggio for All-10 Sweep
│   └── useWakeLock.ts              # EXISTING: Reused in AlphabetPlayingScreen
├── types/
│   ├── game.ts                     # EXISTING
│   └── alphabet.ts                 # NEW
└── App.tsx                         # UPDATED: ActiveTab state + GameTabBar + shared teams
```

---

## 7. Step-by-Step Implementation Phases

### Phase 1 — Shared Tab Shell & Data Bank
1. Add `activeTab: 'charades' | 'alphabet'` state in `App.tsx` and build `GameTabBar.tsx` using Framer Motion `layoutId`.
2. Lift the `teams` state (names & colors) to `App.tsx` (or a shared hook/context) so switching tabs preserves the party's teams seamlessly.
3. Create `src/types/alphabet.ts` and `src/data/alphabetWords.ts` with 180+ curated, actable A–Z words.

### Phase 2 — Alphabet Engine & Audio Extension
1. Build `src/hooks/useAlphabetEngine.ts`:
   * Generates a consecutive letter ladder (`ladderLength` = 7, 10, or 26) picking unseen words from `alphabetWords.ts`.
   * Handles `GOT_IT`, `PASS` (advances to next `upcoming`, or loops back to earliest `passed` slot), `FOUL`, `UNDO`, and `TOGGLE_RECAP_ITEM`.
   * Automatically detects an **All-Clear Sweep** (all slots `got-it`) and awards the `+3` bonus.
2. Add a `playSweepFanfare()` method to `src/hooks/useSoundEffects.ts`.

### Phase 3 — Alphabet Dash UI & Motion
1. Build `AlphabetSetupScreen.tsx`, `AlphabetCurtainScreen.tsx`, `AlphabetRibbon.tsx`, `AlphabetCard.tsx`, `AlphabetPlayingScreen.tsx`, and `AlphabetRecapScreen.tsx`.
2. Ensure `GameTabBar` hides cleanly during `CURTAIN` and `PLAYING` in both games.
3. Reuse `useWakeLock` during `AlphabetPlayingScreen`.

### Phase 4 — Verification & Polish
1. Run `web-design-guidelines` audit on the new tab bar and Alphabet Ribbon (verify ribbon scrolls/fits cleanly on `390px` mobile screens without horizontal page overflow).
2. Run `npm run build` and `tsc --noEmit` to confirm zero TypeScript or build errors.
3. End-to-end test in a `390×844` mobile viewport:
   * Switch tabs between **Act & Guess** and **Alphabet Dash** and verify teams persist.
   * Play a full **Alphabet Dash** turn: test 3-2-1 countdown, `Got It`, `Pass` + loop-back behavior, `Undo`, `All-10 Sweep` bonus, and `Recap` handoff to Team 2.