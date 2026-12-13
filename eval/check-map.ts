// Map invariants: every menu fits its option budget (controls and retrieval slots included), nesting kicks in for
// big menus, every action is reachable, and ids survive a rebuild with the inputs reordered.
//   node --experimental-strip-types eval/check-map.ts
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { buildMap, leaves, MAX_OPTIONS, staleness, type Snapshot } from '../src/map.ts'
import { leafWeights, type UsageStats } from '../src/usage.ts'
import type { Catalog } from '../src/catalog.ts'

const fx = JSON.parse(readFileSync(new URL('./fixture.json', import.meta.url), 'utf8')) as { snapshot: Snapshot; catalog: Catalog }
const big: Snapshot = {
  ...fx.snapshot,
  projects: Array.from({ length: 30 }, (_, p) => ({ id: `p${p}`, name: `project ${p}` })),
  workspaces: Array.from({ length: 600 }, (_, i) => ({ id: `w${i}`, name: `feature ${i}`, kind: 'worktree' as const, projectId: `p${i % 30}`, path: `/x/${i}`, branch: `b${i}`, lastActivityAt: i }))
}
const syn = JSON.parse(readFileSync(new URL('./synthetic-300.json', import.meta.url), 'utf8')) as { snapshot: Snapshot; usage: UsageStats }
const configs: [string, Snapshot, number, 'budget' | 'legacy', UsageStats | null][] = [
  ['fixture, legacy 256', fx.snapshot, MAX_OPTIONS, 'legacy', null],
  ['600 workspaces, legacy 256', big, MAX_OPTIONS, 'legacy', null],
  ['600 workspaces, legacy 16', big, 16, 'legacy', null],
  ['fixture, budget 52', fx.snapshot, 52, 'budget', null],
  ['fixture, budget 26', fx.snapshot, 26, 'budget', null],
  ['600 workspaces, budget 52', big, 52, 'budget', null],
  ['600 workspaces, budget 16', big, 16, 'budget', null],
  ['synthetic 300, legacy 256', syn.snapshot, MAX_OPTIONS, 'legacy', syn.usage],
  ['synthetic 300, budget 52', syn.snapshot, 52, 'budget', syn.usage],
  ['synthetic 300, budget 26', syn.snapshot, 26, 'budget', syn.usage]
]
for (const [name, snap, cap, strategy, usage] of configs) {
  const m = buildMap(snap, fx.catalog, { maxOptions: cap, strategy, usage, now: 0 })
  let depth = 0
  const walk = (id: string, d: number): void => {
    const n = m.nodes[id]
    depth = Math.max(depth, d)
    if (n.kind !== 'menu') return
    // Controls: "None" everywhere, "Back" below the root. The root also leaves room for retrieval shortcuts.
    const room = cap - (d === 0 ? 1 + (m.budget?.retrievalSlots ?? 0) : 2)
    assert.ok(n.children!.length <= room, `${id} has ${n.children!.length} children, room ${room}`)
    assert.equal(new Set(n.children).size, n.children!.length, `${id} lists a child twice`)
    for (const c of n.children!) walk(c, d + 1)
  }
  walk('root', 0)
  const shuffled = { ...snap, workspaces: [...snap.workspaces].reverse() }
  const again = buildMap(shuffled, fx.catalog, { maxOptions: cap, strategy, usage, now: 0 })
  assert.deepEqual(new Set(leaves(again)), new Set(leaves(m)), 'same actions after reordering')
  const all = new Set([...snap.workspaces.map((w) => `ws:${w.id}`), ...fx.catalog.actions.map((a) => `cmd:${a.action}`)])
  for (const id of all) assert.ok(leaves(m).includes(id), `${id} is unreachable`)
  assert.equal(staleness(m, { orcaVersion: snap.orcaVersion, catalogHash: fx.catalog.hash }), null)
  assert.match(staleness(m, { orcaVersion: '9.9.9', catalogHash: fx.catalog.hash }) ?? '', /Orca changed/)
  // Steps to each leaf if every answer is right and no shortcut is offered, weighted by usage.
  const w = leafWeights(leaves(m), snap, usage, Math.max(0, ...snap.workspaces.map((x) => x.lastActivityAt ?? 0)))
  const stepsTo = new Map<string, number>()
  const bfs = [{ id: 'root', d: 0 }]
  for (const { id, d } of bfs) {
    for (const c of m.nodes[id].children ?? []) {
      if (stepsTo.has(c)) continue
      stepsTo.set(c, d + 1)
      if (m.nodes[c].kind === 'menu') bfs.push({ id: c, d: d + 1 })
    }
  }
  let sw = 0
  let sd = 0
  for (const [id, x] of w) {
    sw += x
    sd += x * (stepsTo.get(id) ?? 0)
  }
  console.log(`${name}: ${Object.keys(m.nodes).length} nodes, ${leaves(m).length} actions, depth ${depth}, root options ${m.nodes.root.children!.length + 1}, expected steps ${(sd / sw).toFixed(2)}`)
}
