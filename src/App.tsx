import { useEffect, useMemo, useRef, useState } from 'react'
import { Analytics } from '@vercel/analytics/react'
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
import { GiftBonusPromptScreen } from './components/gifts/GiftBonusPromptScreen.tsx'
import { GiftFinaleScreen } from './components/gifts/GiftFinaleScreen.tsx'
import { GiftPlayerPickerScreen } from './components/gifts/GiftPlayerPickerScreen.tsx'
import { GiftSetupScreen } from './components/gifts/GiftSetupScreen.tsx'
import { GiftTreeScreen } from './components/gifts/GiftTreeScreen.tsx'
import { GiftTwistScreen } from './components/gifts/GiftTwistScreen.tsx'
import { GiftUnwrapScreen } from './components/gifts/GiftUnwrapScreen.tsx'
import { ALPHABET_WORDS } from './data/alphabetWords.ts'
import { completingSweep } from './hooks/alphabetEngine.ts'
import {
  addPartyTeam,
  removePartyTeam,
  renamePartyTeam,
  reorderPartyTeams,
  updatePartyTeam,
} from './hooks/gameEngine.ts'
import { useAlphabetEngine } from './hooks/useAlphabetEngine.ts'
import { useFirestoreSync } from './hooks/useFirestoreSync.ts'
import { useGameEngine } from './hooks/useGameEngine.ts'
import { useGiftEngine } from './hooks/useGiftEngine.ts'
import { useReducedMotion } from './hooks/useReducedMotion.ts'
import { useSoundEffects } from './hooks/useSoundEffects.ts'
import { useWakeLock } from './hooks/useWakeLock.ts'
import { useWordLibrary } from './hooks/useWordLibrary.ts'
import { streakPointsFor } from './lib/fireStreakConfig.ts'
import {
  finalizeAlphabetHistory,
  finalizeCharadesHistory,
  finalizeGiftHistory,
  hydrateAlphabetInProgress,
  hydrateCharadesInProgress,
  serializeAlphabetInProgress,
  serializeCharadesInProgress,
} from './lib/gameStoreModel.ts'
import { triggerClearFx, triggerConfettiBurst, triggerRoundBurst } from './lib/fxSignals.ts'
import { haptics } from './lib/haptics.ts'
import type { Outcome, PartyTeam } from './types/game.ts'
import type { GameHistoryEntry, GameType } from './types/storage.ts'

const TAB_ORDER: Record<GameTab, number> = {
  charades: 0,
  alphabet: 1,
  gifts: 2,
  history: 3,
}

export default function App() {
  const reduced = useReducedMotion()
  const wordLibrary = useWordLibrary()
  const { state: charades, dispatch: charadesDispatch } = useGameEngine(
    wordLibrary.packs,
    wordLibrary.getPacks,
  )
  const { state: alphabet, dispatch: alphabetDispatch } = useAlphabetEngine()
  const { state: gifts, dispatch: giftsDispatch } = useGiftEngine()
  const [selectedTab, setSelectedTab] = useState<GameTab>('charades')
  const [tabDirection, setTabDirection] = useState<1 | -1>(1)
  const [podiumEntry, setPodiumEntry] = useState<GameHistoryEntry | null>(null)
  const prevTabRef = useRef<GameTab>(selectedTab)
  const recordedGiftGameIdRef = useRef<string | null>(null)

  const {
    history,
    syncStatus,
    syncError,
    pausedGames,
    clearPausedGame,
    recordHistory,
    removeHistory,
    clearInProgress,
  } = useFirestoreSync({
    charades,
    charadesDispatch,
    alphabet,
    alphabetDispatch,
    gifts,
    giftsDispatch,
    packs: wordLibrary.packs,
    globalPacks: wordLibrary.globalPacks,
    onHydrateGlobalPacks: wordLibrary.hydrateGlobalPacks,
  })

  const activeTab: GameTab = selectedTab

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
        : activeTab === 'gifts'
          ? gifts.phase
          : 'SETUP'
  const showTabs =
    !podiumEntry &&
    (activeTab === 'history' ||
      activePhase === 'SETUP' ||
      activePhase === 'RECAP' ||
      activePhase === 'FINALE' ||
      activePhase === 'BONUS_PROMPT')
  const isPlaying =
    !podiumEntry &&
    ((activeTab !== 'history' && activeTab !== 'gifts' && activePhase === 'PLAYING') ||
      (activeTab === 'gifts' && activePhase !== 'SETUP' && activePhase !== 'FINALE'))
  const liveStreak =
    activeTab === 'charades' ? charades.streak : activeTab === 'alphabet' ? alphabet.streak : 0
  const fxClearKey = podiumEntry
    ? `podium-${podiumEntry.id}`
    : `${activeTab}-${activePhase}`

  useWakeLock(isPlaying)

  // Save Gift Tree exchange to History & clear in-progress doc once FINALE is reached
  useEffect(() => {
    if (gifts.phase !== 'FINALE') {
      if (gifts.phase === 'SETUP') {
        recordedGiftGameIdRef.current = null
      }
      return
    }
    const key = gifts.gameId ?? `gifts-${gifts.startedAt ?? 0}`
    if (recordedGiftGameIdRef.current === key) return
    const entry = finalizeGiftHistory(gifts)
    if (entry) {
      recordedGiftGameIdRef.current = key
      recordHistory(entry)
    }
    clearInProgress('gifts')
  }, [clearInProgress, gifts, recordHistory])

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
    setSelectedTab(tab)
  }

  const onResumeGame = (gameType: GameType) => {
    if (gameType === 'charades') {
      if (charades.phase === 'SETUP' && pausedGames.charades) {
        const serialized = serializeCharadesInProgress(pausedGames.charades)
        const resumed =
          (serialized
            ? hydrateCharadesInProgress(serialized, wordLibrary.packs, charades.muted)
            : null) ?? pausedGames.charades
        charadesDispatch({ type: 'HYDRATE_IN_PROGRESS', state: resumed })
        clearPausedGame('charades')
      }
      onChangeTab('charades')
      return
    }
    if (gameType === 'alphabet') {
      if (alphabet.phase === 'SETUP' && pausedGames.alphabet) {
        const serialized = serializeAlphabetInProgress(pausedGames.alphabet)
        const resumed =
          (serialized ? hydrateAlphabetInProgress(serialized, ALPHABET_WORDS) : null) ??
          pausedGames.alphabet
        alphabetDispatch({ type: 'HYDRATE_IN_PROGRESS', state: resumed })
        clearPausedGame('alphabet')
      }
      onChangeTab('alphabet')
      return
    }
    if ((gifts.phase === 'SETUP' || gifts.phase === 'FINALE') && pausedGames.gifts) {
      giftsDispatch({ type: 'HYDRATE_IN_PROGRESS', state: pausedGames.gifts })
      clearPausedGame('gifts')
    }
    onChangeTab('gifts')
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

  const onReorderTeams = (fromIndex: number, toIndex: number) => {
    const next = reorderPartyTeams(partyTeams, fromIndex, toIndex)
    if (next === partyTeams) return
    sfx.tap()
    haptics.tap(reduced)
    syncParty(next)
  }

  const toggleMuted = () => {
    sfx.unlock()
    charadesDispatch({ type: 'SET_MUTED', muted: !charades.muted })
  }

  const onBetTick = () => {
    sfx.wheelTick()
  }

  const onBetRevealLock = () => {
    sfx.betOffer()
  }

  const onBetAcceptFx = () => {
    sfx.betAccept()
    haptics.betAccept(reduced)
    triggerRoundBurst('BET_ACCEPT', 0, 0)
  }

  const onBetGoalReached = () => {
    sfx.betGoalHit()
    haptics.betLocked(reduced)
    triggerRoundBurst('BET_LOCKED', 0, 0)
  }

  const onBetSettleFx = (won: boolean) => {
    if (won) {
      sfx.betWinFanfare()
      haptics.victory(reduced)
      triggerRoundBurst('BET_WIN', 0, 0)
      triggerConfettiBurst(['#F5BD4B', '#4EB374', '#F8F5EC', '#E2854E'])
    } else {
      sfx.betLoseSting()
      haptics.betLose(reduced)
      triggerRoundBurst('BET_LOSE', 0, 0)
    }
  }

  const onSideRequestTick = (sec: number) => {
    sfx.tick(sec)
    if (sec <= 3) haptics.urgentTick(reduced)
  }

  const onSideRequestTimerDone = () => {
    sfx.hotPotatoBell()
    haptics.victory(reduced)
  }

  const completeSideRequestFx = (succeeded: boolean) => {
    if (succeeded) {
      sfx.playSweepFanfare()
      haptics.victory(reduced)
      triggerConfettiBurst(['#F5BD4B', '#4EB374', '#F8F5EC', '#E2854E'])
    } else {
      sfx.whoosh()
      haptics.pass(reduced)
    }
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
      <Analytics />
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
              gifts: gifts.phase !== 'SETUP' && gifts.phase !== 'FINALE',
              history: Boolean(
                (charades.phase === 'SETUP' && pausedGames.charades) ||
                  (alphabet.phase === 'SETUP' && pausedGames.alphabet) ||
                  ((gifts.phase === 'SETUP' || gifts.phase === 'FINALE') && pausedGames.gifts),
              ),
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
                    wordLibrary={wordLibrary}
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
                    onReorderTeams={onReorderTeams}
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
                    onDecideBet={(accept) => {
                      if (!accept) sfx.tap()
                      charadesDispatch({ type: 'DECIDE_BET', accept })
                    }}
                    onBetTick={onBetTick}
                    onBetRevealLock={onBetRevealLock}
                    onBetAcceptFx={onBetAcceptFx}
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
                    packs={wordLibrary.packs}
                    reduced={reduced}
                    onResolve={resolveCharades}
                    onUndo={() => {
                      sfx.undo()
                      haptics.undo(reduced)
                      charadesDispatch({ type: 'UNDO' })
                    }}
                    onSkipTurn={() => {
                      sfx.tap()
                      haptics.tap(reduced)
                      charadesDispatch({ type: 'SKIP_TURN' })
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
                    onBetGoalReached={onBetGoalReached}
                    onTriggerSideRequest={(remainingMs) => {
                      sfx.betOffer()
                      haptics.tap(reduced)
                      charadesDispatch({ type: 'TRIGGER_SIDE_REQUEST', remainingMs })
                    }}
                    onAcceptSideRequest={() => {
                      sfx.go()
                      haptics.countdownGo(reduced)
                      charadesDispatch({ type: 'ACCEPT_SIDE_REQUEST' })
                    }}
                    onRefuseSideRequest={() => {
                      sfx.tap()
                      haptics.tap(reduced)
                      charadesDispatch({ type: 'REFUSE_SIDE_REQUEST' })
                    }}
                    onStartSideRequestTimer={() => {
                      sfx.tap()
                      haptics.tap(reduced)
                      charadesDispatch({ type: 'START_SIDE_REQUEST_TIMER' })
                    }}
                    onResetSideRequestTimer={() => {
                      sfx.tap()
                      haptics.tap(reduced)
                      charadesDispatch({ type: 'RESET_SIDE_REQUEST_TIMER' })
                    }}
                    onCompleteSideRequest={(succeeded) => {
                      completeSideRequestFx(succeeded)
                      charadesDispatch({ type: 'COMPLETE_SIDE_REQUEST', succeeded })
                    }}
                    onSideRequestTick={onSideRequestTick}
                    onSideRequestTimerDone={onSideRequestTimerDone}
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
                    onBetSettleFx={onBetSettleFx}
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
                    onReorderTeams={onReorderTeams}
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
                    onDecideBet={(accept) => {
                      if (!accept) sfx.tap()
                      alphabetDispatch({ type: 'DECIDE_BET', accept })
                    }}
                    onBetTick={onBetTick}
                    onBetRevealLock={onBetRevealLock}
                    onBetAcceptFx={onBetAcceptFx}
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
                    onSkipTurn={() => {
                      sfx.tap()
                      haptics.tap(reduced)
                      alphabetDispatch({ type: 'SKIP_TURN' })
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
                    onBetGoalReached={onBetGoalReached}
                    onTriggerSideRequest={(remainingMs) => {
                      sfx.betOffer()
                      haptics.tap(reduced)
                      alphabetDispatch({ type: 'TRIGGER_SIDE_REQUEST', remainingMs })
                    }}
                    onAcceptSideRequest={() => {
                      sfx.go()
                      haptics.countdownGo(reduced)
                      alphabetDispatch({ type: 'ACCEPT_SIDE_REQUEST' })
                    }}
                    onRefuseSideRequest={() => {
                      sfx.tap()
                      haptics.tap(reduced)
                      alphabetDispatch({ type: 'REFUSE_SIDE_REQUEST' })
                    }}
                    onStartSideRequestTimer={() => {
                      sfx.tap()
                      haptics.tap(reduced)
                      alphabetDispatch({ type: 'START_SIDE_REQUEST_TIMER' })
                    }}
                    onResetSideRequestTimer={() => {
                      sfx.tap()
                      haptics.tap(reduced)
                      alphabetDispatch({ type: 'RESET_SIDE_REQUEST_TIMER' })
                    }}
                    onCompleteSideRequest={(succeeded) => {
                      completeSideRequestFx(succeeded)
                      alphabetDispatch({ type: 'COMPLETE_SIDE_REQUEST', succeeded })
                    }}
                    onSideRequestTick={onSideRequestTick}
                    onSideRequestTimerDone={onSideRequestTimerDone}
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
                    onBetSettleFx={onBetSettleFx}
                  />
                </motion.div>
              ) : null}
            </AnimatePresence>
          </motion.div>
        ) : activeTab === 'gifts' ? (
          <motion.div
            key="tab-gifts"
            className="absolute inset-0"
            initial={reduced ? false : { opacity: 0, x: tabDirection * 24, scale: 0.99 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={reduced ? undefined : { opacity: 0, x: tabDirection * -18, scale: 0.99 }}
            transition={tabTransition}
          >
            <AnimatePresence mode="wait" initial={false}>
              {gifts.phase === 'SETUP' ? (
                <motion.div
                  key="gifts-setup"
                  className="absolute inset-0 pt-[4.75rem]"
                  initial={reduced ? false : { opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduced ? undefined : { opacity: 0, scale: 0.97 }}
                  transition={phaseSpring}
                >
                  <GiftSetupScreen
                    state={gifts}
                    partyTeams={partyTeams}
                    muted={charades.muted}
                    reduced={reduced}
                    dispatch={giftsDispatch}
                    onTap={() => {
                      sfx.unlock()
                      sfx.tap()
                      haptics.tap(reduced)
                    }}
                    onToggleMuted={toggleMuted}
                  />
                </motion.div>
              ) : null}
              {gifts.phase === 'PICK_PLAYER' ? (
                <motion.div
                  key={`gifts-pick-player-${gifts.turnNumber}`}
                  className="absolute inset-0"
                  initial={reduced ? false : { opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduced ? undefined : { opacity: 0, scale: 0.98 }}
                  transition={phaseSpring}
                >
                  <GiftPlayerPickerScreen
                    state={gifts}
                    muted={charades.muted}
                    reduced={reduced}
                    onSetMode={(mode) => {
                      sfx.tap()
                      giftsDispatch({ type: 'SET_PICKER_MODE', mode })
                    }}
                    onSelectPlayer={(playerId) => {
                      sfx.go()
                      haptics.countdownGo(reduced)
                      giftsDispatch({ type: 'SELECT_ACTIVE_PLAYER', playerId })
                    }}
                    onEndEarly={() => {
                      sfx.tap()
                      if (gifts.completedTurns.length > 0) {
                        giftsDispatch({ type: 'FINISH_GAME' })
                      } else {
                        clearInProgress('gifts')
                        giftsDispatch({ type: 'END_GAME' })
                      }
                    }}
                    onWheelTick={() => sfx.wheelTick()}
                    onPotatoTick={(urgent) => {
                      sfx.tick(urgent ? 2 : 10)
                      if (urgent) haptics.urgentTick(reduced)
                    }}
                    onPotatoBell={() => {
                      sfx.hotPotatoBell()
                      haptics.victory(reduced)
                    }}
                    onToggleMuted={toggleMuted}
                  />
                </motion.div>
              ) : null}
              {gifts.phase === 'PICK_GIFT' ? (
                <motion.div
                  key={`gifts-pick-gift-${gifts.turnNumber}`}
                  className="absolute inset-0"
                  initial={reduced ? false : { opacity: 0, y: 18 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduced ? undefined : { opacity: 0, scale: 0.98 }}
                  transition={phaseSpring}
                >
                  <GiftTreeScreen
                    state={gifts}
                    muted={charades.muted}
                    reduced={reduced}
                    onTapGift={(giftId) => {
                      sfx.chime(2)
                      haptics.streakHit(2, reduced)
                      giftsDispatch({ type: 'TAP_GIFT', giftId })
                    }}
                    onBlockedOwnGift={() => {
                      sfx.foul()
                      haptics.foul(reduced)
                    }}
                    onEndEarly={() => {
                      sfx.tap()
                      if (gifts.completedTurns.length > 0) {
                        giftsDispatch({ type: 'FINISH_GAME' })
                      } else {
                        clearInProgress('gifts')
                        giftsDispatch({ type: 'END_GAME' })
                      }
                    }}
                    onToggleMuted={toggleMuted}
                  />
                </motion.div>
              ) : null}
              {gifts.phase === 'TWIST' ? (
                <motion.div
                  key={`gifts-twist-${gifts.turnNumber}`}
                  className="absolute inset-0"
                  initial={reduced ? false : { opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={reduced ? undefined : { opacity: 0, y: -14 }}
                  transition={phaseSpring}
                >
                  <GiftTwistScreen
                    state={gifts}
                    muted={charades.muted}
                    reduced={reduced}
                    dispatch={giftsDispatch}
                    onTap={() => {
                      sfx.tap()
                      haptics.tap(reduced)
                    }}
                    onSwap={() => {
                      sfx.swapWhoosh()
                      haptics.pass(reduced)
                    }}
                    onChime={() => {
                      sfx.chime(4)
                      haptics.streakHit(4, reduced)
                    }}
                    onTick={() => sfx.tick(6)}
                    onToggleMuted={toggleMuted}
                  />
                </motion.div>
              ) : null}
              {gifts.phase === 'UNWRAP' ? (
                <motion.div
                  key={`gifts-unwrap-${gifts.turnNumber}`}
                  className="absolute inset-0"
                  initial={reduced ? false : { opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={reduced ? undefined : { opacity: 0, y: -16 }}
                  transition={phaseSpring}
                >
                  <GiftUnwrapScreen
                    state={gifts}
                    muted={charades.muted}
                    reduced={reduced}
                    dispatch={giftsDispatch}
                    onUnwrapSfx={() => {
                      sfx.unwrapSparkle()
                      haptics.victory(reduced)
                    }}
                    onCorrectGuess={() => {
                      sfx.playSweepFanfare()
                      haptics.streakHit(5, reduced)
                    }}
                    onWrongGuess={() => {
                      sfx.whoosh()
                      haptics.pass(reduced)
                    }}
                    onTap={() => {
                      sfx.tap()
                      haptics.tap(reduced)
                    }}
                    onToggleMuted={toggleMuted}
                  />
                </motion.div>
              ) : null}
              {gifts.phase === 'BONUS_PROMPT' ? (
                <motion.div
                  key="gifts-bonus"
                  className="absolute inset-0 pt-[4.75rem]"
                  initial={reduced ? false : { opacity: 0, scale: 0.94 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={reduced ? undefined : { opacity: 0, scale: 0.97 }}
                  transition={phaseSpring}
                >
                  <GiftBonusPromptScreen
                    state={gifts}
                    reduced={reduced}
                    onBonusRound={() => {
                      sfx.go()
                      haptics.countdownGo(reduced)
                      giftsDispatch({ type: 'START_BONUS_ROUND' })
                    }}
                    onFinish={() => {
                      sfx.tap()
                      giftsDispatch({ type: 'FINISH_GAME' })
                    }}
                  />
                </motion.div>
              ) : null}
              {gifts.phase === 'FINALE' ? (
                <motion.div
                  key="gifts-finale"
                  className="absolute inset-0 pt-[4.75rem]"
                  initial={reduced ? false : { opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduced ? undefined : { opacity: 0, scale: 0.97 }}
                  transition={phaseSpring}
                >
                  <GiftFinaleScreen
                    state={gifts}
                    reduced={reduced}
                    onVictory={() => {
                      sfx.victoryFanfare()
                      haptics.victory(reduced)
                    }}
                    onPlayAgain={() => {
                      sfx.tap()
                      triggerClearFx()
                      clearInProgress('gifts')
                      giftsDispatch({ type: 'PLAY_AGAIN' })
                    }}
                    onBackToSetup={() => {
                      sfx.tap()
                      triggerClearFx()
                      clearInProgress('gifts')
                      giftsDispatch({ type: 'END_GAME' })
                    }}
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
              gifts={gifts}
              pausedGames={pausedGames}
              history={history}
              muted={charades.muted}
              reduced={reduced}
              syncStatus={syncStatus}
              syncError={syncError}
              onResumeGame={onResumeGame}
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
