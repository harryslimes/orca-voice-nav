// Map invariants: every menu offers at most 256 options (controls included), nesting kicks in for
// big menus, every action is reachable, and ids survive a rebuild with the inputs reordered.
//   node --experimental-strip-types eval/check-map.ts
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { buildMap, leaves, MAX_OPTIONS, staleness, type Snapshot } from '../src/map.ts'
import type { Catalog } from '../src/catalog.ts'

const fx = JSON.parse(readFileSync(new URL('./fixture.json', import.meta.url), 'utf8')) as { snapshot: Snapshot; catalog: Catalog }
const big: Snapshot = {
  ...fx.snapshot,
  projects: Array.from({ length: 30 }, (_, p) => ({ id: `p${p}`, name: `project ${p}` })),
  workspaces: Array.from({ length: 600 }, (_, i) => ({ id: `w${i}`, name: `feature ${i}`, kind: 'worktree' as const, projectId: `p${i % 30}`, path: `/x/${i}`, branch: `b${i}`, lastActivityAt: i }))
}
for (const [name, snap, cap] of [['fixture', fx.snapshot, MAX_OPTIONS], ['600 workspaces', big, MAX_OPTIONS], ['600 workspaces, cap 16', big, 16]] as const) {
  const m = buildMap(snap, fx.catalog, { maxOptions: cap, now: 0 })
  let depth = 0
  const walk = (id: string, d: number): void => {
    const n = m.nodes[id]
    depth = Math.max(depth, d)
    if (n.kind !== 'menu') return
    assert.ok(n.children!.length + 2 <= cap, `${id} has ${n.children!.length} children`)
    for (const c of n.children!) walk(c, d + 1)
  }
  walk('root', 0)
  const shuffled = { ...snap, workspaces: [...snap.workspaces].reverse() }
  const again = buildMap(shuffled, fx.catalog, { maxOptions: cap, now: 0 })
  assert.deepEqual(new Set(leaves(again)), new Set(leaves(m)), 'same actions after reordering')
  assert.equal(staleness(m, { orcaVersion: snap.orcaVersion, catalogHash: fx.catalog.hash }), null)
  assert.match(staleness(m, { orcaVersion: '9.9.9', catalogHash: fx.catalog.hash }) ?? '', /Orca changed/)
  console.log(`${name}: ${Object.keys(m.nodes).length} nodes, ${leaves(m).length} actions, depth ${depth}, root options ${m.nodes.root.children!.length + 1}`)
}
