// voice-nav worker: keeps the navigation map current, asks the decision model, performs the move.
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { OrcaWorkerApi } from 'orca/worker'
import { loadCatalog, typingsCandidates, type Catalog } from './catalog.ts'
import { decide, navigate, type DecisionConfig } from './decide.ts'
import { buildMap, DEFAULT_OPTIONS, leaves, staleness, type NavAction, type NavMap } from './map.ts'
import { retriever, type Retriever } from './retrieve.ts'
import { recordUse, USAGE_KEY, type UsageStats } from './usage.ts'
import type { GoResult, MapSummary } from './protocol.ts'
import { cliRunner, orcaVersion, readSnapshot, runtimeEnvironment, type CliRunner } from './snapshot.ts'

const MAP_KEY = 'navmap'
const LAST_KEY = 'lastResult'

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
      await orca.storage.set(MAP_KEY, next as unknown as Parameters<typeof orca.storage.set>[1])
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

async function markDirty(reason: string): Promise<void> {
  if (!map) return
  map.dirty = true
  map.dirtyReason = reason
}

class Blocked extends Error {}

async function perform(a: NavAction): Promise<string> {
  switch (a.type) {
    case 'commands.run':
      await orca.host.call('commands.run', { action: a.action as never })
      return `ran ${a.action}`
    case 'workspace.open':
      if (a.elsewhere) throw new Blocked(`It's on the ${a.server ?? 'other'} server. Orca doesn't let plugins switch servers: switch to ${a.server ?? 'it'} in Orca, then ask again.`)
      return openWorkspace(a.workspaceId)
    case 'terminal.focus': {
      const r = await orca.host.call('terminal.focus', { terminalId: a.terminalId })
      return r.focused ? `focused terminal ${a.terminalId}` : `asked to focus terminal ${a.terminalId} (Orca did not confirm)`
    }
    case 'chat.open':
      // No plugin API or CLI command focuses a chat tab: the nearest is its workspace.
      if (a.elsewhere) throw new Blocked(`It's on the ${a.server ?? 'other'} server. Orca doesn't let plugins switch servers: switch to ${a.server ?? 'it'} in Orca, then ask again.`)
      return openWorkspace(a.workspaceId)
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

async function go(utterance: string, dryRun = false): Promise<GoResult> {
  const { map: m } = await current()
  const cfg = await decisionConfig()
  if (index?.map !== m) index = { map: m, r: retriever(m) }
  const beam = await setting('beamBelow', 0)
  const outcome = await navigate(m, utterance, (req) => decide(cfg, req), cfg, {
    retriever: m.budget && m.budget.retrievalSlots > 0 ? index.r : undefined,
    beamBelow: beam > 0 ? beam : undefined
  })
  const node = outcome.nodeId ? m.nodes[outcome.nodeId] : undefined
  const result: GoResult = { ...outcome, utterance, label: node?.label, dryRun }
  if (node?.action && !dryRun) {
    try {
      result.performed = await perform(node.action)
    } catch (err) {
      if (err instanceof Blocked) result.blocked = err.message
      else {
        result.result = 'error'
        result.error = `navigation failed: ${err instanceof Error ? err.message : String(err)}`
      }
    }
    if (result.performed) await noteUse(node.id)
    if (node.action.type === 'chat.open' && result.performed) result.note = "Opened its workspace. Orca doesn't let plugins bring a chat tab to the front, so pick the chat tab there."
  } else if ((node?.action?.type === 'workspace.open' || node?.action?.type === 'chat.open') && node.action.elsewhere) {
    result.blocked = `It's on the ${node.action.server ?? 'other'} server, not the one on screen.`
  }
  // Orca passes only JSON back to panels: no undefined fields (a "none" has no label or node).
  const clean = JSON.parse(JSON.stringify(result)) as GoResult
  orca.log(`go "${utterance}" -> ${result.result} ${node?.id ?? ''} in ${outcome.steps.length} steps, ${Math.round(outcome.totalMs)} ms${result.error ? `: ${result.error}` : ''}`)
  await orca.storage.set(LAST_KEY, clean as unknown as Parameters<typeof orca.storage.set>[1]).catch(() => undefined)
  orca.panels.post('nav.result', clean)
  return clean
}

function say(r: GoResult): string {
  if (r.result === 'action' && r.blocked) return `Found ${r.label}, but can't go there: ${r.blocked}`
  if (r.result === 'action' && r.note) return `Went to the workspace of ${r.label}: ${r.note}`
  if (r.result === 'action') return `${r.dryRun ? 'Would go to' : 'Went to'} ${r.label} (${r.steps.length} step${r.steps.length === 1 ? '' : 's'}, ${Math.round(r.totalMs)} ms)`
  if (r.result === 'none') return `Nothing in the map matches "${r.utterance}"`
  return `Navigation failed: ${r.error}`
}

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
  orca.commands.register('voice-nav.go', async (args) => {
    const utterance = typeof args === 'string' ? args : typeof (args as { utterance?: unknown })?.utterance === 'string' ? (args as { utterance: string }).utterance : ''
    if (!utterance) return 'Say where to go: open the Voice nav panel, or pass { "utterance": "..." }'
    return say(await go(utterance))
  })

  orca.panels.handle('nav.summary', async () => {
    const { map: m, rebuiltBecause } = await current()
    return summary(m, rebuiltBecause)
  })
  orca.panels.handle('nav.rebuild', async () => summary(await rebuild('asked'), 'asked'))
  orca.panels.handle('nav.map', async () => (await current()).map)
  orca.panels.handle('nav.inputs', async () => {
    await current()
    const snapshot = await readSnapshot(orca, version, (m) => orca.log(m), run)
    return { snapshot, catalog: catalog! }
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
  orca.panels.handle('nav.go', async ({ utterance, dryRun }) => go(utterance, dryRun))

  // Live names go stale when workspaces come and go or focus moves; the next request rebuilds.
  orca.events.on('workspace.created', () => markDirty('workspace created'))
  orca.events.on('workspace.removed', () => markDirty('workspace removed'))
  orca.events.on('workspace.changed', () => markDirty('focus or terminals changed'))

  // Voice hook: a spoken "go to ..." that the voice-chat plugin sends to the chat is navigated
  // here as well. Hooks must answer within 2 s and the decision model may take longer, so the
  // prompt is let through at once with a note, and navigation runs alongside.
  orca.hooks.on('agent.prompt.before', async (event, next) => {
    if (!(await setting('interceptVoice', false))) return next(event)
    const said = stripVoiceNote(event.prompt)
    orca.log(`hook agent.prompt.before (${event.inputKind}): ${said.slice(0, 80)}`)
    if (!NAV_TRIGGER.test(said)) return next(event)
    void go(said).then((r) => {
      if (r.result !== 'action') void orca.host.call('notifications.show', { title: 'Voice nav', body: say(r) }).catch(() => undefined)
    })
    return next({ ...event, prompt: `${event.prompt}\n\n[voice-nav: the Orca app is being navigated for this request by a plugin. Do not navigate yourself; reply with a few words at most.]` })
  })

  void current().then(({ rebuiltBecause }) => rebuiltBecause && orca.log(`map: ${rebuiltBecause}`)).catch((err) => orca.log(`map: ${String(err)}`))
}
