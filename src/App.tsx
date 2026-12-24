import { useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { GameTabBar, type GameTab } from './components/GameTabBar.tsx'
import { CurtainScreen } from './components/CurtainScreen.tsx'
import { PlayingScreen } from './components/PlayingScreen.tsx'
import { RecapScreen } from './components/RecapScreen.tsx'
import { SetupScreen } from './components/SetupScreen.tsx'
import { AlphabetCurtainScreen } from './components/alphabet/AlphabetCurtainScreen.tsx'
import { AlphabetPlayingScreen } from './components/alphabet/AlphabetPlayingScreen.tsx'
import { AlphabetRecapScreen } from './components/alphabet/AlphabetRecapScreen.tsx'
import { AlphabetSetupScreen } from './components/alphabet/AlphabetSetupScreen.tsx'
import { useAlphabetEngine } from './hooks/useAlphabetEngine.ts'
import { addPartyTeam, removePartyTeam, renamePartyTeam } from './hooks/gameEngine.ts'
import { useGameEngine } from './hooks/useGameEngine.ts'
import { useReducedMotion } from './hooks/useReducedMotion.ts'
import { useSoundEffects } from './hooks/useSoundEffects.ts'
import { useWakeLock } from './hooks/useWakeLock.ts'
import { completingSweep, solvedCount } from './hooks/alphabetEngine.ts'
import type { Outcome, PartyTeam } from './types/game.ts'

export default function App() {
  const reduced = useReducedMotion()
  const [activeTab, setActiveTab] = useState<GameTab>('charades')
  const { state: charades, dispatch: charadesDispatch } = useGameEngine()
  const { state: alphabet, dispatch: alphabetDispatch } = useAlphabetEngine()
  const sfx = useSoundEffects(charades.muted)

  const partyTeams = useMemo<PartyTeam[]>(
    () => charades.teams.map(({ id, name, color }) => ({ id, name, color })),
    [charades.teams],
  )

  const activePhase = activeTab === 'charades' ? charades.phase : alphabet.phase
  const showTabs = activePhase === 'SETUP' || activePhase === 'RECAP'
  useWakeLock(activePhase === 'PLAYING')

  useEffect(() => {
    const unlock = () => sfx.unlock()
    window.addEventListener('pointerdown', unlock)
    return () => window.removeEventListener('pointerdown', unlock)
  }, [sfx])

  useEffect(() => {
    alphabetDispatch({ type: 'SYNC_TEAMS', teams: partyTeams })
  }, [alphabetDispatch, partyTeams])

  const syncParty = (teams: PartyTeam[]) => {
    charadesDispatch({ type: 'SYNC_TEAMS', teams })
    alphabetDispatch({ type: 'SYNC_TEAMS', teams })
  }

  const onRenameTeam = (teamId: string, name: string) => {
    syncParty(renamePartyTeam(partyTeams, teamId, name))
  }

  const onAddTeam = () => {
    syncParty(addPartyTeam(partyTeams))
  }

  const onRemoveTeam = (teamId: string) => {
    syncParty(removePartyTeam(partyTeams, teamId))
  }

  const toggleMuted = () => {
    sfx.unlock()
    charadesDispatch({ type: 'SET_MUTED', muted: !charades.muted })
  }

  const resolveCharades = (outcome: Outcome) => {
    if (outcome === 'got-it') sfx.chime(charades.streak + 1)
    else if (outcome === 'passed') sfx.whoosh()
    charadesDispatch({ type: 'RESOLVE', outcome })
  }

  const resolveAlphabet = (outcome: Outcome) => {
    if (outcome === 'got-it') {
      if (completingSweep(alphabet.slots)) sfx.playSweepFanfare()
      else sfx.chime(solvedCount(alphabet.slots) + 1)
    } else if (outcome === 'passed') {
      sfx.whoosh()
    }
    alphabetDispatch({ type: 'RESOLVE', outcome })
  }

  const transition = reduced
    ? { duration: 0 }
    : { duration: 0.18, ease: [0.22, 1, 0.36, 1] as const }

  return (
    <div className="relative h-dvh overflow-hidden bg-ink text-cream">
      {showTabs ? (
        <div className="absolute inset-x-0 top-0 z-30 px-4 pt-safe">
          <GameTabBar active={activeTab} reduced={reduced} onChange={setActiveTab} />
        </div>
      ) : null}

      <AnimatePresence mode="wait" initial={false}>
        {activeTab === 'charades' ? (
          <motion.div
            key="tab-charades"
            className="absolute inset-0"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={transition}
          >
            <AnimatePresence initial={false}>
              {charades.phase === 'SETUP' ? (
                <motion.div
                  key="setup"
                  className="absolute inset-0 pt-[4.75rem]"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={transition}
                >
                  <SetupScreen
                    state={charades}
                    partyTeams={partyTeams}
                    dispatch={charadesDispatch}
                    onRenameTeam={onRenameTeam}
                    onAddTeam={onAddTeam}
                    onRemoveTeam={onRemoveTeam}
                    onToggleMuted={toggleMuted}
                  />
                </motion.div>
              ) : null}
              {charades.phase === 'CURTAIN' ? (
                <motion.div
                  key={`curtain-${charades.turnNumber}`}
                  className="absolute inset-0"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={transition}
                >
                  <CurtainScreen
                    state={charades}
                    reduced={reduced}
                    onPip={() => sfx.pip()}
                    onReady={() => charadesDispatch({ type: 'BEGIN_PLAYING' })}
                    onToggleMuted={toggleMuted}
                  />
                </motion.div>
              ) : null}
              {charades.phase === 'PLAYING' ? (
                <motion.div
                  key={`play-${charades.turnNumber}`}
                  className="absolute inset-0"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={transition}
                >
                  <PlayingScreen
                    state={charades}
                    reduced={reduced}
                    onResolve={resolveCharades}
                    onUndo={() => charadesDispatch({ type: 'UNDO' })}
                    onTimeUp={() => {
                      sfx.buzzer()
                      charadesDispatch({ type: 'TIME_UP' })
                    }}
                    onTick={() => sfx.tick()}
                    onToggleMuted={toggleMuted}
                  />
                </motion.div>
              ) : null}
              {charades.phase === 'RECAP' ? (
                <motion.div
                  key={`recap-${charades.turnNumber}`}
                  className="absolute inset-0 pt-[4.75rem]"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={transition}
                >
                  <RecapScreen
                    state={charades}
                    reduced={reduced}
                    dispatch={charadesDispatch}
                    onToggleMuted={toggleMuted}
                  />
                </motion.div>
              ) : null}
            </AnimatePresence>
          </motion.div>
        ) : (
          <motion.div
            key="tab-alphabet"
            className="absolute inset-0"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={transition}
          >
            <AnimatePresence initial={false}>
              {alphabet.phase === 'SETUP' ? (
                <motion.div
                  key="alpha-setup"
                  className="absolute inset-0 pt-[4.75rem]"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={transition}
                >
                  <AlphabetSetupScreen
                    state={alphabet}
                    muted={charades.muted}
                    partyTeams={partyTeams}
                    dispatch={alphabetDispatch}
                    onRenameTeam={onRenameTeam}
                    onAddTeam={onAddTeam}
                    onRemoveTeam={onRemoveTeam}
                    onToggleMuted={toggleMuted}
                  />
                </motion.div>
              ) : null}
              {alphabet.phase === 'CURTAIN' ? (
                <motion.div
                  key={`alpha-curtain-${alphabet.turnNumber}`}
                  className="absolute inset-0"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={transition}
                >
                  <AlphabetCurtainScreen
                    state={alphabet}
                    muted={charades.muted}
                    reduced={reduced}
                    onPip={() => sfx.pip()}
                    onReady={() => alphabetDispatch({ type: 'BEGIN_PLAYING' })}
                    onToggleMuted={toggleMuted}
                  />
                </motion.div>
              ) : null}
              {alphabet.phase === 'PLAYING' ? (
                <motion.div
                  key={`alpha-play-${alphabet.turnNumber}`}
                  className="absolute inset-0"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={transition}
                >
                  <AlphabetPlayingScreen
                    state={alphabet}
                    muted={charades.muted}
                    reduced={reduced}
                    onResolve={resolveAlphabet}
                    onUndo={() => alphabetDispatch({ type: 'UNDO' })}
                    onTimeUp={() => {
                      sfx.buzzer()
                      alphabetDispatch({ type: 'TIME_UP' })
                    }}
                    onTick={() => sfx.tick()}
                    onToggleMuted={toggleMuted}
                  />
                </motion.div>
              ) : null}
              {alphabet.phase === 'RECAP' ? (
                <motion.div
                  key={`alpha-recap-${alphabet.turnNumber}`}
                  className="absolute inset-0 pt-[4.75rem]"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={transition}
                >
                  <AlphabetRecapScreen
                    state={alphabet}
                    muted={charades.muted}
                    reduced={reduced}
                    dispatch={alphabetDispatch}
                    onToggleMuted={toggleMuted}
                  />
                </motion.div>
              ) : null}
            </AnimatePresence>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
