// The panel <-> worker contract (and what `orca plugin dev request` can call).
import type { Catalog } from './catalog.ts'
import type { NavMap, Snapshot } from './map.ts'
import type { NavHistory } from './history.ts'
import type { Outcome } from './decide.ts'

/** `blocked`: the model found it, but Orca won't let a plugin go there (e.g. another server). */
export type GoResult = Outcome & { utterance: string; label?: string; performed?: string; blocked?: string; /** Got close, not all the way (e.g. a chat's workspace, not the chat tab). */ note?: string; dryRun?: boolean; /** 'place': the person is now somewhere; 'action': something was done (a toggle, a setting, an answer). */ doneKind?: 'place' | 'action' }
/**
 * What `voice-nav.go` and `nav.go` return (VN-1): the outcome, a sentence to speak, the target,
 * the decision steps and the time. Also carries the legacy fields (result, label, blocked, note, error).
 */
export type NavReply = {
  outcome: 'went' | 'none' | 'blocked' | 'error'
  said: string
  target?: { id: string; label: string }
  steps: number
  ms: number
  result?: GoResult['result']
  label?: string
  blocked?: string
  note?: string
  error?: string
}
export type MapSummary = { orcaVersion: string; hostApi: string; builtAt: number; nodes: number; actions: number; rebuiltBecause?: string; dirty: boolean }

declare module 'orca' {
  interface PluginRequests {
    'nav.summary': { output: MapSummary }
    'nav.rebuild': { output: MapSummary }
    'nav.map': { output: NavMap }
    /** The navigation history: the stack of places, the person's position in it, and the walk's last move. */
    'nav.history': { output: NavHistory }
    /** The raw inputs of the map, for the offline evaluation's fixture. */
    'nav.inputs': { output: { snapshot: Snapshot; catalog: Catalog } }
    /** Performs one action directly (debug and evaluation). */
    'nav.perform': { input: { nodeId: string }; output: { performed: string } }
    /** Sets plugin settings (setup from the CLI: `orca plugin dev request . nav.configure --data '{...}'`). */
    'nav.configure': { input: Record<string, string | number | boolean>; output: { ok: true } }
    'nav.debug': { output: { env: Record<string, string>; execPath: string } }
    'nav.go': { input: { utterance: string; dryRun?: boolean }; output: NavReply }
  }
  interface PluginPanelEvents {
    'nav.result': GoResult
  }
}
