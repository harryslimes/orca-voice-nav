// voice-nav worker: keeps the navigation map current, asks the decision model, performs the move.
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { OrcaWorkerApi } from 'orca/worker'
import { loadCatalog, typingsCandidates, type Catalog } from './catalog.ts'
import { decide, navigate, type DecisionConfig } from './decide.ts'
import type { NavPrompt } from './map.ts'
import { buildMap, DEFAULT_OPTIONS, VIEW_COMMANDS, leaves, staleness, withAnswer, type NavAction, type NavMap, type NavNode } from './map.ts'
import { retriever, type Retriever } from './retrieve.ts'
import { type Alive, BACK_ID, emptyHistory, HISTORY_KEY, liveIds, offerBack, placeOf, record as recordPlace, type Location, type NavHistory, type Place, type PlaceNames, walk } from './history.ts'
import { recordUse, USAGE_KEY, type UsageStats } from './usage.ts'
import type { GoResult, MapSummary, NavReply } from './protocol.ts'
import { toReply } from './reply.ts'
import type { HistoryCommand } from './steps.ts'
import { hasNoChat, openChatMode, type OpenChat } from './open-chat.ts'
import { APP_HISTORY, appHistoryUsable, offerAppBack, type AppHistory, type AppWalk } from './backend.ts'
import { cliRunner, orcaVersion, readSnapshot, runtimeEnvironment, type CliRunner } from './snapshot.ts'
import { CONFIRM_BELOW_DEFAULT, CONFIRM_MS, isOpen, openPending, type Pending } from './confirm.ts'
import { orcaCommandOf, riskOf } from './risk.ts'
import { planTurn, type TurnState } from './turn.ts'
import type { Screen } from './blocks.ts'
import { emptyJournal, isWalk, popUndo, record, RIGHT_TAB, sidebarUndo, topEntry, UNDO_KEY, undoLabel, type Inverse, type Journal, type JournalEntry, type SidebarState } from './undo.ts'

const MAP_KEY = 'navmap'
const LAST_KEY = 'lastResult'
/** The confirmation waiting for a yes or no (confirm.ts), or null. The journal is UNDO_KEY (undo.ts). */
const PENDING_KEY = 'navpending'

let orca: OrcaWorkerApi
let catalog: Catalog | null = null
let version = 'unknown'
let map: NavMap | null = null
let rebuilding: Promise<NavMap> | null = null
let run: CliRunner | undefined
/** The retrieval index of `map`, built on first use. */
let index: { map: NavMap; r: Retriever } | null = null
/** Uses recorded since the map was built: the map is rebuilt with fresh weights every USES_PER_REBUILD. */
let usesSinceBuild = 0
/** What the last plugin command run answered, when it is a sentence to say. */
let commandSaid: string | null = null
const USES_PER_REBUILD = 10

const pluginDir = (() => {
  try {
    return dirname(dirname(fileURLToPath(import.meta.url)))
  } catch {
    return ''
  }
})()

async function setting<T>(key: string, fallback: T): Promise<T> {
  try {
    const v = (await orca.settings.get(key)) as T | undefined
    return v === undefined || v === null || v === '' ? fallback : v
  } catch {
    return fallback
  }
}

function cliPath(configured: string): string {
  if (configured) return configured
  if (process.env.ORCA_CLI_COMMAND) return process.env.ORCA_CLI_COMMAND
  const udp = process.env.ORCA_USER_DATA_PATH
  if (udp && existsSync(join(udp, 'linux-orca-cli-shim', 'orca'))) return join(udp, 'linux-orca-cli-shim', 'orca')
  // Not plain `orca`: on Linux that is often GNOME's screen reader.
  return 'orca-ide'
}

/** The API key: the plugin secret, else an environment variable, else a KEY=value line in a file. */
async function apiKey(): Promise<string | undefined> {
  try {
    const s = await orca.secrets.get('apiKey')
    if (s) return s
  } catch {
    /* no secrets store */
  }
  const name = await setting('apiKeyName', 'LITELLM_MASTER_KEY')
  if (process.env[name]) return process.env[name]
  const file = await setting('apiKeyFile', '')
  if (!file) return undefined
  try {
    const line = readFileSync(file, 'utf8').split('\n').find((l) => l.startsWith(`${name}=`))
    return line?.slice(name.length + 1).trim().replace(/^["']|["']$/g, '') || undefined
  } catch {
    return undefined
  }
}

async function decisionConfig(): Promise<DecisionConfig> {
  let extraBody: Record<string, unknown> | undefined
  try {
    const raw = await setting('decisionExtraBody', '')
    extraBody = raw ? (JSON.parse(raw) as Record<string, unknown>) : undefined
  } catch {
    orca.log('decisionExtraBody is not JSON; ignored')
  }
  return {
    protocol: await setting<'openai-json' | 'jev'>('decisionProtocol', 'openai-json'),
    url: await setting('decisionUrl', 'http://localhost:4000/v1'),
    model: await setting('decisionModel', 'deepseek-v4-flash'),
    apiKey: await apiKey(),
    timeoutMs: await setting('decisionTimeoutMs', 20000),
    extraBody
  }
}

function summary(m: NavMap, rebuiltBecause?: string): MapSummary {
  return { orcaVersion: m.orcaVersion, hostApi: m.hostApi, builtAt: m.builtAt, nodes: Object.keys(m.nodes).length, actions: leaves(m).length, rebuiltBecause, dirty: m.dirty }
}

async function rebuild(reason: string): Promise<NavMap> {
  rebuilding ??= (async () => {
    try {
      catalog = loadCatalog(typingsCandidates(process.env, process.execPath, pluginDir)) ?? catalog
      if (!catalog) throw new Error("can't find Orca's plugin typings to generate the map from")
      const snap = await readSnapshot(orca, version, (m) => orca.log(m), run)
      const slots = await setting('retrievalSlots', -1)
      const next = buildMap(snap, catalog, {
        maxOptions: await setting('maxOptions', DEFAULT_OPTIONS),
        retrievalSlots: slots < 0 ? undefined : slots,
        usage: ((await orca.storage.get(USAGE_KEY).catch(() => null)) as UsageStats | null) ?? null
      })
      usesSinceBuild = 0
      // Plain JSON only: the host rejects the undefined fields a node may carry.
      await orca.storage.set(MAP_KEY, JSON.parse(JSON.stringify(next)) as Parameters<typeof orca.storage.set>[1])
      orca.log(`map rebuilt (${reason}): ${Object.keys(next.nodes).length} nodes, ${leaves(next).length} actions, typings ${catalog.source}`)
      map = next
      return next
    } finally {
      rebuilding = null
    }
  })()
  return rebuilding
}

/** The map to use now: the stored one unless Orca changed or live state moved on. */
async function current(): Promise<{ map: NavMap; rebuiltBecause?: string }> {
  if (!map) map = (await orca.storage.get(MAP_KEY)) as NavMap | null
  const cat = catalog ?? loadCatalog(typingsCandidates(process.env, process.execPath, pluginDir))
  catalog = cat
  const why = staleness(map, { orcaVersion: version, catalogHash: cat?.hash ?? '' })
  if (!why && map) return { map }
  return { map: await rebuild(why ?? 'no map'), rebuiltBecause: why ?? undefined }
}

/** Usage statistics: one more trip to `id`. Every few trips, the next request rebuilds the map with the new weights. */
async function noteUse(id: string): Promise<void> {
  try {
    const stats = recordUse((await orca.storage.get(USAGE_KEY)) as UsageStats | null, id)
    await orca.storage.set(USAGE_KEY, stats as unknown as Parameters<typeof orca.storage.set>[1])
    if (++usesSinceBuild >= USES_PER_REBUILD) await markDirty('usage changed')
  } catch (err) {
    orca.log(`usage not recorded: ${err instanceof Error ? err.message : String(err)}`)
  }
}

/** After live state changes, the map is rebuilt in the background, so a turn finds it ready. */
const REBUILD_AFTER_MS = 300
let rebuildTimer: ReturnType<typeof setTimeout> | null = null

async function markDirty(reason: string): Promise<void> {
  if (!map) return
  map.dirty = true
  map.dirtyReason = reason
  if (rebuildTimer) clearTimeout(rebuildTimer)
  rebuildTimer = setTimeout(() => {
    rebuildTimer = null
    // Also learn now whether the focused chat answers agent.pendingPrompt, so a turn need not wait to find out.
    void pendingAnswer()
    if (!map?.dirty) return
    // A rebuild already running read the state before this change: rebuild again once it is done.
    void (rebuilding ?? Promise.resolve())
      .catch(() => undefined)
      .then(() => (map?.dirty ? rebuild(map.dirtyReason ?? reason) : undefined))
      .catch((err) => orca.log(`map: ${String(err)}`))
  }, REBUILD_AFTER_MS)
}

class Blocked extends Error {}

/** Navigation history updates run one at a time: events and navigations can land together. */
let historyLock: Promise<unknown> = Promise.resolve()
function withHistory<T>(fn: () => Promise<T>): Promise<T> {
  const next = historyLock.then(fn, fn)
  historyLock = next.catch(() => undefined)
  return next
}

async function loadHistory(): Promise<NavHistory> {
  try {
    return ((await orca.storage.get(HISTORY_KEY)) as NavHistory | null) ?? emptyHistory()
  } catch {
    return emptyHistory()
  }
}

async function saveHistory(h: NavHistory): Promise<void> {
  await orca.storage.set(HISTORY_KEY, h as unknown as Parameters<typeof orca.storage.set>[1])
}

/** A workspace's name for people: a generic branch name ("main") gets its project ("alpha (main)"). */
function workspaceLabel(name: string, project: string | null, branch: string | null): string {
  const generic = !name || /^(main|master|develop|trunk)$/i.test(name) || name === branch
  return generic && project ? `${project} (${name || branch})` : name
}

/** The view in front and the Settings page shown (host API 1.11), or null. */
async function readView(): Promise<{ view: string; settingsPage: string | null } | null> {
  if (!orca.host.has('ui.readState')) return null
  const ui = await orca.host.call('ui.readState').catch(() => null)
  return ui ? { view: ui.view, settingsPage: ui.settingsPage } : null
}

/** Where the person is now: the view in front (a Settings page, Tasks, ...), the focused workspace and its active tab. */
async function readLocation(): Promise<Location | null> {
  const [ctx, ui] = await Promise.all([orca.host.call('workspace.readContext').catch(() => null), readView()])
  if (!ctx?.workspaceId) return null
  const tabs = orca.host.has('tabs.list') ? (await orca.host.call('tabs.list', { workspaceId: ctx.workspaceId }).catch(() => ({ tabs: [] }))).tabs : []
  const active = tabs.find((t) => t.active)
  // The workspace's name as the map shows it ("alpha (main)" for a generic branch name), else Orca's display name.
  const row = (await orca.host.call('workspace.list', { includeStatus: false }).catch(() => null))?.workspaces.find((w) => w.id === ctx.workspaceId)
  return {
    workspaceId: ctx.workspaceId,
    workspaceName: row ? workspaceLabel(row.name, row.project ?? null, row.branch) : ctx.displayName,
    ...(active ? { tab: { tabId: active.tabId, kind: active.kind, label: active.label, agentSessionId: active.agentSessionId } } : {}),
    ...(ui ? { view: ui.view, settingsPage: ui.settingsPage } : {})
  }
}

/** A Settings page's or a view's name as the map says it ("Chat UI settings", "Tasks"). */
function placeNames(): PlaceNames {
  const nodes = map?.nodes ?? {}
  return {
    settings: (page) => nodes[`settings:${page}`]?.label ?? (page === 'general' ? 'Settings' : `${page} settings`),
    view: (view) => nodes[`cmd:${VIEW_COMMANDS[view]}`]?.label ?? view
  }
}

/** The location as a place in the history. */
const placeHere = (loc: Location): Place => placeOf(loc, VIEW_COMMANDS, placeNames())

/**
 * Orca sends no event when the view in front changes (Settings opened by a click, a Settings page
 * picked, Tasks opened from the rail): look every UI_POLL_MS, and record a change as a place.
 */
const UI_POLL_MS = 1000
let lastView = ''
async function pollView(): Promise<void> {
  if (appHistoryUsable(orca.host.has)) return
  const ui = await readView()
  if (!ui) return
  const sig = `${ui.view}|${ui.settingsPage ?? ''}`
  if (sig === lastView) return
  lastView = sig
  await recordLocation()
}

/** The location changed (an event, or after a navigation): record it as a place, unless it is where the person already is. */
async function recordLocation(): Promise<void> {
  // The app's own history records the places (feat/plugin-history): the stack below is the fallback only.
  if (appHistoryUsable(orca.host.has)) return
  await withHistory(async () => {
    const loc = await readLocation()
    if (!loc) return
    await saveHistory(recordPlace(await loadHistory(), placeHere(loc), Date.now()))
  }).catch((err) => orca.log(`history not recorded: ${err instanceof Error ? err.message : String(err)}`))
}

/** After a navigation that moved the person: record where they are now (a Settings page and a view included). */
async function noteNav(_node: NavNode): Promise<void> {
  await recordLocation()
}

/** Performs a back move: a place in another workspace is reached by opening that workspace first. */
async function performPlace(place: Place): Promise<string> {
  const here = await readLocation()
  // A place in a workspace, from Settings or another view: opening the workspace brings it to the front.
  const away = here?.view !== undefined && here.view !== 'terminal'
  if (place.ws && place.action.type !== 'workspace.open' && (here?.workspaceId !== place.ws || away)) await perform({ type: 'workspace.open', workspaceId: place.ws })
  return perform(place.action)
}

/**
 * Which stacked places are still there, checked against Orca's own lists now: workspace.list for the
 * workspace, and tabs.list of that workspace for a tab or chat. Settings pages and projects are checked
 * against the map. A place that can't be checked counts as gone.
 */
async function verifiedAlive(map: NavMap, h: NavHistory): Promise<Alive> {
  const mapLive = liveIds(map)
  const rows = await orca.host.call('workspace.list', { includeStatus: false }).catch(() => null)
  if (!rows) return (p) => p.keys.some((k) => mapLive.has(k))
  const wsIds = new Set(rows.workspaces.map((w) => w.id))
  const tabLists = new Map<string, Promise<{ tabId: string; agentSessionId: string | null }[] | null>>()
  const tabsOf = (ws: string) => {
    if (!tabLists.has(ws)) tabLists.set(ws, orca.host.call('tabs.list', { workspaceId: ws }).then((r) => r.tabs, () => null))
    return tabLists.get(ws)!
  }
  const verdict = new Map<string, boolean>()
  for (const p of h.places) {
    const a = p.action
    let ok: boolean
    // A Settings page, a project or a view: there while the map can open it.
    if (!p.ws || a.type === 'settings.open' || a.type === 'project.open') ok = p.keys.some((k) => mapLive.has(k))
    else if (!p.ws || !wsIds.has(p.ws)) ok = false
    else if (a.type === 'workspace.open') ok = true
    else {
      const tabs = await tabsOf(p.ws)
      if (a.type === 'tabs.activate') ok = !!tabs && tabs.some((t) => t.tabId === a.tabId)
      else ok = !!tabs && a.type === 'chat.open' && tabs.some((t) => t.agentSessionId === a.sessionId)
    }
    verdict.set(p.keys[0], ok)
  }
  return (p) => verdict.get(p.keys[0]) ?? false
}

/**
 * Go back or forward, `cmd.steps` places: Orca's own history when the host has it (the arrows' history,
 * backend.ts), else voice-nav's stack (history.ts). Null when there is no place that way.
 */
async function walkHistory(map: NavMap, cmd: HistoryCommand): Promise<{ performed: string; label: string } | null> {
  if (appHistoryUsable(orca.host.has)) return walkAppHistory(cmd)
  return withHistory(async () => {
    const h = await loadHistory()
    const w = walk(h, await verifiedAlive(map, h), Date.now(), cmd.dir, cmd.steps)
    if (!w) return null
    const performed = await performPlace(w.place)
    await saveHistory(w.h)
    return { performed, label: w.place.label }
  })
}

/** navigation.back / navigation.forward: `moved` 0 is nothing that way, not an error. The label is the entry in front now. */
async function walkAppHistory(cmd: HistoryCommand): Promise<{ performed: string; label: string } | null> {
  const method = cmd.dir === 'back' ? APP_HISTORY.back : APP_HISTORY.forward
  const r = (await hostCall(method, { steps: cmd.steps })) as AppWalk
  if (!r.moved) return null
  return { performed: `${method} moved ${r.moved}`, label: r.history.entries[r.history.index]?.label ?? 'the previous place' }
}

/** Orca's app history, read per turn when the host has it (null otherwise: the stack is used). */
async function readAppHistory(): Promise<AppHistory | null> {
  if (!appHistoryUsable(orca.host.has)) return null
  return ((await hostCall(APP_HISTORY.history).catch(() => null)) as AppHistory | null) ?? null
}

/** A host method the typings don't name yet (navigation.*, feat/plugin-history): called by name. */
function hostCall(method: string, params?: unknown): Promise<unknown> {
  return (orca.host.call as unknown as (m: string, p?: unknown) => Promise<unknown>)(method, params)
}

/**
 * A workspace opened with no chat in it (the setting openWithoutChat): "offer" asks "Start a chat there?"
 * (a yes runs it, through the confirmation window), "start" starts one. The default does nothing.
 */
async function afterOpen(workspaceId: string, label: string, mode: OpenChat, now: number): Promise<{ spoken: string; pending?: Pending } | null> {
  if (mode === 'open') return null
  const tabs = await orca.host.call('tabs.list', { workspaceId }).catch(() => null)
  if (!hasNoChat(tabs)) return null
  const launch: NavNode = { id: `new:ws:${workspaceId}`, kind: 'action', label: `New chat in ${label}`, action: { type: 'agent.launch', workspaceId, agent: 'claude' }, source: 'live' }
  if (mode === 'start') {
    await perform(launch.action!)
    return { spoken: `Started a new chat in ${label}` }
  }
  const pending: Pending = { ...openPending(launch, 'safe', 'unsure', now), question: `Start a chat in ${label}?`, done: `Started a new chat in ${label}` }
  return { spoken: `Now in ${label}. Start a chat there?`, pending }
}

/**
 * Runs a palette action. "Close" and "open" check the sidebar first (host API 1.11's ui.readState),
 * so "close the ports panel" leaves it closed when it already is; a plain toggle just toggles.
 */
async function runCommand(action: string, utterance: string): Promise<string> {
  const want = /\b(close|hide|dismiss|shut)\b/i.test(utterance) ? 'close' : /\b(open|show|bring)\b/i.test(utterance) ? 'open' : null
  const tab = RIGHT_TAB[action]
  if (orca.host.has('ui.readState') && (tab || action === 'sidebar.left.toggle' || action === 'sidebar.right.toggle')) {
    const ui = await orca.host.call('ui.readState')
    if (tab) {
      // A tab's own toggle never closes it (Orca shows the tab), so closing is the right sidebar's toggle.
      if (ui.rightSidebarOpen && ui.rightSidebarTab === tab) {
        if (want === 'open') return `already open (${action})`
        await orca.host.call('commands.run', { action: 'sidebar.right.toggle' })
        return `closed the ${tab} sidebar`
      }
      if (want === 'close') return `already closed (${action})`
    } else {
      const open = action === 'sidebar.left.toggle' ? ui.leftSidebarOpen : ui.rightSidebarOpen
      if (want && (want === 'open') === open) return `already ${want === 'open' ? 'open' : 'closed'} (${action})`
    }
  }
  await orca.host.call('commands.run', { action: action as never })
  return `ran ${action}`
}

async function perform(a: NavAction, utterance = ''): Promise<string> {
  switch (a.type) {
    case 'commands.run':
      return runCommand(a.action, utterance)
    case 'commands.execute': {
      const r = (await orca.host.call('commands.execute', { command: a.command })) as { result?: unknown }
      // A plugin command that answers with a sentence ("Speech muted") is what is said back.
      commandSaid = typeof r?.result === 'string' && r.result.length <= 80 ? r.result : null
      return `ran ${a.command}`
    }
    case 'workspace.open':
      if (a.elsewhere) throw new Blocked(`It's on the ${a.server ?? 'other'} server. Orca doesn't let plugins switch servers: switch to ${a.server ?? 'it'} in Orca, then ask again.`)
      return openWorkspace(a.workspaceId)
    case 'terminal.focus': {
      const r = await orca.host.call('terminal.focus', { terminalId: a.terminalId })
      return r.focused ? `focused terminal ${a.terminalId}` : `asked to focus terminal ${a.terminalId} (Orca did not confirm)`
    }
    case 'tabs.activate': {
      await orca.host.call('tabs.activate', { tabId: a.tabId, ...(a.workspaceId ? { workspaceId: a.workspaceId } : {}) })
      return `focused tab ${a.tabId}`
    }
    case 'chat.open':
      if (orca.host.has('agent.open')) {
        await orca.host.call('agent.open', { sessionId: a.sessionId })
        return `opened chat ${a.sessionId}`
      }
      // Stock Orca: no plugin API focuses a chat tab; the nearest is its workspace.
      if (a.elsewhere) throw new Blocked(`It's on the ${a.server ?? 'other'} server. Orca doesn't let plugins switch servers: switch to ${a.server ?? 'it'} in Orca, then ask again.`)
      if (!a.workspaceId) throw new Error('this chat has no workspace')
      return openWorkspace(a.workspaceId)
    case 'agent.launch': {
      const r = await orca.host.call('agent.launch', { workspaceId: a.workspaceId, agent: a.agent })
      return `started ${a.agent} in ${a.workspaceId} (terminal ${r.terminalId})`
    }
    case 'project.open':
      await orca.host.call('project.open', { projectId: a.projectId })
      return `opened project ${a.projectId}`
    case 'settings.open':
      await orca.host.call('settings.open', { page: a.page })
      return `opened settings ${a.page}`
    case 'agent.respond':
      await orca.host.call('agent.respond', { orcaSessionId: a.orcaSessionId, promptId: a.promptId, optionId: a.optionId })
      return `answered ${a.optionId}`
    case 'undo':
      throw new Error('an undo is run by the turn (reverse), not by perform')
  }
}

/**
 * workspace.open knows only the desktop's own host. A workspace of the paired Orca server it
 * shows is refused ("no workspace has this id"); then ask that server through the CLI.
 */
async function openWorkspace(workspaceId: string): Promise<string> {
  try {
    await orca.host.call('workspace.open', { workspaceId })
    return `opened workspace ${workspaceId}`
  } catch (err) {
    const env = runtimeEnvironment()
    if (!env || !run) throw err
    const r = (await run(['worktree', 'activate', '--worktree', `id:${workspaceId}`, '--environment', env], 15000)) as { activated?: boolean; hostWindow?: string }
    return `workspace.open refused (${err instanceof Error ? err.message : String(err)}); CLI activate on ${env}: activated=${r.activated}, hostWindow=${r.hostWindow}`
  }
}

/**
 * How long a turn waits for the focused chat's pending prompt. Orca's agent.pendingPrompt waits up to
 * 5 s for a chat that this desktop has not loaded (a chat on a paired server, read through the local
 * host), and every turn used to wait that long: the turn goes on without the answer leaf instead.
 */
const PENDING_PROMPT_MS = 400
/** For a chat whose pending prompt was not read in time before. */
const PENDING_PROMPT_SLOW_MS = 60
const unloadedChats = new Set<string>()

/** Resolves to `fallback` when `p` takes longer than `ms`; `onLate` says so. */
function within<T>(p: Promise<T>, ms: number, fallback: T, onLate?: () => void): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const late = new Promise<T>((resolve) => {
    timer = setTimeout(() => {
      onLate?.()
      resolve(fallback)
    }, ms)
  })
  return Promise.race([p, late]).finally(() => clearTimeout(timer))
}

/** The approval or question the agent in the focused chat is waiting on, if any (live, per request). */
async function pendingAnswer(): Promise<{ orcaSessionId: string; chat: string; prompt: NavPrompt } | null> {
  if (!orca.host.has('agent.pendingPrompt')) return null
  try {
    const tabs = await orca.host.call('tabs.list')
    const active = tabs.tabs.find((t) => t.active && t.kind === 'chat' && t.agentSessionId)
    if (!active?.agentSessionId) return null
    const id = active.agentSessionId
    const read = orca.host.call('agent.pendingPrompt', { orcaSessionId: id }).then(
      (r) => {
        unloadedChats.delete(id)
        return r
      },
      () => ({ pending: null })
    )
    // A chat that did not answer last time is given a moment only; the read still runs, and a chat
    // that loads answers again.
    const wait = unloadedChats.has(id) ? PENDING_PROMPT_SLOW_MS : PENDING_PROMPT_MS
    const { pending } = await within(read, wait, { pending: null }, () => {
      if (!unloadedChats.has(id)) orca.log(`pending prompt of chat "${active.label}" not read in ${wait} ms (a chat this desktop has not loaded): no answer offered`)
      unloadedChats.add(id)
    })
    return pending ? { orcaSessionId: active.agentSessionId, chat: active.label, prompt: pending } : null
  } catch {
    return null
  }
}

async function readState(): Promise<TurnState> {
  const journal = (await orca.storage.get(UNDO_KEY).catch(() => null)) as Journal | null
  const pending = (await orca.storage.get(PENDING_KEY).catch(() => null)) as Pending | null
  return { journal: journal?.entries ? journal : emptyJournal(), pending: pending ?? null }
}

async function writeState(s: TurnState): Promise<void> {
  await orca.storage.set(UNDO_KEY, plain(s.journal))
  await orca.storage.set(PENDING_KEY, plain(s.pending))
}

/** What is on screen now (blocks.ts): the view and Settings page, the sidebar, the focused workspace and its tabs. */
async function readScreen(): Promise<Screen> {
  const [ui, ctx, tabs] = await Promise.all([
    orca.host.has('ui.readState') ? orca.host.call('ui.readState').catch(() => null) : null,
    orca.host.call('workspace.readContext').catch(() => null),
    orca.host.has('tabs.list') ? orca.host.call('tabs.list').catch(() => null) : null
  ])
  const active = tabs?.tabs.find((t) => t.active)
  return {
    view: ui?.view,
    settingsPage: ui?.settingsPage ?? null,
    leftSidebarOpen: ui?.leftSidebarOpen,
    focusedWorkspaceId: ctx?.workspaceId ?? null,
    tabIds: tabs?.tabs.map((t) => t.tabId),
    activeTabId: active?.tabId ?? null,
    activeSessionId: active?.agentSessionId ?? null
  }
}

/** The blocks 1-3 of the last decision request, so the next one's boundary can cover the visible block when unchanged. */
const wireSeen: { prefix?: string } = {}

/** The sidebars, as ui.readState says them now; null where the host can't say (before host API 1.11). */
async function readSidebar(): Promise<SidebarState | null> {
  if (!orca.host.has('ui.readState')) return null
  try {
    const ui = await orca.host.call('ui.readState')
    return { leftSidebarOpen: ui.leftSidebarOpen, rightSidebarOpen: ui.rightSidebarOpen, rightSidebarTab: ui.rightSidebarTab }
  } catch {
    return null
  }
}

/**
 * Before an undoable command runs: how to reverse it, and what it was. Null when the command is not
 * undoable. A sidebar change keeps the sidebar state from before, so the undo puts back only what
 * the command changed.
 */
async function inverseFor(node: NavNode, a: NavAction): Promise<{ what: string; inverse: Inverse; prior?: SidebarState } | null> {
  const id = orcaCommandOf(a)
  const r = riskOf(a)
  if (id === null || r.risk !== 'undoable') return null
  let what = lowerFirst(node.label)
  if (id === 'tab.close') {
    const tabs = await orca.host.call('tabs.list').catch(() => null)
    const active = tabs?.tabs.find((t) => t.active)
    if (active) what = `close ${active.label}`
  }
  if (r.sidebar) {
    const prior = await readSidebar()
    if (prior) return { what, inverse: { kind: 'sidebar', command: id, prior }, prior }
  }
  const reverse = r.reverse
  // A toggle reverses by running again; a command names its reverse.
  const command = reverse === 'self' || reverse === undefined ? id : reverse.command
  return { what, inverse: { kind: 'command', command } }
}

/** Puts a journaled change back. Returns the commands run (none: it already was as it had been). */
async function reverse(e: JournalEntry): Promise<string[]> {
  const inv = e.inverse
  if (inv.kind === 'command') {
    await orca.host.call('commands.run', { action: inv.command as never })
    return [inv.command]
  }
  const now = await readSidebar()
  const cmds = now ? sidebarUndo(inv.prior, now) : []
  for (const c of cmds) await orca.host.call('commands.run', { action: c as never })
  return cmds
}

async function go(utterance: string, dryRun = false, source = ''): Promise<GoResult> {
  const t0 = Date.now()
  const marks: string[] = []
  const mark = (what: string) => marks.push(`${what} ${Date.now() - t0}`)
  // Everything the decision needs, read at once: each is a host call or two.
  const answerP = pendingAnswer().finally(() => mark('prompt'))
  const stateP = readState().finally(() => mark('state'))
  const screenP = readScreen().finally(() => mark('screen'))
  const [cfg, beam, confirmBelow, sayLanding, openChat, h, { map: base }, screen, appH] = await Promise.all([
    decisionConfig(),
    setting('beamBelow', 0),
    setting('confirmBelow', CONFIRM_BELOW_DEFAULT),
    setting('sayLanding', true),
    setting('openWithoutChat', 'open'),
    loadHistory(),
    current().finally(() => mark('map')),
    screenP,
    readAppHistory()
  ])
  if (index?.map !== base) index = { map: base, r: retriever(base) }
  const [alive, answer, state] = await Promise.all([appH ? null : verifiedAlive(base, h).finally(() => mark('history')), answerP, stateP])
  // Go back: the app's previous entry when the host has its history, else the stack's (history.ts).
  const withBack = appH ? offerAppBack(base, appH) : offerBack(base, h, Date.now(), alive ?? undefined)
  const m = answer ? withAnswer(withBack, answer.chat, answer.orcaSessionId, answer.prompt) : withBack
  const now = Date.now()
  // "Say where I landed" off: a place move says nothing (reply.ts).
  const quiet = !sayLanding
  const said = stripVoiceNote(utterance)
  const plan = await planTurn({
    map: m,
    answer: answer ? { title: answer.prompt.title, chat: answer.chat } : undefined,
    utterance: said,
    now,
    state,
    cfg,
    ask: (req) => decide(cfg, req),
    retriever: m.budget && m.budget.retrievalSlots > 0 ? index.r : undefined,
    beamBelow: beam > 0 ? beam : undefined,
    screen,
    seen: wireSeen,
    confirmBelow,
    dryRun,
    clock: () => Date.now()
  })
  mark('plan')
  let next: TurnState = plan.state
  let result: GoResult

  if (plan.kind === 'none') {
    result = { ...plan.outcome, utterance, dryRun }
  } else if (plan.kind === 'cancel') {
    result = { steps: [], totalMs: 0, result: 'none', utterance, dryRun, cancelled: true }
  } else if (plan.kind === 'confirm') {
    // Asked, not done: the reply reads the question back, and the next turn answers it.
    const p = plan.pending
    const node = m.nodes[p.nodeId]
    result = {
      ...plan.outcome,
      utterance,
      label: node?.label,
      dryRun,
      doneKind: node?.action ? doneKindOf(node.action) : 'place',
      ask: { id: p.id, question: p.question, expiresInMs: CONFIRM_MS }
    }
  } else if (plan.kind === 'choose') {
    // Several places answer to the words: the question, and the names to choose from (shortcut.ts).
    result = { steps: [], totalMs: 0, result: 'none', utterance, dryRun, choose: { question: plan.question, choices: plan.choices } }
  } else if (plan.kind === 'history') {
    // Go back or forward by the words: no model, and nothing is pushed (history.ts).
    result = { steps: [], totalMs: 0, result: 'action', utterance, dryRun, doneKind: 'place', quiet, label: plan.cmd.dir === 'back' ? 'the place before' : 'the place after' }
    if (!plan.dry) {
      try {
        const w = await walkHistory(base, plan.cmd)
        if (!w) {
          result.result = 'none'
          result.spoken = plan.cmd.dir === 'back' ? 'Nothing to go back to' : 'Nothing to go forward to'
        } else {
          result.performed = w.performed
          result.label = w.label
        }
      } catch (err) {
        if (err instanceof Blocked) result.blocked = err.message
        else {
          result.result = 'error'
          result.error = `navigation failed: ${err instanceof Error ? err.message : String(err)}`
        }
      }
    }
  } else if (plan.kind === 'here') {
    // The place asked for is on screen: nothing moves (here.ts).
    result = { ...plan.outcome, utterance, label: plan.node.label, dryRun, doneKind: doneKindOf(plan.node.action!), alreadyThere: true, quiet }
  } else {
    const node = plan.node
    const action = node.action!
    result = {
      ...plan.outcome,
      utterance,
      label: node.label,
      dryRun,
      doneKind: doneKindOf(action),
      quiet
    }
    if (plan.confirmed) result.spoken = plan.confirmed.done
    if (plan.dry) {
      // A dry run says what it would do and changes nothing.
    } else if (node.id === BACK_ID) {
      // The model picked Go back (its option at the root): the same walk as a plain "go back".
      try {
        const back = await walkHistory(base, { dir: 'back', steps: 1 })
        if (!back) {
          result.result = 'none'
          result.spoken = 'Nothing to go back to'
        } else {
          result.performed = back.performed
          result.label = back.label
          // A confirmed Go back: say the place, not the option's "Go back to: ..." label.
          if (plan.confirmed) result.spoken = `Now in ${back.label}`
        }
      } catch (err) {
        if (err instanceof Blocked) result.blocked = err.message
        else {
          result.result = 'error'
          result.error = `navigation failed: ${err instanceof Error ? err.message : String(err)}`
        }
      }
    } else if (action.type === 'undo') {
      const top = topEntry(state.journal)
      if (!top) {
        result.result = 'error'
        result.error = 'nothing to undo'
      } else {
        try {
          const cmds = await reverse(top)
          next = { ...next, journal: popUndo(next.journal, now) }
          result.undone = { what: top.what, walked: isWalk(state.journal, now) }
          result.spoken = cmds.length ? `Undone: ${top.what}` : `Already as it was: ${top.what}`
          result.label = undoLabel(top)
        } catch (err) {
          result.result = 'error'
          result.error = `undo failed: ${err instanceof Error ? err.message : String(err)}`
        }
      }
    } else {
      // Undoable: its inverse is recorded before the command runs.
      const inv = riskOf(action).risk === 'undoable' ? await inverseFor(node, action) : null
      try {
        result.performed = await perform(action, said)
      } catch (err) {
        if (err instanceof Blocked) result.blocked = err.message
        else {
          result.result = 'error'
          result.error = `navigation failed: ${err instanceof Error ? err.message : String(err)}`
        }
      }
      if (result.performed && action.type === 'commands.execute' && commandSaid) result.spoken = commandSaid
      if (result.performed && action.type === 'agent.launch') result.spoken = `Started a new chat in ${node.label.replace(/^New chat in /, '')}`
      if (result.performed) {
        await noteUse(node.id)
        await noteNav(node)
        if (inv) {
          // A sidebar that was already as the command leaves it is no change: nothing to undo.
          const changed = !inv.prior || sidebarUndo(inv.prior, (await readSidebar()) ?? inv.prior).length > 0
          if (changed) next = { ...next, journal: record(next.journal, { id: `u${now}`, what: inv.what, at: now, inverse: inv.inverse }) }
        }
        // A workspace with no chat: just open it (the default), or offer / start a chat (afterOpen).
        if (action.type === 'workspace.open' && !action.elsewhere) {
          const offer = await afterOpen(action.workspaceId, node.label, openChatMode(openChat), now).catch((err) => {
            orca.log(`open without chat: ${err instanceof Error ? err.message : String(err)}`)
            return null
          })
          if (offer) {
            result.spoken = offer.spoken
            if (offer.pending) next = { ...next, pending: offer.pending }
          }
        }
      }
      if (node.action?.type === 'chat.open' && result.performed && !orca.host.has('agent.open')) result.note = "Opened its workspace. Orca doesn't let plugins bring a chat tab to the front, so pick the chat tab there."
    }
    if (!result.performed && !result.blocked && (node.action?.type === 'workspace.open' || node.action?.type === 'chat.open') && node.action.elsewhere) {
      result.blocked = `It's on the ${node.action.server ?? 'other'} server, not the one on screen.`
    }
  }

  mark('act')
  if (!dryRun) await writeState(next).catch((err) => orca.log(`state not saved: ${String(err)}`))
  mark('saved')
  // Orca passes only JSON back to panels: no undefined fields (a "none" has no label or node).
  const clean = JSON.parse(JSON.stringify(result)) as GoResult
  const what = result.ask ? `ask "${result.ask.question}"` : result.cancelled ? 'cancelled' : result.choose ? 'choose' : `${result.result} ${plan.kind === 'act' ? plan.node.id : plan.kind}`
  orca.log(`go "${utterance}"${source ? ` (${source})` : ''} -> ${what} in ${result.steps.length} steps, ${Math.round(result.totalMs)} ms${result.error ? `: ${result.error}` : ''} (ms since asked: ${marks.join(', ')})`)
  await orca.storage.set(LAST_KEY, clean as unknown as Parameters<typeof orca.storage.set>[1]).catch(() => undefined)
  orca.panels.post('nav.result', clean)
  return clean
}

/** Plain JSON only: the host refuses the undefined fields a value may carry. */
const plain = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T

const lowerFirst = (s: string): string => `${s.charAt(0).toLowerCase()}${s.slice(1)}`
/** 'place': the person is now somewhere (a workspace, chat, project); 'action': something was done. */
const doneKindOf = (a: NavAction): 'place' | 'action' =>
  ['workspace.open', 'chat.open', 'tabs.activate', 'project.open', 'settings.open'].includes(a.type) || (a.type === 'commands.run' && a.action === 'app.settings') ? 'place' : 'action'

export { toReply }

// "go to", "open", "switch to", "show me", "take me to", "jump to", optionally after "orca" and the
// voice-chat plugin's bracketed voice note. Kept narrow: anything else is a message to the agent.
const NAV_TRIGGER = /^\s*(?:\[[^\]]*\]\s*)?(?:(?:hey|ok|okay|um+|uh+|so)[,.]?\s+)*(?:orca[,.]?\s+)?(?:(?:can you|could you|please)\s+)?(?:go to|open|switch to|show me|take me to|jump to|navigate to|bring up)\b/i

export function stripVoiceNote(prompt: string): string {
  return prompt.replace(/^\s*\[Voice mode:[^\]]*\]\s*/i, '')
}

export default async function activate(api: OrcaWorkerApi): Promise<void> {
  orca = api
  const cli = cliPath(await setting('cliPath', ''))
  run = cliRunner(cli)
  version = await orcaVersion(cli)
  orca.log(`voice-nav: Orca ${version} (CLI ${cli}), host API ${orca.api.major}.${orca.api.minor}, execPath ${process.execPath}`)

  orca.commands.register('voice-nav.rebuild', async () => {
    const m = await rebuild('asked')
    return `Navigation map rebuilt: ${leaves(m).length} places and actions`
  })
  // Called by voice-chat (commands.execute, callableByPlugins) and by hand: { utterance, source?, dryRun? }.
  orca.commands.register('voice-nav.go', async (args) => {
    const a = (typeof args === 'string' ? { utterance: args } : args ?? {}) as { utterance?: unknown; source?: unknown; dryRun?: unknown }
    const utterance = typeof a.utterance === 'string' ? a.utterance.trim() : ''
    if (!utterance) return { outcome: 'error', said: 'Say where to go', steps: 0, ms: 0 } as NavReply
    return toReply(await go(utterance, a.dryRun === true, typeof a.source === 'string' ? a.source : 'command'))
  })

  // Called by voice-chat once a confirm question has been spoken: { id }. The window for the yes
  // (CONFIRM_MS) starts then, not when the question was decided, which was before it was said.
  orca.commands.register('voice-nav.spoken', async (args) => {
    const id = typeof (args as { id?: unknown } | null)?.id === 'string' ? (args as { id: string }).id : ''
    const state = await readState()
    const p = state.pending
    if (!p || p.id !== id || !isOpen(p, Date.now())) return { open: false }
    await writeState({ ...state, pending: { ...p, expiresAt: Date.now() + CONFIRM_MS } })
    return { open: true, expiresInMs: CONFIRM_MS }
  })

  orca.panels.handle('nav.summary', async () => {
    const { map: m, rebuiltBecause } = await current()
    return plain(summary(m, rebuiltBecause))
  })
  orca.panels.handle('nav.rebuild', async () => summary(await rebuild('asked'), 'asked'))
  orca.panels.handle('nav.map', async () => plain((await current()).map))
  orca.panels.handle('nav.history', async () => plain(await loadHistory()))
  orca.panels.handle('nav.inputs', async () => {
    await current()
    const snapshot = await readSnapshot(orca, version, (m) => orca.log(m), run)
    return plain({ snapshot, catalog: catalog! })
  })
  orca.panels.handle('nav.perform', async ({ nodeId }) => {
    const node = (await current()).map.nodes[nodeId]
    if (!node?.action) throw Object.assign(new Error(`no action node ${nodeId}`), { code: 'invalid_params' })
    const performed = await perform(node.action)
    await noteUse(node.id)
    return { performed }
  })
  orca.panels.handle('nav.configure', async (input) => {
    for (const [k, v] of Object.entries(input)) await orca.settings.set(k, v)
    if ('cliPath' in input) {
      const cli = cliPath(String(input.cliPath))
      run = cliRunner(cli)
      version = await orcaVersion(cli)
    }
    await markDirty('settings changed')
    return { ok: true as const }
  })
  orca.panels.handle('nav.debug', async () => ({
    env: Object.fromEntries(Object.entries(process.env).filter(([k]) => k.startsWith('ORCA') && !/TOKEN|SECRET|KEY|PAIRING/.test(k)).map(([k, v]) => [k, String(v)])),
    execPath: process.execPath
  }))
  // Diagnostic: the view in front and the Settings page, as the history reads them.
  orca.panels.handle('nav.ui', async () => plain((await readView()) ?? { view: 'unknown', settingsPage: null }))
  orca.panels.handle('nav.go', async ({ utterance, dryRun }) => toReply(await go(utterance, dryRun, 'request')))

  // Live names go stale when workspaces come and go or focus moves; the next request rebuilds.
  orca.events.on('workspace.created', () => markDirty('workspace created'))
  orca.events.on('workspace.removed', () => markDirty('workspace removed'))
  orca.events.on('workspace.changed', () => {
    void markDirty('focus or terminals changed')
    void recordLocation()
  })
  // A tab opened, closed or moved changes the focused workspace's leaves (host API 1.11).
  orca.events.on('tab.changed', () => {
    void markDirty('tabs changed')
    void recordLocation()
  })

  // Voice hook: a spoken "go to ..." that the voice-chat plugin sends to the chat is navigated
  // here as well. Hooks must answer within 2 s and the decision model may take longer, so the
  // prompt is let through at once with a note, and navigation runs alongside.
  orca.hooks.on('agent.prompt.before', async (event, next) => {
    if (!(await setting('interceptVoice', false))) return next(event)
    const said = stripVoiceNote(event.prompt)
    orca.log(`hook agent.prompt.before (${event.inputKind}): ${said.slice(0, 80)}`)
    if (!NAV_TRIGGER.test(said)) return next(event)
    void go(said, false, 'voice-chat hook').then((r) => {
      if (r.result !== 'action' || r.ask) void orca.host.call('notifications.show', { title: 'Voice nav', body: toReply(r).said }).catch(() => undefined)
    })
    return next({ ...event, prompt: `${event.prompt}\n\n[voice-nav: the Orca app is being navigated for this request by a plugin. Do not navigate yourself; reply with a few words at most.]` })
  })

  // Where the person starts is the first place to go back from.
  void recordLocation()
  setInterval(() => void pollView().catch(() => undefined), UI_POLL_MS)
  void pendingAnswer()
  void current().then(({ rebuiltBecause }) => rebuiltBecause && orca.log(`map: ${rebuiltBecause}`)).catch((err) => orca.log(`map: ${String(err)}`))
}
