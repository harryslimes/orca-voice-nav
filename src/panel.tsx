// Voice nav panel: type (or paste a transcript of) what you'd say, see the steps the model took.
import { atom, Badge, Button, Heading, host, Input, plugin, read, Row, set, Stack, Switch, Text, type PanelContext } from 'orca'
import type { GoResult, MapSummary } from './protocol.ts'

const said = atom('said', '', { persist: 'plugin' })
const dry = atom('dry', false, { persist: 'plugin' })
const busy = atom(false)
const info = atom<MapSummary | null>(null)
const last = atom<GoResult | null>(null)
const error = atom('')
/** The "Say where I landed" setting (sayLanding), shown as a switch: off, a place move says nothing. */
const sayLanding = atom(true)

async function setSayLanding(v: boolean): Promise<void> {
  set(sayLanding, v)
  try {
    await plugin.request('nav.configure', { sayLanding: v })
  } catch (err) {
    set(sayLanding, !v)
    set(error, err instanceof Error ? err.message : String(err))
  }
}

async function go(): Promise<void> {
  const utterance = read(said).trim()
  if (!utterance) return
  set(busy, true)
  set(error, '')
  try {
    // The steps arrive with the nav.result event (GoResult); the reply is the spoken summary.
    await plugin.request('nav.go', { utterance, dryRun: read(dry) }, { timeoutMs: 120000 })
  } catch (err) {
    set(error, err instanceof Error ? err.message : String(err))
  } finally {
    set(busy, false)
  }
}

async function rebuild(): Promise<void> {
  set(info, await plugin.request('nav.rebuild'))
}

export function setup(ctx: PanelContext): void {
  ctx.subscriptions.push(plugin.on('nav.result', (r) => set(last, r)))
  void plugin.request('nav.summary').then((s) => set(info, s)).catch((e) => set(error, String(e)))
  void host
    .call('settings.get')
    .then((r) => set(sayLanding, r.settings.sayLanding !== false))
    .catch(() => undefined)
}

export default function Panel() {
  const s = read(info)
  const r = read(last)
  return (
    <Stack gap="md">
      <Row justify="between">
        <Heading>Voice nav</Heading>
        <Badge tone={s?.dirty ? 'warning' : 'accent'}>{s ? `${s.actions} places` : '…'}</Badge>
      </Row>
      <Input label="Where to?" placeholder="um, take me to the uh voice chat workspace" value={read(said)} onChange={(v) => set(said, v)} onSubmit={go} />
      <Row gap="xs">
        <Button onPress={go} disabled={read(busy)}>{read(busy) ? 'Thinking…' : 'Go'}</Button>
        <Button variant="ghost" onPress={rebuild}>Rebuild map</Button>
      </Row>
      <Switch label="Say where I landed" checked={read(sayLanding)} onChange={(v) => void setSayLanding(v)} />
      <Switch label="Dry run (decide only)" checked={read(dry)} onChange={(v) => set(dry, v)} />
      {read(error) ? <Text tone="danger">{read(error)}</Text> : null}
      {r ? (
        <Stack gap="xs">
          <Text>{r.result === 'action' && r.blocked ? `Found ${r.label}, but can't go there` : r.result === 'action' ? `${r.dryRun ? 'Would go to' : 'Went to'}: ${r.label}` : r.result === 'none' ? 'Nothing matched' : `Error: ${r.error}`}</Text>
          {r.ask ? <Text tone="warning">{`Asked: ${r.ask.question} Say confirm or cancel within ${Math.round(r.ask.expiresInMs / 1000)} s.`}</Text> : null}
          {r.cancelled ? <Text muted>Cancelled</Text> : null}
          {r.undone ? <Text muted>{`Undone: ${r.undone.what}${r.undone.walked ? ' (walking back)' : ''}`}</Text> : null}
          {r.blocked ? <Text tone="warning">{r.blocked}</Text> : null}
          {r.note ? <Text tone="warning">{r.note}</Text> : null}
          {r.steps.map((st) => (
            <Text muted size="xs">{`${st.menu} → ${st.chosenId} (${st.options} options, ${Math.round(st.latencyMs)} ms)`}</Text>
          ))}
        </Stack>
      ) : null}
      {s ? <Text muted size="xs">{`Orca ${s.orcaVersion}, host API ${s.hostApi}, built ${new Date(s.builtAt).toLocaleTimeString()}`}</Text> : null}
    </Stack>
  )
}
