import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { CelebrationFxCanvas } from './components/CelebrationFxCanvas.tsx'
import { CurtainScreen } from './components/CurtainScreen.tsx'
import { GameTabBar, type GameTab } from './components/GameTabBar.tsx'
import { HistoryScreen } from './components/HistoryScreen.tsx'
import { PlayingScreen } from './components/PlayingScreen.tsx'
import { PodiumCelebration } from './components/PodiumCelebration.tsx'
import { RecapScreen } from './components/RecapScreen.tsx'
import { SetupScreen } from './components/SetupScreen.tsx'
import { AlphabetCurtainScreen } from './components/alphabet/AlphabetCurtainScreen.tsx'
import { AlphabetPlayingScreen } from './components/alphabet/AlphabetPlayingScreen.tsx'
import { AlphabetRecapScreen } from './components/alphabet/AlphabetRecapScreen.tsx'
import { AlphabetSetupScreen } from './components/alphabet/AlphabetSetupScreen.tsx'
import { completingSweep } from './hooks/alphabetEngine.ts'
import {
  addPartyTeam,
  removePartyTeam,
  renamePartyTeam,
  updatePartyTeam,
} from './hooks/gameEngine.ts'
import { useAlphabetEngine } from './hooks/useAlphabetEngine.ts'
import { useFirestoreSync } from './hooks/useFirestoreSync.ts'
import { useGameEngine } from './hooks/useGameEngine.ts'
import { useReducedMotion } from './hooks/useReducedMotion.ts'
import { useSoundEffects } from './hooks/useSoundEffects.ts'
import { useWakeLock } from './hooks/useWakeLock.ts'
import { streakPointsFor } from './lib/fireStreakConfig.ts'
import { finalizeAlphabetHistory, finalizeCharadesHistory } from './lib/gameStoreModel.ts'
import { triggerClearFx, triggerRoundBurst } from './lib/fxSignals.ts'
import { haptics } from './lib/haptics.ts'
import type { Outcome, PartyTeam } from './types/game.ts'
import type { GameHistoryEntry } from './types/storage.ts'

const TAB_ORDER: Record<GameTab, number> = {
  charades: 0,
  alphabet: 1,
  history: 2,
}

export default function App() {
  const reduced = useReducedMotion()
  const { state: charades, dispatch: charadesDispatch } = useGameEngine()
  const { state: alphabet, dispatch: alphabetDispatch } = useAlphabetEngine()
  const [userPickedTab, setUserPickedTab] = useState(false)
  const [selectedTab, setSelectedTab] = useState<GameTab>(() => {
    if (charades.phase !== 'SETUP') return 'charades'
    if (alphabet.phase !== 'SETUP') return 'alphabet'
    return 'charades'
  })
  const [tabDirection, setTabDirection] = useState<1 | -1>(1)
  const [podiumEntry, setPodiumEntry] = useState<GameHistoryEntry | null>(null)
  const prevTabRef = useRef<GameTab>(selectedTab)

  const {
    history,
    syncStatus,
    syncError,
    recordHistory,
    removeHistory,
    clearInProgress,
    initialActiveInProgressTab,
  } = useFirestoreSync({
    charades,
    charadesDispatch,
    alphabet,
    alphabetDispatch,
  })

  const selectedPhase =
    selectedTab === 'charades'
      ? charades.phase
      : selectedTab === 'alphabet'
        ? alphabet.phase
        : 'RECAP'
  const activeTab: GameTab =
    !userPickedTab &&
    initialActiveInProgressTab &&
    selectedTab !== initialActiveInProgressTab &&
    selectedPhase === 'SETUP'
      ? initialActiveInProgressTab
      : selectedTab

  const sfx = useSoundEffects(charades.muted)

  const partyTeams = useMemo<PartyTeam[]>(
    () =>
      charades.teams.map(({ id, name, color, avatar }) =>
        avatar ? { id, name, color, avatar } : { id, name, color },
      ),
    [charades.teams],
  )

  const teamColors = useMemo(
    () => partyTeams.map((team) => team.color),
    [partyTeams],
  )

  const activePhase =
    activeTab === 'charades'
      ? charades.phase
      : activeTab === 'alphabet'
        ? alphabet.phase
        : 'SETUP'
  const showTabs =
    !podiumEntry && (activeTab === 'history' || activePhase === 'SETUP' || activePhase === 'RECAP')
  const isPlaying = !podiumEntry && activeTab !== 'history' && activePhase === 'PLAYING'
  const liveStreak =
    activeTab === 'charades' ? charades.streak : activeTab === 'alphabet' ? alphabet.streak : 0
  const fxClearKey = podiumEntry
    ? `podium-${podiumEntry.id}`
    : `${activeTab}-${activePhase}`

  useWakeLock(isPlaying)

  useEffect(() => {
    const unlock = () => sfx.unlock()
    window.addEventListener('pointerdown', unlock, { passive: true })
    window.addEventListener('keydown', unlock, { passive: true })
    return () => {
      window.removeEventListener('pointerdown', unlock)
      window.removeEventListener('keydown', unlock)
    }
  }, [sfx])

  useEffect(() => {
    alphabetDispatch({ type: 'SYNC_TEAMS', teams: partyTeams })
  }, [alphabetDispatch, partyTeams])

  const onChangeTab = (tab: GameTab) => {
    const prev = prevTabRef.current
    if (prev !== tab) {
      setTabDirection(TAB_ORDER[tab] >= TAB_ORDER[prev] ? 1 : -1)
      prevTabRef.current = tab
    }
    sfx.unlock()
    sfx.tap()
    haptics.tap(reduced)
    setUserPickedTab(true)
    setSelectedTab(tab)
  }

  const syncParty = (teams: PartyTeam[]) => {
    charadesDispatch({ type: 'SYNC_TEAMS', teams })
    alphabetDispatch({ type: 'SYNC_TEAMS', teams })
  }

  const onRenameTeam = (teamId: string, name: string) => {
    syncParty(renamePartyTeam(partyTeams, teamId, name))
  }

  const onUpdateTeam = (
    teamId: string,
    patch: { name?: string; color?: string; avatar?: string | null },
  ) => {
    syncParty(updatePartyTeam(partyTeams, teamId, patch))
  }

  const onAddTeam = () => {
    sfx.tap()
    haptics.tap(reduced)
    syncParty(addPartyTeam(partyTeams))
  }

  const onRemoveTeam = (teamId: string) => {
    sfx.tap()
    haptics.tap(reduced)
    syncParty(removePartyTeam(partyTeams, teamId))
  }

  const toggleMuted = () => {
    sfx.unlock()
    charadesDispatch({ type: 'SET_MUTED', muted: !charades.muted })
  }

  const resolveCharades = (outcome: Outcome) => {
    if (outcome === 'got-it') {
      const nextStreak = charades.streak + 1
      sfx.chime(nextStreak)
      haptics.streakHit(nextStreak, reduced)
      triggerRoundBurst('CORRECT', nextStreak, streakPointsFor(nextStreak))
    } else if (outcome === 'passed') {
      sfx.whoosh()
      haptics.pass(reduced)
      triggerRoundBurst('PASS', 0, 0)
    } else {
      sfx.foul()
      haptics.foul(reduced)
      triggerRoundBurst('FOUL', 0, -1)
    }
    charadesDispatch({ type: 'RESOLVE', outcome })
  }

  const resolveAlphabet = (outcome: Outcome) => {
    if (outcome === 'got-it') {
      const nextStreak = alphabet.streak + 1
      if (completingSweep(alphabet.slots)) {
        sfx.playSweepFanfare()
        haptics.victory(reduced)
        triggerRoundBurst('SWEEP', nextStreak, 3)
      } else {
        sfx.chime(nextStreak)
        haptics.streakHit(nextStreak, reduced)
        triggerRoundBurst('CORRECT', nextStreak, streakPointsFor(nextStreak))
      }
    } else if (outcome === 'passed') {
      sfx.whoosh()
      haptics.pass(reduced)
      triggerRoundBurst('PASS', 0, 0)
    } else {
      sfx.foul()
      haptics.foul(reduced)
      triggerRoundBurst('FOUL', 0, 0)
    }
    alphabetDispatch({ type: 'RESOLVE', outcome })
  }

  const endCharadesGame = () => {
    const entry = finalizeCharadesHistory(charades)
    if (entry) {
      recordHistory(entry)
      setPodiumEntry(entry)
    }
    clearInProgress('charades')
    charadesDispatch({ type: 'END_GAME' })
  }

  const endAlphabetGame = () => {
    const entry = finalizeAlphabetHistory(alphabet)
    if (entry) {
      recordHistory(entry)
      setPodiumEntry(entry)
    }
    clearInProgress('alphabet')
    alphabetDispatch({ type: 'END_GAME' })
  }

  const onPlayAgainFromPodium = () => {
    const mode = podiumEntry?.gameType
    sfx.unlock()
    sfx.tap()
    triggerClearFx()
    setPodiumEntry(null)
    if (mode === 'alphabet') {
      setSelectedTab('alphabet')
      prevTabRef.current = 'alphabet'
      alphabetDispatch({ type: 'START_GAME' })
    } else {
      setSelectedTab('charades')
      prevTabRef.current = 'charades'
      charadesDispatch({ type: 'START_GAME' })
    }
  }

  const onBackToSetupFromPodium = () => {
    sfx.tap()
    triggerClearFx()
    setPodiumEntry(null)
  }

  const easeOut = [0.23, 1, 0.32, 1] as const
  const tabTransition = reduced ? { duration: 0 } : { duration: 0.2, ease: easeOut }
  const phaseSpring = reduced
    ? { duration: 0 }
    : { duration: 0.24, ease: easeOut }

  return (
    <div className="relative h-dvh overflow-hidden bg-ink text-cream">
      <CelebrationFxCanvas
        isPlaying={isPlaying}
        streak={liveStreak}
        teamColors={teamColors}
        reducedMotion={reduced}
        clearKey={fxClearKey}
      />

      {showTabs ? (
        <div className="absolute inset-x-0 top-0 z-20 px-4 pt-safe">
          <GameTabBar
            active={activeTab}
            reduced={reduced}
            inProgress={{
              charades: charades.phase !== 'SETUP',
              alphabet: alphabet.phase !== 'SETUP',
            }}
            onChange={onChangeTab}
          />
        </div>
      ) : null}

      <AnimatePresence mode="wait" initial={false} custom={tabDirection}>
        {activeTab === 'charades' ? (
          <motion.div
            key="tab-charades"
            className="absolute inset-0"
            initial={reduced ? false : { opacity: 0, x: tabDirection * 24, scale: 0.99 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={reduced ? undefined : { opacity: 0, x: tabDirection * -18, scale: 0.99 }}
            transition={tabTransition}
          >
            <AnimatePresence mode="wait" initial={false}>
              {charades.phase === 'SETUP' ? (
                <motion.div
                  key="setup"
                  className="absolute inset-0 pt-[4.75rem]"
                  initial={reduced ? false : { opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduced ? undefined : { opacity: 0, scale: 0.97 }}
                  transition={phaseSpring}
                >
                  <SetupScreen
                    state={charades}
                    partyTeams={partyTeams}
                    reduced={reduced}
                    dispatch={(action) => {
                      if (action.type !== 'SET_TEAM_NAME' && action.type !== 'SET_TIMER') {
                        sfx.tap()
                      }
                      charadesDispatch(action)
                    }}
                    onRenameTeam={onRenameTeam}
                    onUpdateTeam={onUpdateTeam}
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
                  initial={reduced ? false : { opacity: 0, y: 20, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={reduced ? undefined : { opacity: 0, scale: 1.03 }}
                  transition={phaseSpring}
                >
                  <CurtainScreen
                    state={charades}
                    reduced={reduced}
                    onPip={(step) => {
                      sfx.pip(step)
                      haptics.countdownTick(reduced)
                    }}
                    onGo={() => {
                      sfx.go()
                      haptics.countdownGo(reduced)
                    }}
                    onReady={() => charadesDispatch({ type: 'BEGIN_PLAYING' })}
                    onEndGame={endCharadesGame}
                    onToggleMuted={toggleMuted}
                  />
                </motion.div>
              ) : null}
              {charades.phase === 'PLAYING' ? (
                <motion.div
                  key={`play-${charades.turnNumber}`}
                  className="absolute inset-0"
                  initial={reduced ? false : { opacity: 0, scale: 0.96 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={reduced ? undefined : { opacity: 0, y: -16 }}
                  transition={phaseSpring}
                >
                  <PlayingScreen
                    state={charades}
                    reduced={reduced}
                    onResolve={resolveCharades}
                    onUndo={() => {
                      sfx.undo()
                      haptics.undo(reduced)
                      charadesDispatch({ type: 'UNDO' })
                    }}
                    onTimeUp={() => {
                      sfx.buzzer()
                      haptics.buzzer(reduced)
                      charadesDispatch({ type: 'TIME_UP' })
                    }}
                    onTick={(sec) => {
                      sfx.tick(sec)
                      if (sec <= 3) haptics.urgentTick(reduced)
                    }}
                    onToggleMuted={toggleMuted}
                  />
                </motion.div>
              ) : null}
              {charades.phase === 'RECAP' ? (
                <motion.div
                  key={`recap-${charades.turnNumber}`}
                  className="absolute inset-0 pt-[4.75rem]"
                  initial={reduced ? false : { opacity: 0, y: 24 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduced ? undefined : { opacity: 0, x: -24 }}
                  transition={phaseSpring}
                >
                  <RecapScreen
                    state={charades}
                    reduced={reduced}
                    dispatch={charadesDispatch}
                    onTap={() => sfx.tap()}
                    onEndGame={endCharadesGame}
                    onToggleMuted={toggleMuted}
                  />
                </motion.div>
              ) : null}
            </AnimatePresence>
          </motion.div>
        ) : activeTab === 'alphabet' ? (
          <motion.div
            key="tab-alphabet"
            className="absolute inset-0"
            initial={reduced ? false : { opacity: 0, x: tabDirection * 24, scale: 0.99 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={reduced ? undefined : { opacity: 0, x: tabDirection * -18, scale: 0.99 }}
            transition={tabTransition}
          >
            <AnimatePresence mode="wait" initial={false}>
              {alphabet.phase === 'SETUP' ? (
                <motion.div
                  key="alpha-setup"
                  className="absolute inset-0 pt-[4.75rem]"
                  initial={reduced ? false : { opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduced ? undefined : { opacity: 0, scale: 0.97 }}
                  transition={phaseSpring}
                >
                  <AlphabetSetupScreen
                    state={alphabet}
                    muted={charades.muted}
                    partyTeams={partyTeams}
                    reduced={reduced}
                    dispatch={(action) => {
                      sfx.tap()
                      alphabetDispatch(action)
                    }}
                    onRenameTeam={onRenameTeam}
                    onUpdateTeam={onUpdateTeam}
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
                  initial={reduced ? false : { opacity: 0, y: 20, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={reduced ? undefined : { opacity: 0, scale: 1.03 }}
                  transition={phaseSpring}
                >
                  <AlphabetCurtainScreen
                    state={alphabet}
                    muted={charades.muted}
                    reduced={reduced}
                    onPip={(step) => {
                      sfx.pip(step)
                      haptics.countdownTick(reduced)
                    }}
                    onGo={() => {
                      sfx.go()
                      haptics.countdownGo(reduced)
                    }}
                    onReady={() => {
                      alphabetDispatch({ type: 'BEGIN_PLAYING' })
                    }}
                    onEndGame={endAlphabetGame}
                    onToggleMuted={toggleMuted}
                  />
                </motion.div>
              ) : null}
              {alphabet.phase === 'PLAYING' ? (
                <motion.div
                  key={`alpha-play-${alphabet.turnNumber}`}
                  className="absolute inset-0"
                  initial={reduced ? false : { opacity: 0, scale: 0.96 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={reduced ? undefined : { opacity: 0, y: -16 }}
                  transition={phaseSpring}
                >
                  <AlphabetPlayingScreen
                    state={alphabet}
                    muted={charades.muted}
                    reduced={reduced}
                    onResolve={resolveAlphabet}
                    onUndo={() => {
                      sfx.undo()
                      haptics.undo(reduced)
                      alphabetDispatch({ type: 'UNDO' })
                    }}
                    onTimeUp={() => {
                      sfx.buzzer()
                      haptics.buzzer(reduced)
                      alphabetDispatch({ type: 'TIME_UP' })
                    }}
                    onTick={(sec) => {
                      sfx.tick(sec)
                      if (sec <= 3) haptics.urgentTick(reduced)
                    }}
                    onToggleMuted={toggleMuted}
                  />
                </motion.div>
              ) : null}
              {alphabet.phase === 'RECAP' ? (
                <motion.div
                  key={`alpha-recap-${alphabet.turnNumber}`}
                  className="absolute inset-0 pt-[4.75rem]"
                  initial={reduced ? false : { opacity: 0, y: 24 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduced ? undefined : { opacity: 0, x: -24 }}
                  transition={phaseSpring}
                >
                  <AlphabetRecapScreen
                    state={alphabet}
                    muted={charades.muted}
                    reduced={reduced}
                    dispatch={alphabetDispatch}
                    onTap={() => sfx.tap()}
                    onEndGame={endAlphabetGame}
                    onToggleMuted={toggleMuted}
                  />
                </motion.div>
              ) : null}
            </AnimatePresence>
          </motion.div>
        ) : (
          <motion.div
            key="tab-history"
            className="absolute inset-0 pt-[4.75rem]"
            initial={reduced ? false : { opacity: 0, x: tabDirection * 24, scale: 0.99 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={reduced ? undefined : { opacity: 0, x: tabDirection * -18, scale: 0.99 }}
            transition={tabTransition}
          >
            <HistoryScreen
              charades={charades}
              alphabet={alphabet}
              history={history}
              muted={charades.muted}
              reduced={reduced}
              syncStatus={syncStatus}
              syncError={syncError}
              onResumeGame={onChangeTab}
              onDeleteEntry={(id) => {
                sfx.tap()
                removeHistory(id)
              }}
              onToggleMuted={toggleMuted}
            />
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {podiumEntry ? (
          <PodiumCelebration
            entry={podiumEntry}
            reduced={reduced}
            onStep={(rank) => {
              sfx.podiumStep(rank)
              haptics.tap(reduced)
            }}
            onDrumroll={() => sfx.drumroll()}
            onVictory={() => {
              sfx.victoryFanfare()
              haptics.victory(reduced)
            }}
            onPlayAgain={onPlayAgainFromPodium}
            onBackToSetup={onBackToSetupFromPodium}
          />
        ) : null}
      </AnimatePresence>
    </div>
  )
}
