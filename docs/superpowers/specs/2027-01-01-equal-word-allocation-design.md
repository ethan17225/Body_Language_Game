# Equal Word Allocation Design

## Intent

Ensure every team in a match receives a fair, equal allocation of words instead of letting faster teams consume more words, easier words, or more cards from favored categories in a shared pool.

## Goals

- Partition Charades unseen words at game start into one private deck per team with equal card counts and balanced pack and difficulty representation.
- Keep leftover remainder cards unseen in the pool for future games when the unseen count is not divisible by the team count.
- Allow each Charades team to draw from and reshuffle only its own deck without affecting other teams' remaining cards.
- Surface the per-team word count on the Charades Setup screen and each team's remaining deck count on the Charades Curtain screen.
- Align Alphabet Dash starting letters within each round so all teams in the same round play the same letter span while still receiving distinct unseen words.

## Non-Goals

- Changing Gift Tree prompt or ribbon allocation.
- Imposing a fixed turn card cap or changing Charades timer and streak scoring rules.
- Dealing identical word sequences across teams in Charades.

## Anti-Goals

- Dropping the total available pool to zero when fewer unseen cards remain than teams.
- Modifying another team's remaining deck when one team exhausts its own deck or skips a turn.
- Breaking hydration of previously saved in-progress Charades or Alphabet Dash sessions.

## Constraints

- Existing Charades tests, Alphabet Dash tests, persistence tests, typecheck (`npm run build`), and lint (`npm run lint`) must continue to pass.
- In-progress persistence in `src/lib/gameStoreModel.ts` and `src/types/storage.ts` must remain backward-compatible with stored docs that lack the new fields.
- Randomness must flow through `ctx.rand` so unit tests remain deterministic.

## Approaches Considered

1. **Per-team stratified decks in Charades + per-round shared starting letter in Alphabet Dash (Selected):** At `START_GAME`, group unseen cards by `(packId, difficulty)`, shuffle each group, deal equal counts round-robin into `teamDecks[teamId]`, and shuffle each team's deck. In Alphabet Dash, persist `roundStartIndex` across all turns in a round and advance it only when `activeTeamIndex` wraps to `0`. This guarantees exact count parity and balanced category/difficulty distribution without changing turn timers or spoiling words across teams.
2. **Fixed per-turn word cap from a shared deck:** Would still let fast teams pull disproportionate categories/difficulties across turns and alter the core Charades timer gameplay.
3. **Mirrored identical word order per team:** Would spoil words because teams watch each other act in the same room.

## Approved Design

- **Charades (`GameState`):** Add `teamDecks: Record<string, WordCard[]>` alongside `deck: WordCard[]` (which continues to represent the active team's deck for UI and turn resolution).
  - On `START_GAME`: Compute unseen cards for `selectedPackIds`. If fewer than `teams.length` unseen cards remain, clear the selected packs from `seenIds` and deal from all cards in `selectedPackIds`. Group cards by `(packId, difficulty)`, shuffle each stratum, concatenate, truncate to `Math.floor(pool.length / teams.length) * teams.length` (or deal 1 copy per team if total pack cards `< teams.length`), deal round-robin to teams, and shuffle each team's deck. Unselected remainder cards stay out of `seenIds`.
  - On `RESOLVE` / `UNDO` / `TIME_UP` / `SKIP_TURN`: Update both `deck` and `teamDecks[activeTeam.id]`. When `deck` empties on `RESOLVE`, reshuffle only for the active team from `cardsForPacks` minus cards currently held in other teams' `teamDecks` and excluding the just-resolved card (parked at the end).
  - On `NEXT_TEAM` / `SKIP_TURN`: Save the active team's deck, advance `activeTeamIndex`, and load the next team's deck from `teamDecks`.
  - On `SYNC_TEAMS`: Keep existing team decks by `team.id`; if a new team is added mid-game with no deck, draw a deck excluding cards in other teams' decks on `BEGIN_PLAYING`.
- **UI:**
  - `SetupScreen.tsx`: Show both total unseen words and the equal per-team count (or reshuffle notice when fewer unseen words remain than teams).
  - `CurtainScreen.tsx`: Show the active team's remaining deck size and each team's remaining deck count in the team list.
- **Alphabet Dash (`AlphabetState`):** Add `roundStartIndex: number` representing the current round's starting letter index (`0..25`). Set it at `START_GAME`, reuse it for every team in the round (`activeTeamIndex > 0`), and roll a new `roundStartIndex` when `activeTeamIndex` wraps back to `0`.
- **Persistence:** Serialize `teamDeckIds` on `InProgressCharadesDoc` and `roundStartIndex` on `InProgressAlphabetDoc` with safe fallbacks when hydrating legacy docs.
