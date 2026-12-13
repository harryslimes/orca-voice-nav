// The expected target of an eval case, as a map node id (null: "None of these").
import type { Snapshot } from '../src/map.ts'

export type Expect = { cmd?: string; ws?: { project?: string; name?: string }; chat?: string; none?: boolean }
export type Case = { said: string; expect: Expect }

export function expectedIdFor(snap: Snapshot, e: Expect): string | null {
  if (e.none) return null
  if (e.cmd) return `cmd:${e.cmd}`
  if (e.chat) {
    const c = snap.chats.find((x) => x.label.includes(e.chat!))
    if (!c) throw new Error(`no chat ${e.chat}`)
    return `chat:${c.sessionId}`
  }
  const hits = snap.workspaces.filter((w) => (!e.ws!.project || w.project === e.ws!.project) && (!e.ws!.name || w.name === e.ws!.name))
  if (hits.length !== 1) throw new Error(`${JSON.stringify(e.ws)} matches ${hits.length} workspaces`)
  return `ws:${hits[0].id}`
}
