# Equal Word Allocation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Allocate Charades words into equal, category- and difficulty-balanced private decks per team, and align Alphabet Dash starting letters per round across all teams.

**Architecture:** Charades tracks `teamDecks: Record<string, WordCard[]>` alongside `deck` (kept synced to the active team) in `gameEngine.ts` and serializes `teamDeckIds` in `gameStoreModel.ts`. Alphabet Dash tracks `roundStartIndex` in `alphabetEngine.ts`, rolling it on `START_GAME` and when `activeTeamIndex` wraps to `0`. `SetupScreen.tsx` and `CurtainScreen.tsx` surface the per-team counts.

**Tech Stack:** TypeScript, React 19, Node built-in `node:test` (`npm test`), `oxlint` (`npm run lint`), `tsc -b && vite build` (`npm run build`).

**Spec:** [2027-01-01-equal-word-allocation-design.md](../specs/2027-01-01-equal-word-allocation-design.md)

## Global Constraints

- Keep `deck` as the active team's deck on `GameState` so `PlayingScreen.tsx` and `CardStack.tsx` continue reading `state.deck` without structural rewrites.
- All randomness in engine reducers must use `ctx.rand` so tests stay deterministic.
- In-progress persistence in `src/lib/gameStoreModel.ts` and `src/types/storage.ts` must hydrate legacy documents that lack `teamDeckIds` or `roundStartIndex`.
- Every task must keep `npm test`, `npm run lint`, and `npm run build` green.

## Review Focus

- Fewer unseen Charades words remaining than `teams.length` (e.g., 1 unseen card for 2 teams) must reset `seenIds` for the selected packs and deal equally from the full selected pool rather than producing empty decks.
- Selected packs whose total card count is smaller than `teams.length` (e.g., a 1-card custom pack for 2 teams) must still give every team a playable 1-card deck.
- One Charades team exhausting its own deck mid-round on `RESOLVE` must reshuffle only its own deck without taking cards currently sitting in other teams' `teamDecks`.
- Adding a new team via `SYNC_TEAMS` mid-game must deal that team a valid deck on `BEGIN_PLAYING` without touching existing teams' decks.
- Legacy `InProgressCharadesDoc` and `InProgressAlphabetDoc` payloads without `teamDeckIds` or `roundStartIndex` must hydrate cleanly without losing the active deck or starting letter.

---

### Task 1: Charades Equal Per-Team Deck Allocation

**Files:**
- Modify: `src/types/game.ts`
- Modify: `src/hooks/gameEngine.ts`
- Test: `src/hooks/gameEngine.test.ts`

**Interfaces:**
- Consumes: `WordCard`, `WordPack`, `Team`, `Difficulty` (`src/types/game.ts`), `shuffle`, `cardsForPacks` (`src/hooks/gameEngine.ts`)
- Produces:
  - `GameState.teamDecks: Record<string, WordCard[]>` in `src/types/game.ts`
  - `allocateTeamDecks(cards: readonly WordCard[], seenIds: readonly string[], teams: readonly Pick<Team, 'id'>[], rand: () => number): { teamDecks: Record<string, WordCard[]>; seenIds: string[] }` in `src/hooks/gameEngine.ts`
  - `teamDeckCount(state: Pick<GameState, 'teams' | 'activeTeamIndex' | 'deck' | 'teamDecks'>, teamId: string): number` in `src/hooks/gameEngine.ts`

- [ ] **Step 1: Write failing tests in `src/hooks/gameEngine.test.ts`**

Add tests covering equal per-team allocation, stratified pack/difficulty balance, remainder handling, fewer-unseen-than-teams reset, tiny pack fallback (`cards.length < teams.length`), isolated per-team reshuffle on `RESOLVE`, and turn transitions (`TIME_UP`, `SKIP_TURN`, `NEXT_TEAM`, `UNDO`):

```ts
describe('equal per-team word allocation', () => {
  it('deals equal counts and balanced pack/difficulty mix across 3 teams, leaving remainders unseen', () => {
    const customPacks: WordPack[] = [
      {
        id: 'p1',
        name: 'P1',
        emoji: '🎭',
        description: '',
        words: [
          { id: 'p1-e1', text: 'E1', vi: 'E1', packId: 'p1', difficulty: 'easy' },
          { id: 'p1-e2', text: 'E2', vi: 'E2', packId: 'p1', difficulty: 'easy' },
          { id: 'p1-e3', text: 'E3', vi: 'E3', packId: 'p1', difficulty: 'easy' },
          { id: 'p1-h1', text: 'H1', vi: 'H1', packId: 'p1', difficulty: 'hard' },
          { id: 'p1-h2', text: 'H2', vi: 'H2', packId: 'p1', difficulty: 'hard' },
          { id: 'p1-h3', text: 'H3', vi: 'H3', packId: 'p1', difficulty: 'hard' },
          { id: 'p1-m1', text: 'M1', vi: 'M1', packId: 'p1', difficulty: 'medium' },
        ],
      },
    ]
    const threeTeams = [
      { id: 't1', name: 'One', color: '#FF5E5B' },
      { id: 't2', name: 'Two', color: '#00A8E8' },
      { id: 't3', name: 'Three', color: '#F5BD4B' },
    ]
    let state = createGame(customPacks, saved({ teams: threeTeams, selectedPackIds: ['p1'] }))
    state = reduce(state, { type: 'START_GAME' }, { packs: customPacks, rand: () => 0 })
    assert.equal(state.teamDecks['t1']?.length, 2)
    assert.equal(state.teamDecks['t2']?.length, 2)
    assert.equal(state.teamDecks['t3']?.length, 2)
    const allDealt = [
      ...(state.teamDecks['t1'] ?? []),
      ...(state.teamDecks['t2'] ?? []),
      ...(state.teamDecks['t3'] ?? []),
    ].map((c) => c.id)
    assert.equal(new Set(allDealt).size, 6)
    assert.equal(state.deck.length, 2)
    assert.deepEqual(state.seenIds, [])
  })

  it('resets seenIds when unseen cards are fewer than team count, and supports tiny packs', () => {
    const everyday = WORD_PACKS.find((pack) => pack.id === 'everyday')!
    const oneUnseen = everyday.words.slice(1).map((w) => w.id)
    const resetGame = begin({ seenIds: oneUnseen })
    assert.equal(resetGame.teamDecks['a']?.length, 15)
    assert.equal(resetGame.teamDecks['b']?.length, 15)
    assert.deepEqual(resetGame.seenIds, [])

    const tinyPack: WordPack[] = [
      {
        id: 'tiny',
        name: 'Tiny',
        emoji: '🧩',
        description: '',
        words: [{ id: 'only-1', text: 'Solo', vi: 'Một', packId: 'tiny', difficulty: 'easy' }],
      },
    ]
    let tiny = createGame(tinyPack, saved({ selectedPackIds: ['tiny'] }))
    tiny = reduce(tiny, { type: 'START_GAME' }, { packs: tinyPack, rand: () => 0 })
    assert.equal(tiny.teamDecks['a']?.length, 1)
    assert.equal(tiny.teamDecks['b']?.length, 1)
  })

  it('reshuffles only the active team deck on RESOLVE without stealing other teams cards', () => {
    const miniPack: WordPack[] = [
      {
        id: 'mini',
        name: 'Mini',
        emoji: '🃏',
        description: '',
        words: [
          { id: 'w1', text: 'W1', vi: 'W1', packId: 'mini', difficulty: 'easy' },
          { id: 'w2', text: 'W2', vi: 'W2', packId: 'mini', difficulty: 'easy' },
          { id: 'w3', text: 'W3', vi: 'W3', packId: 'mini', difficulty: 'easy' },
          { id: 'w4', text: 'W4', vi: 'W4', packId: 'mini', difficulty: 'easy' },
        ],
      },
    ]
    const miniCtx: EngineCtx = { packs: miniPack, rand: () => 0 }
    let state = createGame(miniPack, saved({ selectedPackIds: ['mini'] }))
    state = reduce(state, { type: 'START_GAME' }, miniCtx)
    state = reduce(state, { type: 'BEGIN_PLAYING' }, miniCtx)
    const teamBInitial = state.teamDecks['b']!.map((c) => c.id)

    state = reduce(state, { type: 'RESOLVE', outcome: 'got-it' }, miniCtx)
    state = reduce(state, { type: 'RESOLVE', outcome: 'got-it' }, miniCtx)
    assert.deepEqual(state.teamDecks['b']!.map((c) => c.id), teamBInitial)
    assert.equal(state.deck.length, 2)
    for (const id of teamBInitial) {
      assert.equal(state.deck.some((c) => c.id === id), false)
    }

    state = reduce(state, { type: 'TIME_UP' }, miniCtx)
    state = reduce(state, { type: 'NEXT_TEAM' }, miniCtx)
    assert.deepEqual(state.deck.map((c) => c.id), teamBInitial)
  })
})
```

Also update the existing `'deals only unseen cards and reshuffles once a pack is exhausted'` test in `src/hooks/gameEngine.test.ts` so it verifies `keep` with 2 unseen cards (`everyday.words.slice(2)`) for 2 teams (1 card per team) and full reshuffle when all cards are seen.

- [ ] **Step 2: Run tests to verify failure**

Run: `node --experimental-strip-types --test src/hooks/gameEngine.test.ts`
Expected: FAIL (`teamDecks` does not exist on `GameState`).

- [ ] **Step 3: Add `teamDecks` to `GameState` in `src/types/game.ts`**

Add `teamDecks: Record<string, WordCard[]>` right below `deck: WordCard[]` in `GameState`.

- [ ] **Step 4: Implement stratified allocation and per-team deck lifecycle in `src/hooks/gameEngine.ts`**

1. Export `allocateTeamDecks(cards, seenIds, teams, rand)` which:
   - Filters `cards` to `unseen` against `seenIds`.
   - If `teams.length === 0 || cards.length === 0`, returns empty `teamDecks` and `seenIds`.
   - If `cards.length < teams.length`, clears `cards` IDs from `seenIds` and gives every team `shuffle(cards, rand)`.
   - Otherwise chooses `pool = unseen.length >= teams.length ? unseen : cards`, and `nextSeenIds = unseen.length >= teams.length ? [...seenIds] : seenIds.filter((id) => !selectedIds.has(id))`.
   - Groups `pool` into strata keyed by `${card.packId}\0${card.difficulty}` (ordered by pack encounter order, then `['easy', 'medium', 'hard']`), shuffles each stratum with `rand`, concatenates into `stratified`, truncates to `Math.floor(stratified.length / teams.length) * teams.length`, deals round-robin (`index % teams.length`), and shuffles each team's deck with `rand`.
2. Export `teamDeckCount(state, teamId): number` returning `teamId === activeTeam(state).id ? state.deck.length : (state.teamDecks[teamId]?.length ?? 0)`.
3. Update `createGame`, `END_GAME` (`teamDecks: {}`), `START_GAME` (calls `allocateTeamDecks`, sets `deck` to `teamDecks[teams[0].id] ?? []`), `BEGIN_PLAYING` (if active `deck` is empty, draws from `cardsForPacks` excluding cards in other teams' `teamDecks`, falling back to full `cardsForPacks`), `RESOLVE` (updates `teamDecks[team.id] = deck`; when empty, reshuffles excluding `card.id` and other teams' `teamDecks`), `UNDO` (syncs `teamDecks[activeTeam(state).id] = snap.deck`), `TIME_UP` (syncs `teamDecks[activeTeam(state).id] = deck`), `SKIP_TURN` / `NEXT_TEAM` via `advanceToNextTeam` (stores updated `deck` in `teamDecks[currentTeam.id]`, advances `activeTeamIndex`, loads `teamDecks[nextTeam.id] ?? []` into `deck`), and `SYNC_TEAMS` (prunes removed team IDs from `teamDecks` or initializes empty arrays for added teams, keeping `deck` aligned with the active team).

- [ ] **Step 5: Run tests to verify pass**

Run: `node --experimental-strip-types --test src/hooks/gameEngine.test.ts`
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add src/types/game.ts src/hooks/gameEngine.ts src/hooks/gameEngine.test.ts
git commit -m "feat(charades): allocate stratified equal word decks per team"
```

---

### Task 2: Alphabet Dash Per-Round Shared Starting Letter

**Files:**
- Modify: `src/types/alphabet.ts`
- Modify: `src/hooks/alphabetEngine.ts`
- Test: `src/hooks/alphabetEngine.test.ts`

**Interfaces:**
- Consumes: `AlphabetState`, `AlphabetTurnSlot` (`src/types/alphabet.ts`), `ALPHABET`, `ladderLetters`, `pickForLetter` (`src/hooks/alphabetEngine.ts`)
- Produces:
  - `AlphabetState.roundStartIndex: number` in `src/types/alphabet.ts`

- [ ] **Step 1: Write failing tests in `src/hooks/alphabetEngine.test.ts`**

Add tests verifying that in `random` start mode, all teams in the same round share the same starting letter and letter sequence while receiving distinct unseen words, and that wrapping back to team 0 rolls a new starting letter for the next round:

```ts
  it('shares the same starting letter across all teams in a round and rolls a new one on the next round', () => {
    let call = 0
    const seqRand = () => {
      const values = [0.1, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.5]
      const val = values[call] ?? 0
      call += 1
      return val
    }
    const seqCtx: AlphabetCtx = { words: ALPHABET_WORDS, rand: seqRand }
    let state = reduceAlphabet(
      fresh({ ladderLength: 7, startMode: 'random' }),
      { type: 'START_GAME' },
      seqCtx,
    )
    const round1Start = state.roundStartIndex
    const team1Letters = state.slots.map((s) => s.letter)
    const team1FirstWord = state.slots[0]?.word.id

    state = reduceAlphabet(state, { type: 'BEGIN_PLAYING' }, seqCtx)
    state = reduceAlphabet(state, { type: 'TIME_UP' }, seqCtx)
    state = reduceAlphabet(state, { type: 'NEXT_TEAM' }, seqCtx)

    assert.equal(state.activeTeamIndex, 1)
    assert.equal(state.roundStartIndex, round1Start)
    assert.deepEqual(
      state.slots.map((s) => s.letter),
      team1Letters,
    )
    assert.notEqual(state.slots[0]?.word.id, team1FirstWord)

    state = reduceAlphabet(state, { type: 'BEGIN_PLAYING' }, seqCtx)
    state = reduceAlphabet(state, { type: 'TIME_UP' }, seqCtx)
    state = reduceAlphabet(state, { type: 'NEXT_TEAM' }, seqCtx)

    assert.equal(state.activeTeamIndex, 0)
    assert.notEqual(state.roundStartIndex, round1Start)
  })
```

- [ ] **Step 2: Run tests to verify failure**

Run: `node --experimental-strip-types --test src/hooks/alphabetEngine.test.ts`
Expected: FAIL (`roundStartIndex` missing / Team 2 rolls a different starting letter).

- [ ] **Step 3: Add `roundStartIndex` to `AlphabetState` in `src/types/alphabet.ts`**

Add `roundStartIndex: number` to `AlphabetState`.

- [ ] **Step 4: Update `src/hooks/alphabetEngine.ts` to preserve `roundStartIndex` per round**

1. Update `buildLadder(startIndex: number, state: Pick<AlphabetState, 'ladderLength' | 'seenIds'>, ctx: AlphabetCtx): AlphabetTurnSlot[]` to build slots starting at `startIndex`.
2. Initialize `roundStartIndex: 0` in `createAlphabet` and `END_GAME`.
3. In `START_GAME`: compute `const roundStartIndex = ladderStart(state.ladderLength, state.startMode, ctx.rand)` and set `slots: buildLadder(roundStartIndex, state, ctx)` and `roundStartIndex`.
4. In `advanceToNextAlphabetTeam`: compute `activeTeamIndex = (state.activeTeamIndex + 1) % state.teams.length`, and `roundStartIndex = activeTeamIndex === 0 ? ladderStart(state.ladderLength, state.startMode, ctx.rand) : state.roundStartIndex`, then build `slots` from `roundStartIndex`.

- [ ] **Step 5: Run tests to verify pass**

Run: `node --experimental-strip-types --test src/hooks/alphabetEngine.test.ts`
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add src/types/alphabet.ts src/hooks/alphabetEngine.ts src/hooks/alphabetEngine.test.ts
git commit -m "feat(alphabet): share starting letter across teams within each round"
```

---

### Task 3: Persistence & Backward-Compatible Hydration

**Files:**
- Modify: `src/types/storage.ts`
- Modify: `src/lib/gameStoreModel.ts`
- Test: `src/lib/gameStoreModel.test.ts`

**Interfaces:**
- Consumes: `GameState.teamDecks` (`src/types/game.ts`), `AlphabetState.roundStartIndex` (`src/types/alphabet.ts`)
- Produces:
  - `InProgressCharadesDoc.teamDeckIds?: Record<string, string[]>` (`src/types/storage.ts`)
  - `InProgressAlphabetDoc.roundStartIndex?: number` (`src/types/storage.ts`)

- [ ] **Step 1: Write failing tests in `src/lib/gameStoreModel.test.ts`**

Add assertions verifying:
- `serializeCharadesInProgress` includes `teamDeckIds` for all teams, `inProgressCharadesSignature` includes `teamDeckIds`, and `hydrateCharadesInProgress` restores `teamDecks` for every team.
- A legacy `InProgressCharadesDoc` missing `teamDeckIds` hydrates `teamDecks` with `{ [activeTeam.id]: deck }`.
- `serializeAlphabetInProgress` includes `roundStartIndex`, `inProgressAlphabetSignature` includes it, `hydrateAlphabetInProgress` restores it, and a legacy doc missing `roundStartIndex` derives it from `slots[0].letter`.

- [ ] **Step 2: Run tests to verify failure**

Run: `node --experimental-strip-types --test src/lib/gameStoreModel.test.ts`
Expected: FAIL (`teamDeckIds` and `roundStartIndex` not serialized/hydrated).

- [ ] **Step 3: Update `src/types/storage.ts` and `src/lib/gameStoreModel.ts`**

1. In `src/types/storage.ts`: add optional `teamDeckIds?: Record<string, string[]>` to `InProgressCharadesDoc` and optional `roundStartIndex?: number` to `InProgressAlphabetDoc`.
2. In `src/lib/gameStoreModel.ts`:
   - `serializeCharadesInProgress`: emit `teamDeckIds` mapping each `team.id` (falling back to `state.deck` for active team if missing) to card IDs.
   - `inProgressCharadesSignature`: include `teamDeckIds: doc.teamDeckIds ?? null`.
   - `hydrateCharadesInProgress`: parse `raw.teamDeckIds` for each `team.id` via `cardById`, falling back to `{ [teams[activeTeamIndex].id]: deck }` when `teamDeckIds` is absent, and keep `teamDecks[teams[activeTeamIndex].id]` synchronized if `deck` rotates on expired timer.
   - `serializeAlphabetInProgress`: emit `roundStartIndex: state.roundStartIndex`.
   - `inProgressAlphabetSignature`: include `roundStartIndex: doc.roundStartIndex ?? null`.
   - `hydrateAlphabetInProgress`: parse valid integer `0..25` for `roundStartIndex`, falling back to `Math.max(0, ALPHABET.indexOf(slots[0]?.letter ?? 'A'))`.

- [ ] **Step 4: Run tests to verify pass**

Run: `node --experimental-strip-types --test src/lib/gameStoreModel.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/types/storage.ts src/lib/gameStoreModel.ts src/lib/gameStoreModel.test.ts
git commit -m "feat(storage): persist per-team charades decks and alphabet round start"
```

---

### Task 4: Setup & Curtain Screen Per-Team Allocation UI + Full Verification

**Files:**
- Modify: `src/components/SetupScreen.tsx`
- Modify: `src/components/CurtainScreen.tsx`

**Interfaces:**
- Consumes: `teamDeckCount` (`src/hooks/gameEngine.ts`), `GameState.teamDecks`, `GameState.deck` (`src/types/game.ts`)
- Produces: Per-team word count indicator on `SetupScreen.tsx` and per-team remaining card count on `CurtainScreen.tsx`.

- [ ] **Step 1: Update `src/components/SetupScreen.tsx`**

Compute `teamCount = Math.max(2, partyTeams.length)` and `perTeamRemaining = Math.floor(remaining / teamCount)`. Update the remaining-words status text around line 269:
- When `remaining === 0`: `'Every selected word has been played. Next game reshuffles.'`
- When `remaining < teamCount`: `` `${remaining} unseen left (fewer than ${teamCount} teams). Next game reshuffles.` ``
- Otherwise: `` `${remaining} words unseen · ${perTeamRemaining} per team` ``

- [ ] **Step 2: Update `src/components/CurtainScreen.tsx`**

Import `teamDeckCount` from `../hooks/gameEngine.ts`:
- Add a tactile pill below `'Actor, grab the phone.'` showing `` `${state.deck.length} ${state.deck.length === 1 ? 'card' : 'cards'} in deck` ``.
- Inside the scoreboard list (`ranked.map(...)`), display each team's remaining card count (`const cardsLeft = teamDeckCount(state, entry.id)`) next to or below the team name (`${cardsLeft} left`).

- [ ] **Step 3: Run full verification (`npm test`, `npm run lint`, `npm run build`)**

Run: `npm test && npm run lint && npm run build`
Expected: All test files pass with 0 failures, `oxlint` exits 0, and `tsc -b && vite build` exits 0.

- [ ] **Step 4: Commit**

```bash
git add src/components/SetupScreen.tsx src/components/CurtainScreen.tsx
git commit -m "feat(ui): display per-team word counts on charades setup and curtain"
```
