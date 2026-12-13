// One turn, decided: a pending confirmation is answered (yes runs it, anything else cancels it);
// otherwise the utterance is navigated, with the newest undo offered at the root, and the pick is
// run at once, or held for a yes when it is irreversible or unsure. Pure: the caller performs the
// plan (worker.ts) and stores the new state. Offline evaluation uses it too (eval/confirm-undo.ts).
import { navigate, type DecisionConfig, type DecisionRequest, type DecisionResponse, type Outcome } from './decide.ts'
import { classifyTurn, isOpen, openPending, type AnswerInfo, type Pending } from './confirm.ts'
import type { NavMap, NavNode } from './map.ts'
import { riskOf } from './risk.ts'
import type { Retriever } from './retrieve.ts'
import { emptyJournal, topEntry, withUndo, type Journal } from './undo.ts'

export type TurnState = { pending: Pending | null; journal: Journal }
export const emptyState = (): TurnState => ({ pending: null, journal: emptyJournal() })

export type Plan =
  /** Nothing to do: a "none", or an error. */
  | { kind: 'none'; outcome: Outcome; state: TurnState }
  /** Perform `node`: a navigation or an action, or an undo (its action type is 'undo'). `dry`: say it, don't do it. */
  | { kind: 'act'; node: NavNode; outcome: Outcome; dry: boolean; confirmed: Pending | null; state: TurnState }
  /** Ask first: say `pending.question`, and wait for the next turn. */
  | { kind: 'confirm'; outcome: Outcome; pending: Pending; state: TurnState }
  /** A pending confirmation is dropped, and "Cancelled" is said. */
  | { kind: 'cancel'; why: 'timeout' | 'declined' | 'other'; state: TurnState }

export type TurnInput = {
  /** The map with any pending agent prompt already offered (withAnswer). */
  map: NavMap
  /** The approval the agent is waiting on, for the readback ("Approve ... in <chat>?"). */
  answer?: AnswerInfo
  utterance: string
  now: number
  state: TurnState
  cfg: DecisionConfig
  ask: (req: DecisionRequest) => Promise<DecisionResponse>
  retriever?: Retriever
  beamBelow?: number
  /** Picks whose confidence is below this ask first. 0: off. */
  confirmBelow: number
  dryRun?: boolean
  /** When the question is asked: the window starts then, after the decision, not when the turn arrived. */
  clock?: () => number
}

/** The lowest confidence over the steps that report one (a server with probabilities), else undefined. */
export function minConfidence(steps: { confidence?: number }[]): number | undefined {
  const xs = steps.map((s) => s.confidence).filter((x): x is number => typeof x === 'number')
  return xs.length ? Math.min(...xs) : undefined
}

export async function planTurn(t: TurnInput): Promise<Plan> {
  const { state } = t
  // A confirmation is waiting, and a dry run leaves it alone.
  if (state.pending && !t.dryRun) {
    const p = state.pending
    const cleared = { ...state, pending: null }
    if (!isOpen(p, t.now)) return { kind: 'cancel', why: 'timeout', state: cleared }
    const verdict = await classifyTurn(t.cfg.model, p, t.utterance, t.ask)
    if (verdict === 'yes') {
      const node: NavNode = { id: p.nodeId, kind: 'action', label: p.label, action: p.action, source: 'live' }
      const outcome: Outcome = { result: 'action', nodeId: p.nodeId, steps: [], totalMs: 0 }
      return { kind: 'act', node, outcome, dry: false, confirmed: p, state: cleared }
    }
    return { kind: 'cancel', why: verdict === 'no' ? 'declined' : 'other', state: cleared }
  }

  // The newest undo is offered at the root, so "undo that" is one step.
  const top = topEntry(state.journal)
  const m = top ? withUndo(t.map, top) : t.map
  const outcome = await navigate(m, t.utterance, t.ask, t.cfg, { retriever: t.retriever, beamBelow: t.beamBelow })
  if (outcome.result !== 'action' || !outcome.nodeId) return { kind: 'none', outcome, state }
  const node = m.nodes[outcome.nodeId]
  if (!node?.action) return { kind: 'none', outcome, state }
  if (t.dryRun) return { kind: 'act', node, outcome, dry: true, confirmed: null, state }

  const risk = riskOf(node.action).risk
  const conf = minConfidence(outcome.steps)
  const unsure = t.confirmBelow > 0 && conf !== undefined && conf < t.confirmBelow
  if (risk === 'irreversible' || unsure) {
    const pending = openPending(node, risk, risk === 'irreversible' ? 'irreversible' : 'unsure', t.clock ? t.clock() : t.now, t.answer)
    return { kind: 'confirm', outcome, pending, state: { ...state, pending } }
  }
  return { kind: 'act', node, outcome, dry: false, confirmed: null, state }
}
