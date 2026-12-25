import { COZY_DARES, RIBBON_FATES, SPICY_DARES } from '../data/giftPrompts.ts'
import { normalizeTeamAvatar } from '../lib/teamAvatars.ts'
import { DEFAULT_TEAM_COLORS, normalizeHexColor } from '../lib/teamTheme.ts'
import type { PartyTeam } from '../types/game.ts'
import type {
  ActiveTwist,
  GiftAction,
  GiftBox,
  GiftDarePrompt,
  GiftGameState,
  GiftPlayer,
  GiftSavedSetup,
  GiftSettings,
  GiftTurnRecord,
  GiftUnwrapContext,
  RibbonFateKind,
} from '../types/gifts.ts'

export const MIN_GIFT_PLAYERS = 2
export const MAX_GIFT_PLAYERS = 20
export const GIFT_SETUP_KEY = 'gift-tree-setup-v1'

export interface GiftEngineCtx {
  rand: () => number
  now: () => number
  id?: () => string
}

const DEFAULT_CTX: GiftEngineCtx = {
  rand: () => Math.random(),
  now: () => Date.now(),
}

export const DEFAULT_GIFT_SETTINGS: GiftSettings = {
  defaultPickerMode: 'spin',
  dareVibe: 'cozy',
  enableDares: true,
  enableKeepOrTrade: true,
  enableRibbonCards: true,
  enableGuessGiver: true,
}

const STARTER_NAMES = ['Player 1', 'Player 2', 'Player 3', 'Player 4'] as const

const PLAYER_PALETTE = [
  '#D43F3A',
  '#4696A9',
  '#F5BD4B',
  '#3E8F5B',
  '#D06735',
  '#8BC0D0',
  '#C83E6B',
  '#6D5BD0',
  '#2A8C82',
  '#E88D2A',
  '#B63530',
  '#F8DC9E',
] as const

function genId(prefix: string, ctx: GiftEngineCtx): string {
  if (ctx.id) return ctx.id()
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`
  }
  return `${prefix}-${Math.floor(ctx.now())}-${Math.floor(ctx.rand() * 1e6)}`
}

function makePlayer(
  id: string,
  name: string,
  color: string,
  avatar?: string,
): GiftPlayer {
  const cleanAvatar = normalizeTeamAvatar(avatar)
  const base: GiftPlayer = {
    id,
    name: name.slice(0, 24),
    color: normalizeHexColor(color) ?? DEFAULT_TEAM_COLORS[0],
    correctGuesses: 0,
    totalGuesses: 0,
    daresCompleted: 0,
    daresSkipped: 0,
    giftsClaimedCount: 0,
  }
  return cleanAvatar ? { ...base, avatar: cleanAvatar } : base
}

function resetPlayerStats(player: GiftPlayer): GiftPlayer {
  const base: GiftPlayer = {
    id: player.id,
    name: player.name,
    color: player.color,
    correctGuesses: 0,
    totalGuesses: 0,
    daresCompleted: 0,
    daresSkipped: 0,
    giftsClaimedCount: 0,
  }
  return player.avatar ? { ...base, avatar: player.avatar } : base
}

function pickRandom<T>(items: readonly T[], rand: () => number): T | null {
  if (items.length === 0) return null
  const idx = Math.floor(Math.max(0, Math.min(0.999999, rand())) * items.length)
  return items[idx] ?? items[0] ?? null
}

function isStarterDefaults(players: readonly GiftPlayer[]): boolean {
  if (players.length !== STARTER_NAMES.length) return false
  return players.every((player, index) => player.name === STARTER_NAMES[index])
}

export function addGiftPlayer(
  players: readonly GiftPlayer[],
  ctx: GiftEngineCtx = DEFAULT_CTX,
): GiftPlayer[] {
  if (players.length >= MAX_GIFT_PLAYERS) return [...players]
  const color = PLAYER_PALETTE[players.length % PLAYER_PALETTE.length] ?? DEFAULT_TEAM_COLORS[0]
  const id = genId('friend', ctx)
  return [...players, makePlayer(id, `Player ${players.length + 1}`, color)]
}

export function removeGiftPlayer(
  players: readonly GiftPlayer[],
  playerId: string,
): GiftPlayer[] {
  if (players.length <= MIN_GIFT_PLAYERS) return [...players]
  return players.filter((player) => player.id !== playerId)
}

export function renameGiftPlayer(
  players: readonly GiftPlayer[],
  playerId: string,
  name: string,
): GiftPlayer[] {
  const trimmed = name.slice(0, 24)
  return players.map((player) =>
    player.id === playerId ? { ...player, name: trimmed } : player,
  )
}

export function updateGiftPlayer(
  players: readonly GiftPlayer[],
  playerId: string,
  patch: { name?: string; color?: string; avatar?: string | null },
): GiftPlayer[] {
  return players.map((player) => {
    if (player.id !== playerId) return player
    const nextName = patch.name !== undefined ? patch.name.slice(0, 24) : player.name
    const nextColor =
      patch.color !== undefined
        ? (normalizeHexColor(patch.color) ?? player.color)
        : player.color
    const nextAvatar =
      patch.avatar === null
        ? undefined
        : patch.avatar !== undefined
          ? normalizeTeamAvatar(patch.avatar)
          : player.avatar
    const updated: GiftPlayer = {
      id: player.id,
      name: nextName,
      color: nextColor,
      correctGuesses: player.correctGuesses,
      totalGuesses: player.totalGuesses,
      daresCompleted: player.daresCompleted,
      daresSkipped: player.daresSkipped,
      giftsClaimedCount: player.giftsClaimedCount,
    }
    return nextAvatar ? { ...updated, avatar: nextAvatar } : updated
  })
}

export function importPartyTeamsAsPlayers(
  existingPlayers: readonly GiftPlayer[],
  partyTeams: readonly PartyTeam[],
  ctx: GiftEngineCtx = DEFAULT_CTX,
): GiftPlayer[] {
  const validTeams = partyTeams.filter((team) => team.name.trim().length > 0)
  if (validTeams.length === 0) return [...existingPlayers]

  const base = isStarterDefaults(existingPlayers) ? [] : [...existingPlayers]
  const seenNames = new Set(base.map((p) => p.name.trim().toLowerCase()))

  for (const team of validTeams) {
    if (base.length >= MAX_GIFT_PLAYERS) break
    const key = team.name.trim().toLowerCase()
    if (seenNames.has(key)) continue
    seenNames.add(key)
    base.push(makePlayer(genId('friend', ctx), team.name.trim(), team.color, team.avatar))
  }

  return base.length >= MIN_GIFT_PLAYERS ? base : [...existingPlayers]
}

export function createGiftGame(saved?: Partial<GiftSavedSetup>): GiftGameState {
  const rawPlayers = saved?.players
  const players: GiftPlayer[] =
    rawPlayers && rawPlayers.length >= MIN_GIFT_PLAYERS
      ? rawPlayers
          .slice(0, MAX_GIFT_PLAYERS)
          .map((p, index) =>
            makePlayer(
              p.id || `friend-${index + 1}`,
              p.name,
              p.color || PLAYER_PALETTE[index % PLAYER_PALETTE.length],
              p.avatar,
            ),
          )
      : STARTER_NAMES.map((name, index) =>
          makePlayer(
            `friend-${index + 1}`,
            name,
            PLAYER_PALETTE[index % PLAYER_PALETTE.length],
          ),
        )

  const settings: GiftSettings = {
    defaultPickerMode:
      saved?.settings?.defaultPickerMode === 'hot-potato' ? 'hot-potato' : 'spin',
    dareVibe: saved?.settings?.dareVibe === 'spicy' ? 'spicy' : 'cozy',
    enableDares: saved?.settings?.enableDares ?? true,
    enableKeepOrTrade: saved?.settings?.enableKeepOrTrade ?? true,
    enableRibbonCards: saved?.settings?.enableRibbonCards ?? true,
    enableGuessGiver: saved?.settings?.enableGuessGiver ?? true,
  }

  return {
    phase: 'SETUP',
    gameId: null,
    startedAt: null,
    roundNumber: 1,
    turnNumber: 1,
    pickerMode: settings.defaultPickerMode,
    settings,
    players,
    gifts: [],
    activePlayerId: null,
    nextPlayerOverrideId: null,
    pendingGiftId: null,
    activeTwist: null,
    lastTwistKind: null,
    usedDareIds: [],
    unwrapContext: null,
    completedTurns: [],
    lastBanner: null,
  }
}

export function toGiftSaved(state: GiftGameState): GiftSavedSetup {
  return {
    players: state.players.map((p) =>
      p.avatar
        ? { id: p.id, name: p.name, color: p.color, avatar: p.avatar }
        : { id: p.id, name: p.name, color: p.color },
    ),
    settings: { ...state.settings },
  }
}

export function loadGiftSaved(): Partial<GiftSavedSetup> | undefined {
  if (typeof localStorage === 'undefined') return undefined
  try {
    const raw = localStorage.getItem(GIFT_SETUP_KEY)
    if (!raw) return undefined
    const parsed = JSON.parse(raw) as Partial<GiftSavedSetup>
    if (!parsed || typeof parsed !== 'object') return undefined
    return parsed
  } catch {
    return undefined
  }
}

export function getWrappedGifts(state: GiftGameState): GiftBox[] {
  return state.gifts.filter((gift) => gift.status === 'wrapped')
}

export function getOpenedGifts(state: GiftGameState): GiftBox[] {
  return state.gifts.filter((gift) => gift.status === 'opened')
}

export function getUnshieldedOpenedGifts(state: GiftGameState): GiftBox[] {
  return state.gifts.filter((gift) => gift.status === 'opened' && !gift.shielded)
}

export function getEligiblePlayers(state: GiftGameState): GiftPlayer[] {
  const claimedUnder = state.players.filter((p) => p.giftsClaimedCount < state.roundNumber)
  const pool = claimedUnder.length > 0 ? claimedUnder : [...state.players]
  const wrapped = getWrappedGifts(state)
  const unshieldedOpened = getUnshieldedOpenedGifts(state)

  if (wrapped.length === 1 && unshieldedOpened.length === 0 && pool.length > 1) {
    const onlyGift = wrapped[0]!
    if (onlyGift.giverId) {
      const nonGivers = pool.filter((p) => p.id !== onlyGift.giverId)
      if (nonGivers.length > 0) return nonGivers
    }
  }
  return pool
}

export function canStartGiftGame(state: GiftGameState): boolean {
  if (state.players.length < MIN_GIFT_PLAYERS) return false
  if (state.players.some((p) => p.name.trim().length === 0)) return false
  if (state.gifts.length < 1) return false
  if (state.gifts.length === 1) {
    const only = state.gifts[0]!
    if (only.giverId && state.players.every((p) => p.id === only.giverId)) return false
  }
  return true
}

export function isOwnGiftTapBlocked(state: GiftGameState, giftId: string): boolean {
  const activeId = state.activePlayerId
  if (!activeId) return false
  const tapped = state.gifts.find((g) => g.id === giftId && g.status === 'wrapped')
  if (!tapped || tapped.giverId !== activeId) return false
  return state.gifts.some(
    (g) => g.status === 'wrapped' && g.id !== giftId && g.giverId !== activeId,
  )
}

export function getSwappableWrappedGifts(
  state: GiftGameState,
  activePlayerId: string,
  pendingGiftId: string,
): GiftBox[] {
  return state.gifts.filter(
    (gift) =>
      gift.status === 'wrapped' &&
      gift.id !== pendingGiftId &&
      gift.giverId !== activePlayerId,
  )
}

export function getStealableOpenedGifts(
  state: GiftGameState,
  activePlayerId: string,
  pendingGiftId: string,
): GiftBox[] {
  const pendingGift = state.gifts.find((g) => g.id === pendingGiftId)
  return state.gifts.filter((gift) => {
    if (gift.status !== 'opened' || gift.shielded) return false
    if (gift.ownerId === activePlayerId) return false
    if (gift.giverId === activePlayerId) return false
    if (pendingGift?.giverId && gift.ownerId === pendingGift.giverId) return false
    return true
  })
}

export function selectDarePrompt(
  vibe: GiftSettings['dareVibe'],
  usedDareIds: readonly string[],
  rand: () => number,
): GiftDarePrompt {
  const pool = vibe === 'spicy' ? SPICY_DARES : COZY_DARES
  const used = new Set(usedDareIds)
  const fresh = pool.filter((item) => !used.has(item.id))
  const source = fresh.length > 0 ? fresh : pool
  return pickRandom(source, rand) ?? pool[0]!
}

function makeRibbonTwist(fate: RibbonFateKind): ActiveTwist {
  const meta = RIBBON_FATES[fate]
  return {
    kind: 'ribbon',
    fate,
    titleEn: meta.titleEn,
    titleVi: meta.titleVi,
    descEn: meta.descEn,
    descVi: meta.descVi,
    resolved: false,
  }
}

export function selectTwistForTurn(
  state: GiftGameState,
  pickedGift: GiftBox,
  ctx: GiftEngineCtx,
): ActiveTwist | null {
  const activeId = state.activePlayerId
  if (!activeId) return null

  if (pickedGift.giverId === activeId) {
    const emergencyOptions = getStealableOpenedGifts(state, activeId, pickedGift.id)
    if (emergencyOptions.length > 0) {
      return { kind: 'emergency-swap', resolved: false }
    }
    return null
  }

  const swappableWrapped = getSwappableWrappedGifts(state, activeId, pickedGift.id)
  const stealableOpened = getStealableOpenedGifts(state, activeId, pickedGift.id)
  const canKeepOrTrade =
    state.settings.enableKeepOrTrade &&
    (swappableWrapped.length > 0 || stealableOpened.length > 0)

  const candidates: Array<'dare' | 'keep-or-trade' | 'ribbon'> = []
  if (state.settings.enableDares) candidates.push('dare')
  if (canKeepOrTrade) candidates.push('keep-or-trade')
  if (state.settings.enableRibbonCards) candidates.push('ribbon')

  if (candidates.length === 0) return null

  const filtered =
    candidates.length >= 2 && state.lastTwistKind
      ? candidates.filter((k) => k !== state.lastTwistKind)
      : candidates

  const chosen = pickRandom(filtered.length > 0 ? filtered : candidates, ctx.rand)
  if (!chosen) return null

  if (chosen === 'dare') {
    const prompt = selectDarePrompt(state.settings.dareVibe, state.usedDareIds, ctx.rand)
    return { kind: 'dare', prompt, status: 'pending' }
  }

  if (chosen === 'keep-or-trade') {
    return { kind: 'keep-or-trade', resolved: false, actionTaken: null }
  }

  const wrappedRemainingAfter = state.gifts.filter(
    (g) => g.status === 'wrapped' && g.id !== pickedGift.id,
  ).length
  const unshieldedOpened = getUnshieldedOpenedGifts(state)

  const fates: RibbonFateKind[] = ['frost-shield', 'golden-peek']
  if (wrappedRemainingAfter >= 1) {
    const remainingPool = getEligiblePlayers({
      ...state,
      gifts: state.gifts.filter((g) => g.id !== pickedGift.id),
      players: state.players.map((p) =>
        p.id === activeId ? { ...p, giftsClaimedCount: p.giftsClaimedCount + 1 } : p,
      ),
    })
    if (remainingPool.length >= 2) {
      fates.push('santas-choice')
    }
  }
  if (unshieldedOpened.length >= 2) {
    fates.push('gift-shuffle', 'pass-circle')
  }

  const chosenFate = pickRandom(fates, ctx.rand) ?? 'frost-shield'
  return makeRibbonTwist(chosenFate)
}

function summarizeTwist(twist: ActiveTwist | null): string {
  if (!twist) return 'Clean unwrap'
  if (twist.kind === 'dare') {
    return twist.status === 'done' ? `Dare done ${twist.prompt.emoji}` : 'Dare skipped'
  }
  if (twist.kind === 'keep-or-trade') {
    if (twist.actionTaken === 'swapped-wrapped') return 'Blind swapped box'
    if (twist.actionTaken === 'stole-opened') return 'Stole opened gift'
    return 'Kept mystery box'
  }
  if (twist.kind === 'emergency-swap') {
    return twist.resolved ? "Santa's Emergency Swap" : 'Opened own gift'
  }
  return twist.titleEn
}

function buildUnwrapContext(
  state: GiftGameState,
  unwrapperId: string,
  stolenByPlayerId: string | null = null,
  stolenGiftId: string | null = null,
): GiftUnwrapContext {
  void state
  return {
    unwrapperId,
    stolenByPlayerId,
    stolenGiftId,
    step: 'ready',
  }
}

export function reduceGiftGame(
  state: GiftGameState,
  action: GiftAction,
  ctx: GiftEngineCtx = DEFAULT_CTX,
): GiftGameState {
  switch (action.type) {
    case 'ADD_PLAYER':
      return { ...state, players: addGiftPlayer(state.players, ctx) }

    case 'REMOVE_PLAYER': {
      if (state.players.length <= MIN_GIFT_PLAYERS) return state
      const players = removeGiftPlayer(state.players, action.playerId)
      const gifts = state.gifts.map((gift) =>
        gift.giverId === action.playerId ? { ...gift, giverId: null } : gift,
      )
      return { ...state, players, gifts }
    }

    case 'RENAME_PLAYER':
      return { ...state, players: renameGiftPlayer(state.players, action.playerId, action.name) }

    case 'UPDATE_PLAYER':
      return {
        ...state,
        players: updateGiftPlayer(state.players, action.playerId, action.patch),
      }

    case 'IMPORT_PARTY_TEAMS':
      return {
        ...state,
        players: importPartyTeamsAsPlayers(state.players, action.teams, ctx),
      }

    case 'ADD_GIFT': {
      const nextNumber =
        state.gifts.reduce((max, gift) => Math.max(max, gift.number), 0) + 1
      const validGiverId =
        action.giverId !== null && state.players.some((p) => p.id === action.giverId)
          ? action.giverId
          : null
      const gift: GiftBox = {
        id: genId('gift', ctx),
        number: nextNumber,
        giverId: validGiverId,
        wrapStyle: action.wrapStyle,
        clue: action.clue.trim().slice(0, 100),
        label: action.label.trim().slice(0, 40),
        revealedContents: '',
        status: 'wrapped',
        ownerId: null,
        shielded: false,
        swapCount: 0,
        guessedGiverId: null,
        guessCorrect: null,
      }
      const cleanPhoto = normalizeTeamAvatar(action.photoUrl)
      if (cleanPhoto) {
        gift.photoUrl = cleanPhoto
      }
      return { ...state, gifts: [...state.gifts, gift] }
    }

    case 'REMOVE_GIFT':
      return {
        ...state,
        gifts: state.gifts.filter((gift) => gift.id !== action.giftId),
      }

    case 'CLEAR_GIFTS':
      return { ...state, gifts: [] }

    case 'SET_SETTINGS': {
      const settings: GiftSettings = { ...state.settings, ...action.patch }
      return {
        ...state,
        settings,
        pickerMode: action.patch.defaultPickerMode ?? state.pickerMode,
      }
    }

    case 'START_GAME': {
      if (!canStartGiftGame(state)) return state
      const now = ctx.now()
      return {
        ...state,
        phase: 'PICK_PLAYER',
        gameId: `gifts-${now}-${Math.floor(ctx.rand() * 10000)}`,
        startedAt: now,
        roundNumber: 1,
        turnNumber: 1,
        pickerMode: state.settings.defaultPickerMode,
        players: state.players.map(resetPlayerStats),
        gifts: state.gifts.map((g) => ({
          ...g,
          revealedContents: '',
          status: 'wrapped',
          ownerId: null,
          shielded: false,
          swapCount: 0,
          guessedGiverId: null,
          guessCorrect: null,
        })),
        activePlayerId: null,
        nextPlayerOverrideId: null,
        pendingGiftId: null,
        activeTwist: null,
        lastTwistKind: null,
        usedDareIds: [],
        unwrapContext: null,
        completedTurns: [],
        lastBanner: null,
      }
    }

    case 'SET_PICKER_MODE':
      return { ...state, pickerMode: action.mode }

    case 'SELECT_ACTIVE_PLAYER': {
      if (state.phase !== 'PICK_PLAYER') return state
      const player = state.players.find((p) => p.id === action.playerId)
      if (!player) return state
      return {
        ...state,
        activePlayerId: player.id,
        nextPlayerOverrideId: null,
        pendingGiftId: null,
        activeTwist: null,
        unwrapContext: null,
        lastBanner: null,
        phase: 'PICK_GIFT',
      }
    }

    case 'TAP_GIFT': {
      if (state.phase !== 'PICK_GIFT' || !state.activePlayerId) return state
      const gift = state.gifts.find((g) => g.id === action.giftId && g.status === 'wrapped')
      if (!gift) return state
      if (isOwnGiftTapBlocked(state, gift.id)) return state

      const twist = selectTwistForTurn(state, gift, ctx)
      const usedDareIds =
        twist?.kind === 'dare'
          ? state.usedDareIds.includes(twist.prompt.id)
            ? state.usedDareIds
            : [...state.usedDareIds, twist.prompt.id]
          : state.usedDareIds

      if (!twist) {
        return {
          ...state,
          pendingGiftId: gift.id,
          activeTwist: null,
          usedDareIds,
          unwrapContext: buildUnwrapContext(state, state.activePlayerId),
          phase: 'UNWRAP',
        }
      }

      return {
        ...state,
        pendingGiftId: gift.id,
        activeTwist: twist,
        lastTwistKind: twist.kind,
        usedDareIds,
        phase: 'TWIST',
      }
    }

    case 'RESOLVE_DARE': {
      if (
        state.phase !== 'TWIST' ||
        state.activeTwist?.kind !== 'dare' ||
        !state.activePlayerId
      ) {
        return state
      }
      const resolvedTwist: ActiveTwist = {
        ...state.activeTwist,
        status: action.status,
      }
      const players = state.players.map((p) =>
        p.id === state.activePlayerId
          ? {
              ...p,
              daresCompleted: p.daresCompleted + (action.status === 'done' ? 1 : 0),
              daresSkipped: p.daresSkipped + (action.status === 'skipped' ? 1 : 0),
            }
          : p,
      )
      return {
        ...state,
        players,
        activeTwist: resolvedTwist,
        unwrapContext: buildUnwrapContext(state, state.activePlayerId),
        phase: 'UNWRAP',
      }
    }

    case 'KEEP_GIFT': {
      if (
        state.phase !== 'TWIST' ||
        state.activeTwist?.kind !== 'keep-or-trade' ||
        !state.activePlayerId
      ) {
        return state
      }
      return {
        ...state,
        activeTwist: { ...state.activeTwist, resolved: true, actionTaken: 'kept' },
        unwrapContext: buildUnwrapContext(state, state.activePlayerId),
        phase: 'UNWRAP',
      }
    }

    case 'SWAP_WRAPPED_GIFT': {
      if (
        state.phase !== 'TWIST' ||
        state.activeTwist?.kind !== 'keep-or-trade' ||
        !state.activePlayerId ||
        !state.pendingGiftId
      ) {
        return state
      }
      const swappable = getSwappableWrappedGifts(
        state,
        state.activePlayerId,
        state.pendingGiftId,
      )
      const target = swappable.find((g) => g.id === action.targetGiftId)
      if (!target) return state

      const oldId = state.pendingGiftId
      const gifts = state.gifts.map((g) =>
        g.id === target.id || g.id === oldId
          ? { ...g, swapCount: g.swapCount + 1 }
          : g,
      )
      return {
        ...state,
        gifts,
        pendingGiftId: target.id,
        activeTwist: {
          ...state.activeTwist,
          resolved: true,
          actionTaken: 'swapped-wrapped',
        },
        lastBanner: `Swapped for mystery Gift #${target.number}!`,
        unwrapContext: buildUnwrapContext(state, state.activePlayerId),
        phase: 'UNWRAP',
      }
    }

    case 'STEAL_OPENED_GIFT': {
      if (
        state.phase !== 'TWIST' ||
        state.activeTwist?.kind !== 'keep-or-trade' ||
        !state.activePlayerId ||
        !state.pendingGiftId
      ) {
        return state
      }
      const stealable = getStealableOpenedGifts(
        state,
        state.activePlayerId,
        state.pendingGiftId,
      )
      const target = stealable.find((g) => g.id === action.targetGiftId)
      if (!target || !target.ownerId) return state

      const victimId = target.ownerId
      const thiefId = state.activePlayerId
      const thiefName = state.players.find((p) => p.id === thiefId)?.name ?? 'Someone'
      const victimName = state.players.find((p) => p.id === victimId)?.name ?? 'a friend'
      const gifts = state.gifts.map((g) =>
        g.id === target.id
          ? { ...g, ownerId: thiefId, swapCount: g.swapCount + 1 }
          : g,
      )

      return {
        ...state,
        gifts,
        activeTwist: {
          ...state.activeTwist,
          resolved: true,
          actionTaken: 'stole-opened',
        },
        lastBanner: `${thiefName} stole Gift #${target.number} from ${victimName}! ${victimName} opens the mystery box.`,
        unwrapContext: buildUnwrapContext(state, victimId, thiefId, target.id),
        phase: 'UNWRAP',
      }
    }

    case 'RESOLVE_RIBBON': {
      if (
        state.phase !== 'TWIST' ||
        state.activeTwist?.kind !== 'ribbon' ||
        !state.activePlayerId ||
        !state.pendingGiftId
      ) {
        return state
      }
      const fate = state.activeTwist.fate
      let gifts = state.gifts
      let nextPlayerOverrideId = state.nextPlayerOverrideId
      let lastBanner: string | null = state.lastBanner

      if (fate === 'frost-shield') {
        gifts = state.gifts.map((g) =>
          g.id === state.pendingGiftId ? { ...g, shielded: true } : g,
        )
        lastBanner = 'Frost Shield active! This gift cannot be stolen or swapped.'
      } else if (fate === 'santas-choice' && action.choice?.action === 'santas-choice') {
        const nextId = action.choice.nextPlayerId
        const picked = state.players.find((p) => p.id === nextId)
        if (picked) {
          nextPlayerOverrideId = picked.id
          lastBanner = `Santa's Choice: ${picked.name} goes next!`
        }
      } else if (fate === 'gift-shuffle' && action.choice?.action === 'gift-shuffle') {
        const { firstGiftId, secondGiftId } = action.choice
        const first = state.gifts.find(
          (g) => g.id === firstGiftId && g.status === 'opened' && !g.shielded,
        )
        const second = state.gifts.find(
          (g) => g.id === secondGiftId && g.status === 'opened' && !g.shielded,
        )
        if (first && second && first.id !== second.id) {
          gifts = state.gifts.map((g) => {
            if (g.id === first.id) {
              return { ...g, ownerId: second.ownerId, swapCount: g.swapCount + 1 }
            }
            if (g.id === second.id) {
              return { ...g, ownerId: first.ownerId, swapCount: g.swapCount + 1 }
            }
            return g
          })
          lastBanner = `Cabin Shuffle! Gifts #${first.number} & #${second.number} swapped owners!`
        }
      } else if (fate === 'pass-circle' && action.choice?.action === 'pass-circle') {
        const unshielded = getUnshieldedOpenedGifts(state)
        if (unshielded.length >= 2) {
          const dir = action.choice.direction
          const owners = unshielded.map((g) => g.ownerId)
          const rotated =
            dir === 'right'
              ? [owners[owners.length - 1]!, ...owners.slice(0, -1)]
              : [...owners.slice(1), owners[0]!]
          const ownerByGift = new Map<string, string | null>()
          unshielded.forEach((g, idx) => {
            ownerByGift.set(g.id, rotated[idx] ?? g.ownerId)
          })
          gifts = state.gifts.map((g) =>
            ownerByGift.has(g.id)
              ? { ...g, ownerId: ownerByGift.get(g.id) ?? g.ownerId, swapCount: g.swapCount + 1 }
              : g,
          )
          lastBanner = `Reindeer Rotate! Unshielded gifts passed ${dir}!`
        }
      } else if (fate === 'golden-peek') {
        lastBanner = 'Ask 1 yes/no question before tearing the paper!'
      }

      return {
        ...state,
        gifts,
        nextPlayerOverrideId,
        lastBanner,
        activeTwist: { ...state.activeTwist, resolved: true },
        unwrapContext: buildUnwrapContext(state, state.activePlayerId),
        phase: 'UNWRAP',
      }
    }

    case 'RESOLVE_EMERGENCY_SWAP': {
      if (
        state.phase !== 'TWIST' ||
        state.activeTwist?.kind !== 'emergency-swap' ||
        !state.activePlayerId ||
        !state.pendingGiftId
      ) {
        return state
      }
      const options = getStealableOpenedGifts(
        state,
        state.activePlayerId,
        state.pendingGiftId,
      )
      const target = options.find((g) => g.id === action.targetGiftId)
      if (!target || !target.ownerId) return state

      const victimId = target.ownerId
      const playerId = state.activePlayerId
      const playerName = state.players.find((p) => p.id === playerId)?.name ?? 'Player'
      const victimName = state.players.find((p) => p.id === victimId)?.name ?? 'Friend'
      const gifts = state.gifts.map((g) =>
        g.id === target.id
          ? { ...g, ownerId: playerId, swapCount: g.swapCount + 1 }
          : g,
      )

      return {
        ...state,
        gifts,
        activeTwist: { kind: 'emergency-swap', resolved: true },
        lastBanner: `Santa's Emergency Swap! ${playerName} traded with ${victimName} (#${target.number}).`,
        unwrapContext: buildUnwrapContext(state, victimId, playerId, target.id),
        phase: 'UNWRAP',
      }
    }

    case 'FORCE_UNWRAP_OWN': {
      if (
        state.phase !== 'TWIST' ||
        state.activeTwist?.kind !== 'emergency-swap' ||
        !state.activePlayerId
      ) {
        return state
      }
      return {
        ...state,
        activeTwist: { kind: 'emergency-swap', resolved: false },
        unwrapContext: buildUnwrapContext(state, state.activePlayerId),
        phase: 'UNWRAP',
      }
    }

    case 'UNWRAP_GIFT': {
      if (state.phase !== 'UNWRAP' || !state.pendingGiftId || !state.unwrapContext) {
        return state
      }
      const gift = state.gifts.find((g) => g.id === state.pendingGiftId)
      if (!gift) return state

      const unwrapperId = state.unwrapContext.unwrapperId
      const claimedIds = new Set<string>([unwrapperId])
      if (state.unwrapContext.stolenByPlayerId) {
        claimedIds.add(state.unwrapContext.stolenByPlayerId)
      }

      const gifts = state.gifts.map((g) =>
        g.id === gift.id
          ? { ...g, status: 'opened' as const, ownerId: unwrapperId }
          : g,
      )

      const players = state.players.map((p) =>
        claimedIds.has(p.id)
          ? { ...p, giftsClaimedCount: p.giftsClaimedCount + 1 }
          : p,
      )

      const canGuess =
        state.settings.enableGuessGiver &&
        gift.giverId !== null &&
        gift.giverId !== unwrapperId &&
        state.players.some((p) => p.id === gift.giverId)

      return {
        ...state,
        gifts,
        players,
        unwrapContext: {
          ...state.unwrapContext,
          step: canGuess ? 'guess' : 'revealed',
        },
      }
    }

    case 'SET_GIFT_CONTENTS': {
      const clean = action.contents.slice(0, 80)
      return {
        ...state,
        gifts: state.gifts.map((g) =>
          g.id === action.giftId ? { ...g, revealedContents: clean } : g,
        ),
      }
    }

    case 'SUBMIT_GIVER_GUESS': {
      if (
        state.phase !== 'UNWRAP' ||
        !state.pendingGiftId ||
        !state.unwrapContext ||
        state.unwrapContext.step !== 'guess'
      ) {
        return state
      }
      const gift = state.gifts.find((g) => g.id === state.pendingGiftId)
      if (!gift) return state

      const isCorrect =
        action.guessedGiverId !== null &&
        gift.giverId !== null &&
        action.guessedGiverId === gift.giverId

      const unwrapperId = state.unwrapContext.unwrapperId
      const gifts = state.gifts.map((g) =>
        g.id === gift.id
          ? {
              ...g,
              guessedGiverId: action.guessedGiverId,
              guessCorrect: action.guessedGiverId !== null ? isCorrect : null,
            }
          : g,
      )

      const players =
        action.guessedGiverId !== null
          ? state.players.map((p) =>
              p.id === unwrapperId
                ? {
                    ...p,
                    totalGuesses: p.totalGuesses + 1,
                    correctGuesses: p.correctGuesses + (isCorrect ? 1 : 0),
                  }
                : p,
            )
          : state.players

      return {
        ...state,
        gifts,
        players,
        unwrapContext: { ...state.unwrapContext, step: 'revealed' },
      }
    }

    case 'ADVANCE_TURN': {
      if (state.phase !== 'UNWRAP' || !state.pendingGiftId || !state.unwrapContext) {
        return state
      }
      const gift = state.gifts.find((g) => g.id === state.pendingGiftId)
      const unwrapper = state.players.find((p) => p.id === state.unwrapContext?.unwrapperId)
      const giver = gift?.giverId
        ? (state.players.find((p) => p.id === gift.giverId) ?? null)
        : null

      const turnRecord: GiftTurnRecord = {
        turnNumber: state.turnNumber,
        roundNumber: state.roundNumber,
        playerId: unwrapper?.id ?? state.activePlayerId ?? 'unknown',
        playerName: unwrapper?.name ?? 'Player',
        playerColor: unwrapper?.color ?? DEFAULT_TEAM_COLORS[0],
        giftId: gift?.id ?? state.pendingGiftId,
        giftNumber: gift?.number ?? 0,
        giverId: gift?.giverId ?? null,
        giverName: giver ? giver.name : 'Santa Bonus',
        twistKind: state.activeTwist?.kind ?? 'none',
        twistSummary: summarizeTwist(state.activeTwist),
        guessedGiverId: gift?.guessedGiverId ?? null,
        guessCorrect: gift?.guessCorrect ?? null,
        revealedContents: gift?.revealedContents.trim() ?? '',
      }

      const completedTurns = [...state.completedTurns, turnRecord]
      const wrappedLeft = getWrappedGifts(state).length
      const everyoneClaimedRound = state.players.every(
        (p) => p.giftsClaimedCount >= state.roundNumber,
      )

      let nextPhase: GiftGameState['phase'] = 'PICK_PLAYER'
      if (wrappedLeft === 0) {
        nextPhase = 'FINALE'
      } else if (everyoneClaimedRound) {
        nextPhase = 'BONUS_PROMPT'
      }

      const overrideValid =
        nextPhase === 'PICK_PLAYER' &&
        state.nextPlayerOverrideId !== null &&
        getEligiblePlayers({ ...state, completedTurns }).some(
          (p) => p.id === state.nextPlayerOverrideId,
        )

      return {
        ...state,
        phase: nextPhase,
        turnNumber: state.turnNumber + 1,
        completedTurns,
        activePlayerId: null,
        pendingGiftId: null,
        activeTwist: null,
        unwrapContext: null,
        nextPlayerOverrideId: overrideValid ? state.nextPlayerOverrideId : null,
        lastBanner: null,
      }
    }

    case 'START_BONUS_ROUND': {
      if (state.phase !== 'BONUS_PROMPT') return state
      return {
        ...state,
        roundNumber: state.roundNumber + 1,
        phase: 'PICK_PLAYER',
        nextPlayerOverrideId: null,
        lastBanner: null,
      }
    }

    case 'FINISH_GAME': {
      if (state.phase === 'SETUP' || state.phase === 'FINALE') return state
      return {
        ...state,
        phase: 'FINALE',
        activePlayerId: null,
        pendingGiftId: null,
        activeTwist: null,
        unwrapContext: null,
      }
    }

    case 'PLAY_AGAIN':
      return {
        ...state,
        phase: 'SETUP',
        gameId: null,
        startedAt: null,
        roundNumber: 1,
        turnNumber: 1,
        players: state.players.map(resetPlayerStats),
        gifts: [],
        activePlayerId: null,
        nextPlayerOverrideId: null,
        pendingGiftId: null,
        activeTwist: null,
        lastTwistKind: null,
        usedDareIds: [],
        unwrapContext: null,
        completedTurns: [],
        lastBanner: null,
      }

    case 'END_GAME':
      return {
        ...state,
        phase: 'SETUP',
        gameId: null,
        startedAt: null,
        roundNumber: 1,
        turnNumber: 1,
        players: state.players.map(resetPlayerStats),
        gifts: state.gifts.map((g) => ({
          ...g,
          revealedContents: '',
          status: 'wrapped',
          ownerId: null,
          shielded: false,
          swapCount: 0,
          guessedGiverId: null,
          guessCorrect: null,
        })),
        activePlayerId: null,
        nextPlayerOverrideId: null,
        pendingGiftId: null,
        activeTwist: null,
        lastTwistKind: null,
        usedDareIds: [],
        unwrapContext: null,
        completedTurns: [],
        lastBanner: null,
      }

    case 'HYDRATE_IN_PROGRESS':
      return action.state

    default:
      return state
  }
}

export interface GiftAwards {
  mindReaders: GiftPlayer[]
  dareChampions: GiftPlayer[]
  mostTradedGift: GiftBox | null
}

export function computeGiftAwards(state: Pick<GiftGameState, 'players' | 'gifts'>): GiftAwards {
  const maxCorrect = Math.max(0, ...state.players.map((p) => p.correctGuesses))
  const mindReaders =
    maxCorrect > 0
      ? state.players.filter((p) => p.correctGuesses === maxCorrect)
      : []

  const maxDares = Math.max(0, ...state.players.map((p) => p.daresCompleted))
  const dareChampions =
    maxDares > 0
      ? state.players.filter((p) => p.daresCompleted === maxDares)
      : []

  const maxSwaps = Math.max(0, ...state.gifts.map((g) => g.swapCount))
  const mostTradedGift =
    maxSwaps > 0
      ? (state.gifts.find((g) => g.swapCount === maxSwaps) ?? null)
      : null

  return { mindReaders, dareChampions, mostTradedGift }
}
