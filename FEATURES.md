# Features Orca needs for voice navigation

December 2026. Written for the Orca fork at `/home/john230/Projects/orca-dev` (`github.com/stablyai/orca` at `cf84742f7fa`, last tag `v1.4.309`, plugin host API 1.10). The gaps come from the voice-nav spike ([SPIKE.md](SPIKE.md), §1 and §7) and the Orca issues it filed or upvoted ([SPIKE.md §8](SPIKE.md#8-reported-to-orca-13-december-2026)). The 52-option menu design is finished on branch `nav-map-option-limit` (`NAVMAP-BUDGET.md`, commit `0a75a8f`) and isn't repeated here. Its server bug is, as feature DS-1.

How to read this file:

- The first part is the plan: the list of features, the order they land in, and which files each one owns.
- After that, every feature is a **standalone spec** for one agent. A spec never refers to another part of this file, so it can be handed over on its own. The rules and the test recipe are repeated in each spec on purpose.

## The plan

### Features

| ID | Feature | Where | Size | Depends on | Orca issue / PR |
|---|---|---|---|---|---|
| OR-0 | Host API 1.11 scaffolding: method stubs, renderer extension channel, runnable-action list | orca-dev | S | — | — |
| OR-1 | Paired-server workspaces: list, open, focused workspace | orca-dev | L | OR-0 | [#51917](https://github.com/stablyai/orca/issues/51917), [#40723](https://github.com/stablyai/orca/issues/40723), PR [#51918](https://github.com/stablyai/orca/pull/51918) |
| OR-2 | Open a chat by its session (`agent.open`) | orca-dev | M | OR-0 | [#42069](https://github.com/stablyai/orca/issues/42069), PR [#63525](https://github.com/stablyai/orca/pull/63525) |
| OR-3 | Tabs: list every tab, activate one, `tab.changed` event | orca-dev | M | OR-0 | [#55425](https://github.com/stablyai/orca/issues/55425), [#64860](https://github.com/stablyai/orca/issues/64860) |
| OR-4 | More built-in actions in `commands.run` | orca-dev | S | OR-0 | [#66353](https://github.com/stablyai/orca/issues/66353) |
| OR-5 | Settings pages: list and open | orca-dev | M | OR-0 | [#66353](https://github.com/stablyai/orca/issues/66353) |
| OR-6 | Command catalog: list and run palette commands, including other plugins' | orca-dev | M | OR-0 | [#66354](https://github.com/stablyai/orca/issues/66354) |
| OR-7 | Open a plugin panel | orca-dev | S | OR-0 | [#66354](https://github.com/stablyai/orca/issues/66354) |
| OR-8 | Answer an agent's approval or question | orca-dev | M | OR-0 | [#33462](https://github.com/stablyai/orca/issues/33462) |
| OR-9 | Read UI state (sidebars, view) | orca-dev | S | OR-0 | — |
| OR-10 | App version in the host API | orca-dev | S | OR-0 | — |
| OR-11 | Projects: paired servers' projects and `project.open` | orca-dev | M | OR-1 | [#51917](https://github.com/stablyai/orca/issues/51917) |
| OR-12 | Maximize or restore the active pane | orca-dev | M | OR-4 | [#15505](https://github.com/stablyai/orca/issues/15505) |
| DS-1 | Decision server: case-safe labels for 52 options | GX10 | M | — | — |
| VC-1 | Voice chat: nav trigger that keeps nav out of the chat | voice-chat | M | — (uses OR-6 when it lands) | — |
| VN-1 | voice-nav adopts the new APIs and serves voice-chat | this repo | L | OR-1…OR-11, VC-1 | — |

S = up to half a day, M = one to two days, L = three days or more, for one agent.

### Order and parallel waves

1. **Wave 0: OR-0 alone, and it must land first.** It touches the shared host-API files once: the method table, the bindings table, the release table, the renderer request protocol and its handler. It adds an empty stub file for every later method. After that, each feature fills in its own stub files and never edits the shared tables.
2. **Wave 1: OR-1 to OR-10 in parallel**, each on its own branch from `main` after OR-0 is merged. DS-1 and VC-1 can also start now, or even before OR-0, because they live outside orca-dev.
3. **Wave 2: OR-11 after OR-1, and OR-12 after OR-4.** Each shares a file with its predecessor.
4. **Wave 3: VN-1**, once the Orca features it uses are merged into the fork's `main`.

Merge rule for the coordinator: generated files (`resources/plugins/types/*.d.ts`, `docs/reference/plugin-host-api.md`, `src/cli/skills/bundled-skill-guides.ts`, skill-guide references) conflict on every merge. Resolve them by regenerating, never by hand: `pnpm generate:plugin-author-typings && pnpm generate:plugin-authoring-skill-references`.

### File ownership in wave 1

OR-0 creates every stub below. Afterwards, only the owner edits a file. Paths are under `src/` in orca-dev.

| Feature | Shared method spec (`shared/plugins/workers/`) | Main binding (`main/plugins/workers/host-api/`) | Renderer extension (`renderer/src/components/plugins/view/extensions/`) | Other files it owns |
|---|---|---|---|---|
| OR-1 | `plugin-host-api-workspace-methods.ts`, `plugin-host-api-workspace-context.ts` (existing) | `plugin-host-workspace-list.ts`, `plugin-host-workspace-method-bindings.ts`, `plugin-host-runtime-call.ts`, `plugin-host-method-bindings.ts`, `plugin-host-service-bindings.ts`, new `plugin-paired-runtime-*.ts` | — | `shared/plugins/view/plugin-view-protocol.ts`, `renderer/.../view/plugin-view-request-handler.ts`, `renderer/.../view/plugin-view-host-actions.ts`, `main/plugins/view/plugin-host-renderer-actions.ts`, `main/plugins/runtime/*`, `main/startup/plugin-startup/main-process-plugins.ts`, `main/runtime/terminal/wait/active-worktree-context-fallback.ts` |
| OR-2 | `plugin-host-api-agent-open.ts` | `plugin-host-agent-open-binding.ts` | `agent-open.ts` | — |
| OR-3 | `plugin-host-api-tabs.ts` | `plugin-host-tabs-bindings.ts` | `tabs.ts` | `shared/plugins/events/plugin-events.ts`, the event source it adds |
| OR-4 | — | — | — | `shared/plugins/contributions/plugin-command-actions.ts` |
| OR-5 | `plugin-host-api-settings-pages.ts` | `plugin-host-settings-pages-bindings.ts` | `settings-pages.ts` | `renderer/.../settings/navigation/settings-navigation-types.ts` (one export) |
| OR-6 | `plugin-host-api-command-catalog.ts` | `plugin-host-command-catalog-bindings.ts` | — | `main/plugins/commands/plugin-command-catalog-sink.ts` (new), `main/plugins/plugin-service.ts`, `shared/plugins/contributions/plugin-command-contribution.ts` |
| OR-7 | `plugin-host-api-plugin-panels.ts` | `plugin-host-plugin-panel-bindings.ts` | — | — |
| OR-8 | `plugin-host-api-agent-respond.ts` | `plugin-host-agent-respond-bindings.ts` | `agent-respond.ts` | — |
| OR-9 | `plugin-host-api-ui-state.ts` | `plugin-host-ui-state-bindings.ts` | `ui-state.ts` | — |
| OR-10 | `plugin-host-api-app-info.ts` | `plugin-host-app-info-bindings.ts` | — | — |
| OR-11 (wave 2) | `plugin-host-api-project-open.ts` | `plugin-host-project-open-bindings.ts`, `plugin-host-workspace-list.ts` | `project-open.ts` | — |
| OR-12 (wave 2) | — | — | — | `shared/keybindings/*`, the pane layout code, `plugin-command-actions.ts` |

### The trigger decision (summary)

Nav commands are spoken in the middle of voice conversations with coding agents, so the trigger has to separate the two before anything reaches the chat. VC-1 compares the options in full. In short:

| Option | Added latency on every dictation turn | False positives (dictation swallowed) | False negatives (nav sent to the chat) |
|---|---|---|---|
| Decision-model yes/no gate on every turn, with a threshold | 0.2–0.3 s now on the GX10 server; about 20–60 ms with a fine-tuned 1B model | Proven on the hard cases: "um tell the agent to run the tests again" was taken as navigation in 8 of 9 spike runs. A threshold needs calibrated probabilities, which no served model has yet | Anything under the threshold |
| **Wake word ("Orca, …"), recommended** | **None**: a string match on the final transcript | Only when a dictation turn starts with "Orca" followed by a pause or a nav verb | When speech-to-text mishears "Orca"; reduced with an alias list tuned on the owner's own STT |
| **Nav key (push-to-talk for navigation), recommended alongside** | None | None | None |
| Nav mode button (stays on) | None | Every dictation turn while the mode is forgotten | None |

**Recommendation: the wake word as the hands-free trigger, plus a nav key for deterministic use.** The decision model is used only after a trigger, to pick the target. Its "None of these" answer means the turn is dropped with a spoken "I couldn't find that". It is never forwarded to the chat.

### Not in this list

- **Hook coverage for `agent.prompt.before`** on `orca agent send` into structured chats. VC-1 makes the decision before sending, so the hook isn't needed.
- **Paired servers' agent-session history** (`agent.listSessions` only covers this computer). This is useful for "resume the session from this morning", but it is an action, not a place.
- **A CLI command for answering approvals** (the CLI half of #33462). OR-8 adds only the host method, which is what voice needs.

---

## OR-0: Host API 1.11 scaffolding

**Size:** S. **Depends on:** nothing. **Must land before** every other orca-dev feature for voice navigation.

### What the user gets

Nothing visible. This change prepares the fork so that about ten agents can add plugin host methods in parallel without editing the same files. Each later feature then only fills in stub files that this change creates.

### Rules for orca-dev

- Work in your own worktree of `/home/john230/Projects/orca-dev`, on a branch `feat/OR-0` from `main`. Read `AGENTS.md` first.
- Change only the files listed under **Files**. If you need another file, stop and ask the coordinator.
- Never run raw `tsc`. Use `pnpm tc:node`, `pnpm tc:web` and `pnpm tc:cli`. Iterate with `pnpm exec oxlint <files>` and `pnpm exec oxfmt --write <files>`. Finish with `pnpm check:changed`.
- Launch the app only as `ORCA_BACKGROUND_LAUNCH=1 pnpm dev`, and never focus or show its window.
- Regenerate generated files with `pnpm generate:plugin-author-typings` and `pnpm generate:plugin-authoring-skill-references`, and commit the result.
- Add no unit tests.

### Files

Paths are relative to `/home/john230/Projects/orca-dev`.

**1. Host API 1.11 release floor**

- New: `src/shared/plugins/workers/plugin-host-api-1-11.ts`, modelled on `plugin-host-api-1-10.ts`: `export const PLUGIN_HOST_API_1_11_SINCE = '1.4.310'`, with a one-line doc comment.
- `src/shared/plugins/workers/plugin-host-api-releases.ts`: append `PLUGIN_HOST_API_1_11_SINCE` to `PLUGIN_HOST_API_MINOR_SINCE`.
- `src/shared/plugins/installation/plugin-host-version.ts`: add `PLUGIN_HOST_API_1_11_SINCE` to `PLUGIN_SCHEMA_NEWEST_SINCE`.

**2. Method-spec stubs.** Create these nine files in `src/shared/plugins/workers/`. Each holds a doc comment saying which feature fills it, and exactly:

```ts
import type { PluginHostMethodSpec } from './plugin-host-method-spec'
export const PLUGIN_<NAME>_API = {} as const satisfies Record<string, PluginHostMethodSpec>
```

| File | Constant |
|---|---|
| `plugin-host-api-agent-open.ts` | `PLUGIN_AGENT_OPEN_API` |
| `plugin-host-api-tabs.ts` | `PLUGIN_TABS_API` |
| `plugin-host-api-settings-pages.ts` | `PLUGIN_SETTINGS_PAGES_API` |
| `plugin-host-api-command-catalog.ts` | `PLUGIN_COMMAND_CATALOG_API` |
| `plugin-host-api-plugin-panels.ts` | `PLUGIN_PANEL_OPEN_API` |
| `plugin-host-api-agent-respond.ts` | `PLUGIN_AGENT_RESPOND_API` |
| `plugin-host-api-ui-state.ts` | `PLUGIN_UI_STATE_API` |
| `plugin-host-api-app-info.ts` | `PLUGIN_APP_INFO_API` |
| `plugin-host-api-project-open.ts` | `PLUGIN_PROJECT_OPEN_API` |

Spread all nine into `PLUGIN_HOST_API` in `src/shared/plugins/workers/plugin-host-api.ts`, after `...PLUGIN_EDITOR_TYPOGRAPHY_API`. If an empty spread breaks the `PluginHostMethodName` typing, type each stub as `{}` and widen it there. The goal is that a later file can add keys without touching `plugin-host-api.ts`.

**3. Binding stubs.** Create these nine files in `src/main/plugins/workers/host-api/`, each with exactly:

```ts
import type { BoundPluginHostMethod } from './plugin-host-method-bind'
export const PLUGIN_<NAME>_HANDLERS = {} satisfies Record<string, BoundPluginHostMethod>
```

| File | Constant |
|---|---|
| `plugin-host-agent-open-binding.ts` | `PLUGIN_AGENT_OPEN_HANDLERS` |
| `plugin-host-tabs-bindings.ts` | `PLUGIN_TABS_HANDLERS` |
| `plugin-host-settings-pages-bindings.ts` | `PLUGIN_SETTINGS_PAGES_HANDLERS` |
| `plugin-host-command-catalog-bindings.ts` | `PLUGIN_COMMAND_CATALOG_HANDLERS` |
| `plugin-host-plugin-panel-bindings.ts` | `PLUGIN_PANEL_OPEN_HANDLERS` |
| `plugin-host-agent-respond-bindings.ts` | `PLUGIN_AGENT_RESPOND_HANDLERS` |
| `plugin-host-ui-state-bindings.ts` | `PLUGIN_UI_STATE_HANDLERS` |
| `plugin-host-app-info-bindings.ts` | `PLUGIN_APP_INFO_HANDLERS` |
| `plugin-host-project-open-bindings.ts` | `PLUGIN_PROJECT_OPEN_HANDLERS` |

Spread all nine into `HANDLERS` in `src/main/plugins/workers/host-api/plugin-host-method-bindings.ts`, after `...PLUGIN_AGENT_HISTORY_HANDLERS`. `HANDLERS` is a `Record<PluginHostMethodName, …>`, so a later feature must add a spec and its binding together. That is expected.

**4. Renderer extension channel.** This is a generic request from a host binding to the window, so later features need no new request kinds.

- `src/shared/plugins/view/plugin-view-protocol.ts`:
  - Add the request body `| { kind: 'extension'; name: string; params: PluginJsonValue }`, importing `PluginJsonValue` from `../workers/plugin-host-api-storage-schemas`.
  - Add `data?: PluginJsonValue` to the `ok: true` branch of `PluginViewReply`.
  - Change `run-action`'s `action` type to `PluginRunnableActionId` (see item 5).
- `src/main/plugins/view/plugin-view-reply-schema.ts`: accept the optional `data` (any JSON value) in the ok branch.
- `src/main/plugins/view/plugin-host-renderer-actions.ts`: add these to `PluginHostRendererActions` and implement them in `getPluginHostRendererActions`:
  - `extension(name: string, params: PluginJsonValue): Promise<PluginJsonValue>`. It resolves with `reply.data ?? null`. An error reply keeps the existing `ask` mapping: `no_workspace`/`action_unavailable` → `unavailable`, otherwise `action_failed`.
  - `openPanel(pluginKey: string, panelId: string): Promise<void>`, sending the existing `{ kind: 'open-panel', pluginKey, panelId }`.

  Refactor `ask` so that it returns the reply.
- New: `src/renderer/src/components/plugins/view/extensions/types.ts`:

  ```ts
  export type PluginViewExtensionHandler = (params: PluginJsonValue) => Promise<PluginJsonValue> | PluginJsonValue
  export type PluginViewExtensionHandlers = Record<string, PluginViewExtensionHandler>
  export class PluginViewExtensionError extends Error { constructor(readonly code: 'not_found' | 'action_unavailable' | 'invalid_params', message: string) { super(message) } }
  ```

- New stubs in the same folder: `agent-open.ts`, `tabs.ts`, `settings-pages.ts`, `agent-respond.ts`, `ui-state.ts` and `project-open.ts`. Each is `export const handlers: PluginViewExtensionHandlers = {}`.
- New: `extensions/index.ts`. It imports the six stubs and exports `runPluginViewExtension(name, params)`. That function looks the name up across all six handler maps and throws `PluginViewExtensionError('action_unavailable', …)` for an unknown name.
- `src/renderer/src/components/plugins/view/plugin-view-request-handler.ts`: add `case 'extension'`. It calls `runPluginViewExtension` and replies `{ requestId, ok: true, data }`. On a `PluginViewExtensionError` it replies `ok: false` with its `code`.

**5. Runnable actions, separate from command aliases**

- `src/shared/plugins/contributions/plugin-command-actions.ts`: add
  - `export const PLUGIN_RUNNABLE_ACTION_IDS = [...PLUGIN_COMMAND_ALIAS_ACTION_IDS] as const`
  - `export type PluginRunnableActionId`
  - `export const PLUGIN_RUNNABLE_ACTION_SINCE: Record<PluginRunnableActionId, string>`, a copy of `PLUGIN_COMMAND_ACTION_SINCE`
  - `isPluginRunnableActionId()`

  Leave the alias list as it is: it governs what a plugin command may alias or replace.
- `src/shared/plugins/workers/plugin-host-api-workspace-methods.ts`: in `commandsRunParams`, use `z.enum(PLUGIN_RUNNABLE_ACTION_IDS)` instead of the alias list.
- `src/main/plugins/workers/host-api/plugin-host-workspace-method-bindings.ts` and the renderer's `plugin-view-host-actions.ts`: adjust the types only.

### Acceptance criteria

- `pnpm tc:node`, `pnpm tc:web`, `pnpm tc:cli` and `pnpm check:changed` pass.
- `orca.api.minor` is still 10, because no method uses `since: 11` yet. The generated typings say 1.10 and are otherwise unchanged except for `commands.run`'s action union, which is identical.
- `commands.run` still runs `sidebar.ports.toggle` from a plugin.
- Each of the 9 + 9 + 6 stub files exists and is spread or imported exactly once.

### How to test

Use the probe plugin below with capability `workspace:write`. Run `commands.run {action: 'sidebar.ports.toggle'}` twice, and check with CDP screenshots that the ports sidebar opened and then closed.

**Probe plugin.** Make a scratch folder outside the repo, e.g. `/tmp/OR-0-probe`, with two files:

- `orca-plugin.json`: `{"manifestVersion":2,"id":"probe","name":"Probe","version":"0.0.1","description":"Probe","engines":{"orca":">=1.4.246"},"pluginApi":1,"execution":"trusted-worker","main":"worker.mjs","capabilities":[{"kind":"workspace:write"}]}`
- `worker.mjs`: `export default async function activate(orca) { orca.panels.handle('call', ({ method, params }) => orca.host.call(method, params)) }`

Then:

1. Run `pnpm run build:cli` once.
2. Start the app in the background with `ORCA_BACKGROUND_LAUNCH=1 pnpm dev`.
3. Load the probe: `node config/scripts/development/launch/orca-dev.mjs plugin dev load /tmp/OR-0-probe`, and approve it as the command says.
4. Call methods with `node config/scripts/development/launch/orca-dev.mjs plugin dev request /tmp/OR-0-probe call --data '{"method":"commands.run","params":{"action":"sidebar.ports.toggle"}}'`.
5. Look at the window only through CDP screenshots (the `$electron` skill).

---

## OR-1: Paired-server workspaces: list, open, focused workspace

**Size:** L. **Depends on:** OR-0 (the host API 1.11 stub files named below), merged into `main`. **Issues:** [#51917](https://github.com/stablyai/orca/issues/51917), [#40723](https://github.com/stablyai/orca/issues/40723). **Upstream PR to port:** [#51918](https://github.com/stablyai/orca/pull/51918) ("feat(plugins): list and open paired-runtime workspaces (host API 1.11)").

### What the user gets

The desktop app can show a paired Orca server, such as the owner's gx10 or nexus-6 servers. When it does, the user can say "take me to the TensorFold workspace" and the window switches to that server's workspace. Today plugins can't see or open those workspaces:

- `workspace.list` returns only the desktop's own host.
- `workspace.open` refuses the server's ids ("no workspace has this id").
- `workspace.readContext` goes `null` after a switch, while a server workspace is on screen.
- The CLI's `worktree activate --environment` returns `hostWindow: none`, and the window doesn't move.

### API

This is host API 1.11, exactly as PR #51918 describes. Read its description: `gh pr view 51918 -R stablyai/orca`.

- **`workspace.list`** appends, after the unchanged local, SSH and folder rows, every paired server's workspaces:
  - `hostId` is `runtime:<encodeURIComponent(environmentId)>`.
  - `id` is `"<hostId>|<server worktree id>"`, or `"<hostId>|folder:<id>"` for a server's folder workspace.
  - `path` is exactly what the server reports.
  - `projectId` is `null`.
  - There is no `status`.

  A new optional result field, `skippedHosts?: { hostId: string; reason: 'offline' | 'timeout' | 'error' }[]`, is absent when every server answered.
- **`workspace.open`** with such an id switches the desktop window to that workspace, exactly as a click in the sidebar would.
- **`workspace.readContext`** returns the focused workspace, including a paired server's, instead of `null`.

### Files

Port the PR: `gh pr diff 51918 -R stablyai/orca > /tmp/51918.diff`, then apply it by hand or with `git apply --3way`. Its files, minus the ones listed under "Skip":

- `src/main/plugins/runtime/plugin-paired-runtime-desktop-hosts.ts` (+ `.test.ts`)
- `src/main/plugins/runtime/plugin-service-host-call.ts`
- `src/main/plugins/view/plugin-host-renderer-actions.ts`
- `src/main/plugins/workers/host-api/plugin-host-method-bindings.ts`
- `src/main/plugins/workers/host-api/plugin-host-runtime-call.ts`
- `src/main/plugins/workers/host-api/plugin-host-runtime-workspace-list.ts` (+ `.test.ts`)
- `src/main/plugins/workers/host-api/plugin-host-service-bindings.ts`
- `src/main/plugins/workers/host-api/plugin-host-workspace-list.ts` (+ `.test.ts`)
- `src/main/plugins/workers/host-api/plugin-host-workspace-method-bindings.ts`
- `src/main/plugins/workers/host-api/plugin-paired-runtime-hosts.ts`
- `src/main/plugins/workers/host-api/plugin-runtime-workspace-boundary.test.ts`
- `src/main/plugins/workers/host-api/plugin-runtime-workspace-id.ts`
- `src/main/plugins/workers/host-api/plugin-workspace-listing-rows.ts`
- `src/main/plugins/workers/host-api/plugin-workspace-projection.ts` (+ `.test.ts`)
- `src/main/runtime/terminal/wait/active-worktree-context-fallback.ts` (+ `.test.ts`)
- `src/main/startup/plugin-startup/main-process-plugins.ts`
- `src/renderer/src/components/plugins/view/plugin-view-host-actions.ts` (+ `.test.ts`)
- `src/renderer/src/components/plugins/view/plugin-view-request-handler.ts`
- `src/shared/plugins/view/plugin-view-protocol.ts`
- `src/shared/plugins/workers/plugin-host-api-workspace-context.ts`
- `src/shared/plugins/workers/plugin-host-api-workspace-methods.ts`
- `src/shared/plugins/workers/plugin-host-method-spec.ts`, only if the PR needs it
- `src/shared/plugins/workers/plugin-host-api-reference-doc.ts`
- Generated: `resources/plugins/types/orca-host.d.ts`, `docs/reference/plugin-host-api.md`, `src/cli/skills/bundled-skill-guides.ts`, `src/cli/skills/guides/orca-plugin-authoring/references/host-api.md`, `src/shared/plugins/authoring/plugin-host-typings.ts`

**Skip** the PR's version plumbing, which the fork already has:

- `plugin-host-api-1-11.ts` (keep the fork's floor, `'1.4.310'`)
- `plugin-host-api-releases.ts`
- `plugin-host-version.ts`
- The method spreads in `plugin-host-api.ts`

Where the PR changes `commands.run` or the `run-action` type, keep the fork's `PLUGIN_RUNNABLE_ACTION_IDS` and `PluginRunnableActionId`. The PR's new view request kind, `open-runtime-worktree`, stays a kind of its own. Don't route it through the `extension` channel.

### Rules for orca-dev

- Work in your own worktree of `/home/john230/Projects/orca-dev`, on a branch `feat/OR-1` from `main`. Read `AGENTS.md` first, and `docs/agents-md-refs/cross-platform-support.md`.
- Change only the files listed under **Files**. If you need another file, stop and ask the coordinator.
- Never run raw `tsc`. Use `pnpm tc:node`, `pnpm tc:web` and `pnpm tc:cli`. Iterate with `pnpm test <file.test.ts> --maxWorkers=2`, `pnpm exec oxlint <files>` and `pnpm exec oxfmt --write <files>`. Finish with `pnpm check:changed`.
- Launch the app only as `ORCA_BACKGROUND_LAUNCH=1 pnpm dev`, and never focus or show its window.
- Regenerate generated files with `pnpm generate:plugin-author-typings` and `pnpm generate:plugin-authoring-skill-references`, and commit the result. On a merge conflict in a generated file, regenerate; never hand-merge.
- Keep the PR's tests. They cover an id codec and a security boundary. Add no others.

### Acceptance criteria

- The desktop is paired with at least one server. Then `workspace.list` returns that server's workspaces, folder workspaces included, with `runtime:` host ids. The local rows are unchanged.
- An offline paired server appears in `skippedHosts`, and the call returns within the PR's timeout.
- `workspace.open` with a server workspace's id switches the desktop window to it (CDP screenshot) and resolves `{ opened: true }`.
- `workspace.readContext` then returns that workspace, with the same id `workspace.list` gave. It is never `null` while a workspace is on screen.
- `workspace.open` with a made-up `runtime:` id is refused with `action_failed`.
- The generated typings say Host API 1.11, and `orca.api.minor` is 11.
- `pnpm check:changed` passes, including the ported tests.

### How to test

You need a paired server. Ask the coordinator which one to pair the dev app with (the owner has 127.0.0.1, gx10 and nexus-6), or how to start a headless one from this checkout.

Use the probe plugin below with capabilities `workspace:read` and `workspace:write`:

1. Call `workspace.list {}` and pick a `runtime:` row.
2. Call `workspace.open {workspaceId}` and take a CDP screenshot.
3. Call `workspace.readContext {}`.
4. Stop the server, then call `workspace.list` again and check `skippedHosts`.

**Probe plugin.** Make a scratch folder outside the repo, e.g. `/tmp/OR-1-probe`, with two files:

- `orca-plugin.json`: `{"manifestVersion":2,"id":"probe","name":"Probe","version":"0.0.1","description":"Probe","engines":{"orca":">=1.4.246"},"pluginApi":1,"execution":"trusted-worker","main":"worker.mjs","capabilities":[{"kind":"workspace:read"},{"kind":"workspace:write"}]}`
- `worker.mjs`: `export default async function activate(orca) { orca.panels.handle('call', ({ method, params }) => orca.host.call(method, params)) }`

Then:

1. Run `pnpm run build:cli` once.
2. Start the app in the background with `ORCA_BACKGROUND_LAUNCH=1 pnpm dev`.
3. Run `node config/scripts/development/launch/orca-dev.mjs plugin dev load /tmp/OR-1-probe`, and approve it as it says.
4. Call methods with `node config/scripts/development/launch/orca-dev.mjs plugin dev request /tmp/OR-1-probe call --data '{"method":"workspace.list","params":{}}'`.
5. Look at the window only through CDP screenshots (the `$electron` skill).

---

## OR-2: Open a chat by its session (`agent.open`)

**Size:** M. **Depends on:** OR-0 (the host API 1.11 stub files named below), merged into `main`. **Issue:** [#42069](https://github.com/stablyai/orca/issues/42069). **Upstream reference:** PR [#63525](https://github.com/stablyai/orca/pull/63525) (`orca agent open` and `agent.open`). Read it for semantics, but don't port its CLI or runtime parts.

### What the user gets

"Go to the governor chat" switches the window to that chat's workspace and selects the chat's tab. Today a plugin can only open the workspace, and the user then has to pick the tab by hand. This has to work for chats on a paired Orca server that the desktop shows, not only for local ones.

### API

The host method is `agent.open`, worker only, capability `agent:read`, `mutation: true`, `scope: 'desktop'`, `since: 11`.

```ts
params: { orcaSessionId: string } | { sessionId: string }   // exactly one; strict object
// orcaSessionId: as `orca agent list` prints it ("orca_session_id:…"), or agents.list's sessionId
// sessionId: the provider session id (agents.list `sessionId`, agent.listSessions `sessionId`)
result: { opened: true; workspaceId: string; tabId: string; kind: 'chat' | 'terminal' }
```

Errors:

- `action_failed` "no open tab shows this agent" when no tab in any workspace the window lists holds it.
- `unavailable` without a window.

### Files

Paths are relative to `/home/john230/Projects/orca-dev`:

- `src/shared/plugins/workers/plugin-host-api-agent-open.ts`: fill `PLUGIN_AGENT_OPEN_API` with the `agent.open` spec. Copy the `spec({...})` style of `plugin-host-api-agent-history.ts`, and use `z.union` of two strict objects for the params.
- `src/main/plugins/workers/host-api/plugin-host-agent-open-binding.ts`: fill `PLUGIN_AGENT_OPEN_HANDLERS`. The binding:
  1. Calls `ctx.scope.assertActive()`.
  2. Calls `pluginHostRenderer(ctx.services).extension('agent.open', params)`. Import `pluginHostRenderer` from `./plugin-host-runtime-call`.
  3. Validates the returned data with zod, and returns it.
- `src/renderer/src/components/plugins/view/extensions/agent-open.ts`: fill `handlers['agent.open']`. It:
  1. Reads `useAppStore.getState().unifiedTabsByWorktree` (`Record<worktreeId, Tab[]>`; `Tab` is in `src/shared/workspace-layout/tab-groups/tab-types.ts`) and finds the tab whose agent session matches. Structured chat tabs carry their session; terminal agent tabs are found through the agent-status pane bindings in `src/renderer/src/store/slices/agent-status/pane-authority/`. Search for how `getStructuredAgentSessionTabsByPaneKey` and the `orca_session_id` are mapped, e.g. `rg "orca_session_id|orcaSessionId" src/renderer/src/store`.
  2. Activates the tab's workspace the way a sidebar click does (`activateWorktreeFromSidebar` in `src/renderer/src/lib/workspace/activation/sidebar-worktree-activation.ts`, or `activateAndRevealWorktree` in `worktree-activation.ts`), then the tab (`activateTab` in `src/renderer/src/store/slices/tabs/tabs-focus-actions.ts`).
  3. Returns `{ opened: true, workspaceId, tabId, kind }`. `workspaceId` uses the same id form `workspace.list` gives: a `runtime:` host-qualified id for paired servers, when the tab has an `executionHostId`.
  4. Throws `PluginViewExtensionError('not_found', …)` when nothing matches.

### Rules for orca-dev

- Work in your own worktree of `/home/john230/Projects/orca-dev`, on a branch `feat/OR-2` from `main`. Read `AGENTS.md` first.
- Change only the files listed under **Files**. If you need another file, stop and ask the coordinator.
- Never run raw `tsc`. Use `pnpm tc:node`, `pnpm tc:web` and `pnpm tc:cli`. Iterate with `pnpm exec oxlint <files>` and `pnpm exec oxfmt --write <files>`. Finish with `pnpm check:changed`.
- Launch the app only as `ORCA_BACKGROUND_LAUNCH=1 pnpm dev`, and never focus or show its window.
- Regenerate generated files with `pnpm generate:plugin-author-typings` and `pnpm generate:plugin-authoring-skill-references`, and commit the result. On a merge conflict in a generated file, regenerate; never hand-merge.
- Add no unit tests.

### Acceptance criteria

- With two workspaces each holding a chat, `agent.open {orcaSessionId}` of the chat in the other workspace switches the window there and selects that chat's tab (CDP screenshot).
- The same works with `{ sessionId }`.
- It works for a chat in a workspace on a paired server, when the desktop shows that server. If no server can be paired in your setup, say so in your report.
- A terminal agent (`claude` in a terminal) is found and its tab is selected.
- An unknown id gives `action_failed`, and the window doesn't move.
- Opening never sends anything to the agent, and never starts or wakes one.
- `pnpm check:changed` passes.

### How to test

Use the probe plugin below with capabilities `agent:read`, `workspace:read` and `workspace:write`. Get ids from `agents.list {workspaceId}` (each row has `sessionId`) or from `node config/scripts/development/launch/orca-dev.mjs agent list --json`. Then call `agent.open` and take CDP screenshots.

**Probe plugin.** Make a scratch folder outside the repo, e.g. `/tmp/OR-2-probe`, with two files:

- `orca-plugin.json`: `{"manifestVersion":2,"id":"probe","name":"Probe","version":"0.0.1","description":"Probe","engines":{"orca":">=1.4.246"},"pluginApi":1,"execution":"trusted-worker","main":"worker.mjs","capabilities":[{"kind":"agent:read"},{"kind":"workspace:read"},{"kind":"workspace:write"}]}`
- `worker.mjs`: `export default async function activate(orca) { orca.panels.handle('call', ({ method, params }) => orca.host.call(method, params)) }`

Then:

1. Run `pnpm run build:cli` once.
2. Start the app in the background with `ORCA_BACKGROUND_LAUNCH=1 pnpm dev`.
3. Run `node config/scripts/development/launch/orca-dev.mjs plugin dev load /tmp/OR-2-probe`, and approve it.
4. Call `node config/scripts/development/launch/orca-dev.mjs plugin dev request /tmp/OR-2-probe call --data '{"method":"agent.open","params":{"sessionId":"…"}}'`.
5. Look at the window only through CDP screenshots (the `$electron` skill).

---

## OR-3: Tabs: list every tab, activate one, and a `tab.changed` event

**Size:** M. **Depends on:** OR-0 (the host API 1.11 stub files named below), merged into `main`. **Issues:** [#55425](https://github.com/stablyai/orca/issues/55425) (focused session and same-workspace focus events), [#64860](https://github.com/stablyai/orca/issues/64860) (tab bar order).

### What the user gets

The user can say:

- "Go to the browser tab"
- "Switch to the README" (an editor tab)
- "Third tab"
- "The tab with the tests"

Voice-nav lists every tab of every kind (terminal, chat, editor, browser, markdown and others), with the labels the tab bar shows, in tab-bar order, and knows which one is active. Today it reads Orca's private profile database for this (`profile_state_document_parts`: `unifiedTabs`, `activeTabIdByWorktree`), which breaks silently whenever Orca changes it.

### API

All three methods are `since: 11`, worker and panels (`ALL_SURFACES`).

**`tabs.list`.** Capability `workspace:read`, `mutation: false`, `scope: 'any-workspace'`.

```ts
params?: { workspaceId?: string }          // default: the focused workspace; as workspace.list gives ids
result: {
  workspaceId: string
  activeTabId: string | null              // the tab the focused group shows
  tabs: Array<{
    tabId: string
    kind: 'terminal' | 'chat' | 'editor' | 'browser' | 'markdown' | 'other'
    label: string                          // what the tab bar shows (customLabel ?? label), ≤ 512 chars
    groupId: string                        // split group the tab is in
    index: number                          // 0-based position in its group's tab bar
    pinned: boolean
    active: boolean                        // active in its group
    agentSessionId: string | null          // chats: the provider session id, else null
  }>                                       // ordered by group, then by tab-bar position; at most 200
  truncated: boolean
}
```

**`tabs.activate`.** Capability `workspace:write`, `mutation: true`, `scope: 'desktop'`.

```ts
params: { tabId: string; workspaceId?: string }   // workspaceId default: the tab's own workspace
result: { activated: true }
```

It switches to the tab's workspace first if needed, as a click would.

**Event `tab.changed`.** Needs `workspace:read`. Payload: `{ workspaceId: string; activeTabId: string | null }`. It fires when the active tab of the focused workspace changes, including within one workspace. That is the gap #55425 describes: `workspace.changed` doesn't fire for it.

### Files

Paths are relative to `/home/john230/Projects/orca-dev`:

- `src/shared/plugins/workers/plugin-host-api-tabs.ts`: fill `PLUGIN_TABS_API` with both specs. Copy the `spec({...})` style of `plugin-host-api-agent-history.ts`, and use `pluginWorkspaceIdSchema` from `plugin-host-api-workspace-methods.ts`.
- `src/main/plugins/workers/host-api/plugin-host-tabs-bindings.ts`: fill `PLUGIN_TABS_HANDLERS`. Both bindings call `pluginHostRenderer(ctx.services).extension('tabs.list' | 'tabs.activate', params)`, imported from `./plugin-host-runtime-call`, and validate the data with the result schema. `tabs.activate` calls `ctx.scope.assertActive()` first.
- `src/renderer/src/components/plugins/view/extensions/tabs.ts`: fill `handlers['tabs.list']` and `handlers['tabs.activate']` from the store:
  - Tabs come from `unifiedTabsByWorktree` and groups from `groupsByWorktree`. The active tab is `activeTabIdByGroup` / `TabGroup.activeTabId` (`src/renderer/src/store/slices/tabs/tabs-slice-contract.ts`, `src/shared/workspace-layout/tab-groups/tab-types.ts`). Order by `sortOrder`.
  - Map `contentType` to `kind`.
  - Activate with `activateTab` (`src/renderer/src/store/slices/tabs/tabs-focus-actions.ts`), after activating the workspace with `activateWorktreeFromSidebar` (`src/renderer/src/lib/workspace/activation/sidebar-worktree-activation.ts`) when it isn't focused.
  - Resolve a `workspace.list` id (a plain id, `identity:<key>`, or a host-qualified `runtime:` id) the way `resolveWorkspace` in `src/renderer/src/components/plugins/view/plugin-view-host-actions.ts` does. Copy that logic; don't edit that file.
- `src/shared/plugins/events/plugin-events.ts`: add `tab.changed` with its payload schema and read capability, following `workspace.changed`.
- The source of the event: find where `workspace.changed` is emitted to plugins (`rg "'workspace.changed'" src/main src/renderer`) and emit `tab.changed` next to it, from the same store subscription or IPC path. Add only the file(s) that emit it to your change, and name them in your report.

### Rules for orca-dev

- Work in your own worktree of `/home/john230/Projects/orca-dev`, on a branch `feat/OR-3` from `main`. Read `AGENTS.md` first. Remember folder workspaces and remote hosts.
- Change only the files listed under **Files**. If you need another file, stop and ask the coordinator.
- Never run raw `tsc`. Use `pnpm tc:node`, `pnpm tc:web` and `pnpm tc:cli`. Iterate with `pnpm exec oxlint <files>` and `pnpm exec oxfmt --write <files>`. Finish with `pnpm check:changed`.
- Launch the app only as `ORCA_BACKGROUND_LAUNCH=1 pnpm dev`, and never focus or show its window.
- Regenerate generated files with `pnpm generate:plugin-author-typings` and `pnpm generate:plugin-authoring-skill-references`, and commit the result. On a merge conflict in a generated file, regenerate; never hand-merge.
- Add no unit tests.

### Acceptance criteria

- Open a workspace with a terminal, a chat, an editor file and a browser tab, with one split. `tabs.list {}` returns all of them:
  - The labels are as shown in the tab bar.
  - `index` matches the visual order.
  - Exactly one `active: true` per group.
  - `activeTabId` is the focused one.
- `tabs.list {workspaceId}` works for a workspace that isn't focused, and for a paired server's workspace when the desktop shows one.
- `tabs.activate` selects a tab in the same workspace and in another workspace (CDP screenshots). An unknown `tabId` gives `action_failed`.
- A plugin subscribed to `tab.changed` receives one event per click on another tab in the same workspace, and one when the workspace changes.
- `pnpm check:changed` passes.

### How to test

Use the probe plugin below with capabilities `workspace:read` and `workspace:write`. For the event, extend `worker.mjs` with `orca.on('tab.changed', (e) => orca.log(JSON.stringify(e)))` and read it with `node config/scripts/development/launch/orca-dev.mjs plugin logs <plugin-key>`. Change tabs through `tabs.activate` or through CDP clicks.

**Probe plugin.** Make a scratch folder outside the repo, e.g. `/tmp/OR-3-probe`, with two files:

- `orca-plugin.json`: `{"manifestVersion":2,"id":"probe","name":"Probe","version":"0.0.1","description":"Probe","engines":{"orca":">=1.4.246"},"pluginApi":1,"execution":"trusted-worker","main":"worker.mjs","capabilities":[{"kind":"workspace:read"},{"kind":"workspace:write"}]}`
- `worker.mjs`: `export default async function activate(orca) { orca.panels.handle('call', ({ method, params }) => orca.host.call(method, params)) }`

Then:

1. Run `pnpm run build:cli` once.
2. Start the app in the background with `ORCA_BACKGROUND_LAUNCH=1 pnpm dev`.
3. Run `node config/scripts/development/launch/orca-dev.mjs plugin dev load /tmp/OR-3-probe`, and approve it.
4. Call `node config/scripts/development/launch/orca-dev.mjs plugin dev request /tmp/OR-3-probe call --data '{"method":"tabs.list","params":{}}'`.
5. Look at the window only through CDP screenshots (the `$electron` skill).

---

## OR-4: More built-in actions in `commands.run`

**Size:** S. **Depends on:** OR-0 (the host API 1.11 stub files named below), merged into `main`. **Issue:** [#66353](https://github.com/stablyai/orca/issues/66353).

### What the user gets

The user can say "next tab", "previous tab", "close this tab", "reopen the tab I closed", "split right", "focus the next pane", "open Settings", "show the plugins page", "zoom in", "browser back" and so on. Today `commands.run` allows only 15 actions, mostly sidebar toggles.

### API

`commands.run` is unchanged in shape: `{ action }` → `{ ran: true }`, under `workspace:write`. Its action enum grows. Each new action has `since` `'1.4.310'` (host API 1.11). Add these `KeybindingActionId`s, from `src/shared/keybindings/types.ts`, as long as each one runs from a plugin in the normal terminal view:

- **Tabs:** `tab.nextAllTypes`, `tab.previousAllTypes`, `tab.nextSameType`, `tab.previousSameType`, `tab.previousRecent`, `tab.nextTerminal`, `tab.previousTerminal`, `tab.close`, `tab.reopenClosed`, `tab.moveLeft`, `tab.moveRight`, `tab.newTerminal`, `tab.newBrowser`
- **Panes:** `terminal.focusNextPane`, `terminal.focusPreviousPane`, `terminal.splitRight`, `terminal.splitDown`, `terminal.expandPane`, `terminal.equalizePaneSizes`, `terminal.toggleNativeChat`
- **Views:** `app.settings`, `view.plugins`, `dashboard.toggle`, `worktree.palette`, `worktree.quickOpen`, `floatingTerminal.toggle`, `floatingWorkspace.minimize`, `sidebar.childWorkspaces.toggle`, `zoom.in`, `zoom.out`, `zoom.reset`
- **Browser and editor:** `browser.back`, `browser.forward`, `browser.reload`, `editor.markdownPreview`, `editor.toggleChangesView`

Never add destructive or bulk actions: `workspace.delete`, `tab.closeAll`, `fileExplorer.delete`, `app.forceReload`, `terminal.clear`, `terminal.closePane`. Don't add actions that need an argument (`tab.selectByIndex`) either.

### Files

Paths are relative to `/home/john230/Projects/orca-dev`:

- `src/shared/plugins/contributions/plugin-command-actions.ts`: append the actions to `PLUGIN_RUNNABLE_ACTION_IDS`, and add each to `PLUGIN_RUNNABLE_ACTION_SINCE` with `'1.4.310'`. Import that string from `src/shared/plugins/workers/plugin-host-api-1-11.ts` (`PLUGIN_HOST_API_1_11_SINCE`). Don't change `PLUGIN_COMMAND_ALIAS_ACTION_IDS`.
- `src/shared/plugins/workers/plugin-host-api-workspace-methods.ts`, only if needed: if the reference generator or the engines check needs a per-value `since` for enum members, attach it the way `plugin-command-contribution.ts` does with `PLUGIN_ENUM_SINCE_KEY`. Otherwise leave this file alone.
- Generated: `resources/plugins/types/orca-host.d.ts` and the reference docs.

### Rules for orca-dev

- Work in your own worktree of `/home/john230/Projects/orca-dev`, on a branch `feat/OR-4` from `main`. Read `AGENTS.md` first.
- Change only the files listed under **Files**. If you need another file, stop and ask the coordinator.
- Never run raw `tsc`. Use `pnpm tc:node`, `pnpm tc:web` and `pnpm tc:cli`. Finish with `pnpm check:changed`.
- Launch the app only as `ORCA_BACKGROUND_LAUNCH=1 pnpm dev`, and never focus or show its window.
- Regenerate generated files with `pnpm generate:plugin-author-typings` and `pnpm generate:plugin-authoring-skill-references`, and commit the result. On a merge conflict in a generated file, regenerate; never hand-merge.
- Add no unit tests.

### Acceptance criteria

- Every added action runs from the probe plugin in a workspace with two terminal tabs, a split and a browser tab, and visibly does its job (CDP screenshot before and after). Any action that answers `unavailable` ("cannot run in this view") in that setup is removed from the list and named in your report, with the reason.
- `orca-host.d.ts` lists the new actions.
- A plugin whose `engines.orca` is below 1.4.310 and which calls a new action is flagged by `pnpm validate:plugin`, the way older-floor checks already work. If the validator has no such check for `commands.run` actions, say so in your report; don't add one.
- `pnpm check:changed` passes.

### How to test

Use the probe plugin below with capability `workspace:write`. Run `commands.run {action}` once for each action, with a CDP screenshot before and after.

**Probe plugin.** Make a scratch folder outside the repo, e.g. `/tmp/OR-4-probe`, with two files:

- `orca-plugin.json`: `{"manifestVersion":2,"id":"probe","name":"Probe","version":"0.0.1","description":"Probe","engines":{"orca":">=1.4.246"},"pluginApi":1,"execution":"trusted-worker","main":"worker.mjs","capabilities":[{"kind":"workspace:write"}]}`
- `worker.mjs`: `export default async function activate(orca) { orca.panels.handle('call', ({ method, params }) => orca.host.call(method, params)) }`

Then:

1. Run `pnpm run build:cli` once.
2. Start the app in the background with `ORCA_BACKGROUND_LAUNCH=1 pnpm dev`.
3. Run `node config/scripts/development/launch/orca-dev.mjs plugin dev load /tmp/OR-4-probe`, and approve it.
4. Call `node config/scripts/development/launch/orca-dev.mjs plugin dev request /tmp/OR-4-probe call --data '{"method":"commands.run","params":{"action":"tab.nextAllTypes"}}'`.
5. Look at the window only through CDP screenshots (the `$electron` skill).

---

## OR-5: Settings pages: list and open

**Size:** M. **Depends on:** OR-0 (the host API 1.11 stub files named below), merged into `main`. **Issue:** [#66353](https://github.com/stablyai/orca/issues/66353) (the Settings part).

### What the user gets

The user can say "open voice settings", "show me the appearance settings" or "settings for the voice chat plugin". Today plugins can't open Settings at all, and can't list its pages.

### API

Both methods are `since: 11`, worker only.

**`settings.pages`.** Capability `null`, `mutation: false`, `scope: 'desktop'`.

```ts
params?: {}
result: { pages: Array<{ id: string; title: string; group: string | null; keywords: string[] }> }
// id: a Settings navigation target ('general', 'appearance', 'voice', 'agents', 'plugins', …),
//     or 'plugin:<pluginKey>' for a plugin's own settings section
// title/group: what Settings' sidebar shows; keywords: its search keywords, at most 20
```

**`settings.open`.** Capability `workspace:write`, `mutation: true`, `scope: 'desktop'`.

```ts
params?: { page?: string }   // default: Settings' default page
result: { opened: true; page: string }
```

`action_failed` "no settings page has this id" for an unknown id.

### Files

Paths are relative to `/home/john230/Projects/orca-dev`:

- `src/shared/plugins/workers/plugin-host-api-settings-pages.ts`: fill `PLUGIN_SETTINGS_PAGES_API` with both specs. Copy the `spec({...})` style of `plugin-host-api-agent-history.ts`.
- `src/main/plugins/workers/host-api/plugin-host-settings-pages-bindings.ts`: fill `PLUGIN_SETTINGS_PAGES_HANDLERS`. Both call `pluginHostRenderer(ctx.services).extension('settings.pages' | 'settings.open', params)`, imported from `./plugin-host-runtime-call`, and validate the result. `settings.open` calls `ctx.scope.assertActive()` first.
- `src/renderer/src/components/settings/navigation/settings-navigation-types.ts`: export `SETTINGS_NAV_TARGETS`. Change nothing else.
- `src/renderer/src/components/plugins/view/extensions/settings-pages.ts`: fill the two handlers.
  - **Pages:** use `SETTINGS_NAV_TARGETS`, with titles, groups and keywords from the Settings navigation metadata (`build-settings-navigation-metadata.ts`, `settings-navigation-*-sections.ts`, `useSettingsNavigationMetadata.ts` in the same folder). That metadata is built for React, so call the non-hook builder with the store state. Leave out targets the sidebar hides in this profile; for example, `floating-workspace` is hidden unless `isFloatingWorkspaceInSettings`. Add one `plugin:<key>` page per enabled plugin that contributes settings. See how `open-plugins-settings.ts` and the plugin settings sections are reached.
  - **Open:** call `state.openSettingsTarget({ pane, repoId: null })` and then `state.openSettingsPage()`, as `open-plugins-settings.ts` does. For a plugin page, use whatever target opens that plugin's section (`rg "pluginKey" src/renderer/src/components/settings/plugins`).

### Rules for orca-dev

- Work in your own worktree of `/home/john230/Projects/orca-dev`, on a branch `feat/OR-5` from `main`. Read `AGENTS.md` first.
- Change only the files listed under **Files**. If you need another file, stop and ask the coordinator.
- Never run raw `tsc`. Use `pnpm tc:node`, `pnpm tc:web` and `pnpm tc:cli`. Iterate with `pnpm exec oxlint <files>` and `pnpm exec oxfmt --write <files>`. Finish with `pnpm check:changed`.
- Launch the app only as `ORCA_BACKGROUND_LAUNCH=1 pnpm dev`, and never focus or show its window.
- Regenerate generated files with `pnpm generate:plugin-author-typings` and `pnpm generate:plugin-authoring-skill-references`, and commit the result. On a merge conflict in a generated file, regenerate; never hand-merge.
- Add no unit tests.

### Acceptance criteria

- `settings.pages` returns every page the Settings sidebar shows, with matching titles. Compare against a CDP screenshot of Settings. The list includes at least one `plugin:` page when a plugin with settings is installed.
- `settings.open {page: 'voice'}` shows Settings on the Voice page, and `{page: 'plugin:<key>'}` on that plugin's section (CDP screenshots).
- `settings.open {}` shows Settings on its default page.
- An unknown page gives `action_failed`, and Settings doesn't open.
- Settings' Back still returns to the previous view.
- `pnpm check:changed` passes.

### How to test

Use the probe plugin below with capability `workspace:write`. Call `settings.pages {}`, then `settings.open` for three pages, with CDP screenshots.

**Probe plugin.** Make a scratch folder outside the repo, e.g. `/tmp/OR-5-probe`, with two files:

- `orca-plugin.json`: `{"manifestVersion":2,"id":"probe","name":"Probe","version":"0.0.1","description":"Probe","engines":{"orca":">=1.4.246"},"pluginApi":1,"execution":"trusted-worker","main":"worker.mjs","capabilities":[{"kind":"workspace:write"}]}`
- `worker.mjs`: `export default async function activate(orca) { orca.panels.handle('call', ({ method, params }) => orca.host.call(method, params)) }`

Then:

1. Run `pnpm run build:cli` once.
2. Start the app in the background with `ORCA_BACKGROUND_LAUNCH=1 pnpm dev`.
3. Run `node config/scripts/development/launch/orca-dev.mjs plugin dev load /tmp/OR-5-probe`, and approve it.
4. Call `node config/scripts/development/launch/orca-dev.mjs plugin dev request /tmp/OR-5-probe call --data '{"method":"settings.open","params":{"page":"voice"}}'`.
5. Look at the window only through CDP screenshots (the `$electron` skill).

---

## OR-6: Command catalog: list and run palette commands, including other plugins'

**Size:** M. **Depends on:** OR-0 (the host API 1.11 stub files named below), merged into `main`. **Issue:** [#66354](https://github.com/stablyai/orca/issues/66354).

### What the user gets

- Voice navigation can offer everything the command palette offers: Orca's own runnable actions and every enabled plugin's commands, by title. "Run the voice chat pin command" works.
- One plugin can call another plugin's command, with arguments, and get its result back, if that command opts in. This is how the voice-chat plugin hands a navigation utterance to the voice-nav plugin (`plugin:local.voice-nav/voice-nav.go`) and speaks the answer.

Today a plugin can't list palette commands or run another plugin's command.

### API

Both methods are `since: 11`, worker only.

**`commands.list`.** Capability `null`, `mutation: false`, `scope: 'desktop'`.

```ts
params?: {}
result: {
  commands: Array<{
    id: string            // built-in: the action id ('sidebar.ports.toggle');
                          // plugin: 'plugin:<pluginKey>/<commandId>' (as pluginCommandKeybindingActionId forms it)
    title: string         // what the palette shows
    source: 'orca' | 'plugin'
    pluginKey: string | null
    callable: boolean     // true: commands.execute may pass args and gets the result
  }>                      // at most 1000
}
```

Built-ins are exactly `PLUGIN_RUNNABLE_ACTION_IDS`, from `src/shared/plugins/contributions/plugin-command-actions.ts`, with their `title` taken from the keybinding definitions (`src/shared/keybindings/definitions-core-*.ts`). Plugin commands are the enabled plugins' worker commands, as the palette lists them.

**`commands.execute`.** Capability `workspace:write`, `mutation: true`, `scope: 'desktop'`.

```ts
params: { command: string; args?: JsonValue }   // args only for a callable plugin command
result: { result: JsonValue | null }              // the command handler's return value (null for built-ins)
```

- A built-in id runs exactly like `commands.run`: Orca's own action, never a plugin's replacement of it.
- A plugin command runs through the same path as the palette (`pluginService.invokeCommand`).
- `args` and a returned result are allowed only when the target command declares `"callableByPlugins": true` in its manifest. Otherwise `args` is refused with `invalid_params`, and the result is `null`.
- A plugin can't run its own commands this way. It gets `invalid_params` "call your own handler directly".
- Results larger than 256 KiB of JSON give `too_large`.
- The timeout is 30 s, giving `timeout`.

**Manifest: `contributes.commands[].callableByPlugins?: boolean`**, default `false`, since `'1.4.310'`.

### Files

Paths are relative to `/home/john230/Projects/orca-dev`:

- `src/shared/plugins/workers/plugin-host-api-command-catalog.ts`: fill `PLUGIN_COMMAND_CATALOG_API` with both specs. Copy the `spec({...})` style of `plugin-host-api-agent-history.ts`. Use the `PluginJsonValue` schema from `plugin-host-api-storage-schemas.ts` for `args` and `result`.
- `src/main/plugins/commands/plugin-command-catalog-sink.ts` (new), a module-level sink like `setPluginHostRendererRequest` in `src/main/plugins/view/plugin-host-renderer-actions.ts`:

  ```ts
  export type PluginCommandCatalogSink = {
    list(): Array<{ pluginKey: string; commandId: string; title: string; callableByPlugins: boolean }>
    invoke(pluginKey: string, commandId: string, args: unknown): Promise<unknown>
  }
  export function setPluginCommandCatalogSink(sink: PluginCommandCatalogSink | null): void
  export function getPluginCommandCatalogSink(): PluginCommandCatalogSink | null
  ```

- `src/main/plugins/plugin-service.ts`: in the constructor, call `setPluginCommandCatalogSink`:
  - `list` reads `this` service's command registry (`PluginCommandRegistry.list()` in `src/main/plugins/commands/plugin-command-registry.ts`), worker commands only.
  - `invoke` is `this.invokeCommand(pluginKey, commandId, args)`.

  Clear the sink in `dispose()`.
- `src/main/plugins/workers/host-api/plugin-host-command-catalog-bindings.ts`: fill `PLUGIN_COMMAND_CATALOG_HANDLERS`. Built-ins run through `pluginHostRenderer(ctx.services).runAction(action)`, imported from `./plugin-host-runtime-call`, with `claimPluginReplacedActionRun` (`src/main/plugins/commands/plugin-command-replacement-deadline.ts`) exactly as `commands.run` does in `plugin-host-workspace-method-bindings.ts`. Read that file, but don't edit it. Without a sink, answer `unavailable`.
- `src/shared/plugins/contributions/plugin-command-contribution.ts`: add the optional `callableByPlugins` boolean to the command schema, with its since `'1.4.310'` (`PLUGIN_HOST_API_1_11_SINCE` from `src/shared/plugins/workers/plugin-host-api-1-11.ts`), following how other optional command fields declare theirs. Make sure `PluginCommandRegistry` carries it through; if that needs `plugin-command-registry.ts`, add that file and name it in your report.
- Generated: run `pnpm generate:plugin-schemas` as well as the two generators below, and commit the outputs.

### Rules for orca-dev

- Work in your own worktree of `/home/john230/Projects/orca-dev`, on a branch `feat/OR-6` from `main`. Read `AGENTS.md` first.
- Change only the files listed under **Files**. If you need another file, stop and ask the coordinator.
- Never run raw `tsc`. Use `pnpm tc:node`, `pnpm tc:web` and `pnpm tc:cli`. Iterate with `pnpm test <file.test.ts> --maxWorkers=2`, `pnpm exec oxlint <files>` and `pnpm exec oxfmt --write <files>`. Finish with `pnpm check:changed`.
- Launch the app only as `ORCA_BACKGROUND_LAUNCH=1 pnpm dev`, and never focus or show its window.
- Regenerate generated files with `pnpm generate:plugin-author-typings` and `pnpm generate:plugin-authoring-skill-references`, and commit the result. On a merge conflict in a generated file, regenerate; never hand-merge.
- This is a security boundary, so add **one** unit test next to the binding. It must show that `commands.execute` refuses `args` to a command without `callableByPlugins`, and refuses a plugin's own command. Use real code with minimal fakes. No other tests.

### Acceptance criteria

- `commands.list` returns every runnable built-in with its palette title, and every enabled plugin's worker commands, with `callable` set from the manifest.
- `commands.execute {command: 'sidebar.ports.toggle'}` toggles the ports sidebar.
- A second probe plugin, B, declares command `b.echo` with `"callableByPlugins": true`, and its handler returns its args. From probe A, `commands.execute {command: 'plugin:<B key>/b.echo', args: {x: 1}}` returns `{ result: {x: 1} }`.
- Without `callableByPlugins`, the same call with `args` gives `invalid_params`, and without `args` it runs and returns `{ result: null }`.
- Calling one's own command gives `invalid_params`.
- `pnpm validate:plugin` accepts `callableByPlugins` and flags it under `engines.orca` below 1.4.310.
- `pnpm check:changed` passes, including the new test.

### How to test

Use two probe plugins, made as described below. Probe B's `orca-plugin.json` adds `"contributes":{"commands":[{"id":"b.echo","title":"B: echo","callableByPlugins":true}]}`, and its `worker.mjs` registers `orca.commands.register('b.echo', async (args) => args)`. Call through probe A.

**Probe plugin.** Make a scratch folder outside the repo, e.g. `/tmp/OR-6-probe`, with two files:

- `orca-plugin.json`: `{"manifestVersion":2,"id":"probe","name":"Probe","version":"0.0.1","description":"Probe","engines":{"orca":">=1.4.310"},"pluginApi":1,"execution":"trusted-worker","main":"worker.mjs","capabilities":[{"kind":"workspace:write"}]}`
- `worker.mjs`: `export default async function activate(orca) { orca.panels.handle('call', ({ method, params }) => orca.host.call(method, params)) }`

Then:

1. Run `pnpm run build:cli` once.
2. Start the app in the background with `ORCA_BACKGROUND_LAUNCH=1 pnpm dev`.
3. Run `node config/scripts/development/launch/orca-dev.mjs plugin dev load /tmp/OR-6-probe`, and approve it.
4. Call `node config/scripts/development/launch/orca-dev.mjs plugin dev request /tmp/OR-6-probe call --data '{"method":"commands.list","params":{}}'`.
5. Look at the window only through CDP screenshots (the `$electron` skill).

---

## OR-7: Open a plugin panel

**Size:** S. **Depends on:** OR-0 (the host API 1.11 stub files named below), merged into `main`. **Issue:** [#66354](https://github.com/stablyai/orca/issues/66354) (the panel part).

### What the user gets

The user can say "open the voice panel" or "show the voice nav panel". The CLI can already do this (`orca plugin open`), but plugins have no host method for it.

### API

The host method is `plugin.openPanel`, worker only, capability `workspace:write`, `mutation: true`, `scope: 'desktop'`, `since: 11`.

```ts
params: { pluginKey: string; panelId: string }
result: { opened: true }
```

- `action_failed` "no enabled plugin has this panel" when the plugin isn't enabled or doesn't contribute that panel.
- `unavailable` without a window.

Plugins learn the panels from `commands.list`, or from a known key. No listing method is added here.

### Files

Paths are relative to `/home/john230/Projects/orca-dev`:

- `src/shared/plugins/workers/plugin-host-api-plugin-panels.ts`: fill `PLUGIN_PANEL_OPEN_API` with the spec. Copy the `spec({...})` style of `plugin-host-api-agent-history.ts`.
- `src/main/plugins/workers/host-api/plugin-host-plugin-panel-bindings.ts`: fill `PLUGIN_PANEL_OPEN_HANDLERS`. The binding:
  1. Calls `ctx.scope.assertActive()`.
  2. Checks that the target plugin is enabled and contributes `panelId`. Find how `orca plugin open` checks this: `rg "'plugin open'" src/cli/plugins` and follow it to the main-side handler, then reuse that lookup; don't copy it.
  3. Calls `pluginHostRenderer(ctx.services).openPanel(pluginKey, panelId)`, imported from `./plugin-host-runtime-call`.

### Rules for orca-dev

- Work in your own worktree of `/home/john230/Projects/orca-dev`, on a branch `feat/OR-7` from `main`. Read `AGENTS.md` first.
- Change only the files listed under **Files**. If you need another file, stop and ask the coordinator.
- Never run raw `tsc`. Use `pnpm tc:node`, `pnpm tc:web` and `pnpm tc:cli`. Finish with `pnpm check:changed`.
- Launch the app only as `ORCA_BACKGROUND_LAUNCH=1 pnpm dev`, and never focus or show its window.
- Regenerate generated files with `pnpm generate:plugin-author-typings` and `pnpm generate:plugin-authoring-skill-references`, and commit the result. On a merge conflict in a generated file, regenerate; never hand-merge.
- Add no unit tests.

### Acceptance criteria

- `plugin.openPanel` for `examples/plugins/hello-worker-panel`'s panel `tasks` shows that panel (CDP screenshot).
- An unknown panel or plugin gives `action_failed`.
- `pnpm check:changed` passes.

### How to test

Load `examples/plugins/hello-worker-panel` as a dev plugin as well as the probe below, and use capability `workspace:write`. Call `plugin.openPanel {pluginKey: '<its key>', panelId: 'tasks'}`. `plugin dev load` prints the key.

**Probe plugin.** Make a scratch folder outside the repo, e.g. `/tmp/OR-7-probe`, with two files:

- `orca-plugin.json`: `{"manifestVersion":2,"id":"probe","name":"Probe","version":"0.0.1","description":"Probe","engines":{"orca":">=1.4.246"},"pluginApi":1,"execution":"trusted-worker","main":"worker.mjs","capabilities":[{"kind":"workspace:write"}]}`
- `worker.mjs`: `export default async function activate(orca) { orca.panels.handle('call', ({ method, params }) => orca.host.call(method, params)) }`

Then:

1. Run `pnpm run build:cli` once.
2. Start the app in the background with `ORCA_BACKGROUND_LAUNCH=1 pnpm dev`.
3. Run `node config/scripts/development/launch/orca-dev.mjs plugin dev load /tmp/OR-7-probe`, and approve it.
4. Call `node config/scripts/development/launch/orca-dev.mjs plugin dev request /tmp/OR-7-probe call --data '{"method":"plugin.openPanel","params":{"pluginKey":"…","panelId":"tasks"}}'`.
5. Look at the window only through CDP screenshots (the `$electron` skill).

---

## OR-8: Answer an agent's approval or question

**Size:** M. **Depends on:** OR-0 (the host API 1.11 stub files named below), merged into `main`. **Issue:** [#33462](https://github.com/stablyai/orca/issues/33462). The issue asks for the CLI; the owner asked for a host method too, and this feature adds only the host method.

### What the user gets

While talking to a coding agent by voice, the user can say "approve that", "allow it once" or "answer option two" when the agent is waiting on an approval or a question. They don't have to reach for the mouse. Voice-nav reads what is pending, lets the decision model match the answer to the offered options, and sends it.

### API

Both methods are `since: 11`, worker only.

**`agent.pendingPrompt`.** Capability `agent:read`, `mutation: false`, `scope: 'any-workspace'`.

```ts
params: { orcaSessionId: string }            // as agents.list / `orca agent list` give it
result: {
  pending: null | {
    promptId: string                          // what agent.respond takes
    kind: 'approval' | 'question'
    title: string                             // the tool or question text, ≤ 2000 chars
    options: Array<{ id: string; label: string }>  // approval: allow once / always / deny …; question: its choices
    allowsText: boolean                       // a free-text answer is accepted
  }
}
```

**`agent.respond`.** Capability `agent:launch`, `mutation: true`, `scope: 'any-workspace'`.

```ts
params: { orcaSessionId: string; promptId: string; optionId?: string; text?: string }  // one of optionId/text
result: { answered: true }
```

`conflict` "the prompt is no longer waiting" when the prompt was already answered or has gone.

### Files

Paths are relative to `/home/john230/Projects/orca-dev`:

- `src/shared/plugins/workers/plugin-host-api-agent-respond.ts`: fill `PLUGIN_AGENT_RESPOND_API` with both specs. Copy the `spec({...})` style of `plugin-host-api-agent-history.ts`.
- `src/main/plugins/workers/host-api/plugin-host-agent-respond-bindings.ts`: fill `PLUGIN_AGENT_RESPOND_HANDLERS`. Both bindings call `pluginHostRenderer(ctx.services).extension('agent.pendingPrompt' | 'agent.respond', params)`, imported from `./plugin-host-runtime-call`, and validate the result. `agent.respond` calls `ctx.scope.assertActive()` first.

  The window is used because it already answers prompts for chats on every host it shows, paired servers included. The runtime's own methods (`agentSession.respondToApproval` and `agentSession.respondToQuestion`, in `src/main/runtime/rpc/methods/structured-sessions/conversation/structured-agent-session-prompt-response.ts`) only reach this machine's runtime.
- `src/renderer/src/components/plugins/view/extensions/agent-respond.ts`: fill the two handlers. Find the store state and the actions the chat UI uses to show and answer an approval or a question: `rg "respondToApproval|respondToQuestion" src/renderer/src`. Read the pending prompt for the chat whose `orcaSessionId` matches, and answer through the same action the chat's buttons call, so that every host works the way the UI does. Map the UI's options to `{id, label}` with stable ids, taken from the prompt's own option ids.

### Rules for orca-dev

- Work in your own worktree of `/home/john230/Projects/orca-dev`, on a branch `feat/OR-8` from `main`. Read `AGENTS.md` first.
- Change only the files listed under **Files**. If you need another file, stop and ask the coordinator.
- Never run raw `tsc`. Use `pnpm tc:node`, `pnpm tc:web` and `pnpm tc:cli`. Iterate with `pnpm exec oxlint <files>` and `pnpm exec oxfmt --write <files>`. Finish with `pnpm check:changed`.
- Launch the app only as `ORCA_BACKGROUND_LAUNCH=1 pnpm dev`, and never focus or show its window.
- Regenerate generated files with `pnpm generate:plugin-author-typings` and `pnpm generate:plugin-authoring-skill-references`, and commit the result. On a merge conflict in a generated file, regenerate; never hand-merge.
- Add no unit tests.

### Acceptance criteria

1. Start a chat whose agent asks for approval, for example by asking it to run a shell command in a mode that requires approval. `agent.pendingPrompt` then returns `kind: 'approval'` with the options the chat shows.
2. `agent.respond` with "allow once" makes the agent continue, and the chat shows it was answered (CDP screenshot).
3. The same works for a question prompt with choices.
4. Answering twice gives `conflict` the second time.
5. With nothing pending, `agent.pendingPrompt` returns `{ pending: null }`.
6. This works for a chat on a paired server when the desktop shows one. If no server can be paired in your setup, say so.
7. `pnpm check:changed` passes.

### How to test

Use the probe plugin below with capabilities `agent:read`, `agent:launch` and `workspace:read`. Find the chat's id with `agents.list {}`.

**Probe plugin.** Make a scratch folder outside the repo, e.g. `/tmp/OR-8-probe`, with two files:

- `orca-plugin.json`: `{"manifestVersion":2,"id":"probe","name":"Probe","version":"0.0.1","description":"Probe","engines":{"orca":">=1.4.246"},"pluginApi":1,"execution":"trusted-worker","main":"worker.mjs","capabilities":[{"kind":"agent:read"},{"kind":"agent:launch"},{"kind":"workspace:read"}]}`
- `worker.mjs`: `export default async function activate(orca) { orca.panels.handle('call', ({ method, params }) => orca.host.call(method, params)) }`

Then:

1. Run `pnpm run build:cli` once.
2. Start the app in the background with `ORCA_BACKGROUND_LAUNCH=1 pnpm dev`.
3. Run `node config/scripts/development/launch/orca-dev.mjs plugin dev load /tmp/OR-8-probe`, and approve it.
4. Call `node config/scripts/development/launch/orca-dev.mjs plugin dev request /tmp/OR-8-probe call --data '{"method":"agent.pendingPrompt","params":{"orcaSessionId":"…"}}'`.
5. Look at the window only through CDP screenshots (the `$electron` skill).

---

## OR-9: Read UI state

**Size:** S. **Depends on:** OR-0 (the host API 1.11 stub files named below), merged into `main`.

### What the user gets

"Open the ports panel" opens it, and does nothing if it's already open. "Close the sidebar" closes it, and doesn't open it when it was already closed. Today `commands.run` only has toggles, and a plugin can't see what is open, so voice can only toggle blindly.

### API

The host method is `ui.readState`, worker and panels, capability `null`, `mutation: false`, `scope: 'desktop'`, `since: 11`.

```ts
params?: {}
result: {
  view: string                     // the top-level view: 'terminal', 'settings', 'tasks', … (the store's activeView)
  leftSidebarOpen: boolean
  rightSidebarOpen: boolean
  rightSidebarTab: string | null   // 'explorer' | 'search' | 'sourceControl' | 'checks' | 'ports' | … as the store names it
  floatingWorkspaceMaximized: boolean | null   // null when no floating workspace exists
  settingsPage: string | null      // the Settings page shown, when view is 'settings'
}
```

### Files

Paths are relative to `/home/john230/Projects/orca-dev`:

- `src/shared/plugins/workers/plugin-host-api-ui-state.ts`: fill `PLUGIN_UI_STATE_API` with the spec. Copy the `spec({...})` style of `plugin-host-api-agent-history.ts`.
- `src/main/plugins/workers/host-api/plugin-host-ui-state-bindings.ts`: fill `PLUGIN_UI_STATE_HANDLERS`. It calls `pluginHostRenderer(ctx.services).extension('ui.readState', {})`, imported from `./plugin-host-runtime-call`, and validates the result.
- `src/renderer/src/components/plugins/view/extensions/ui-state.ts`: fill `handlers['ui.readState']` from `useAppStore.getState()`:
  - `activeView`, `sidebarOpen`, `rightSidebarOpen` and `rightSidebarTab` come from the UI slice in `src/renderer/src/store/slices/ui/`.
  - `settingsNavigationTarget` gives the Settings page.
  - Floating-workspace state comes from its slice: `rg "floatingWorkspace" src/renderer/src/store/slices -l`.

  Return plain JSON only.

### Rules for orca-dev

- Work in your own worktree of `/home/john230/Projects/orca-dev`, on a branch `feat/OR-9` from `main`. Read `AGENTS.md` first.
- Change only the files listed under **Files**. If you need another file, stop and ask the coordinator.
- Never run raw `tsc`. Use `pnpm tc:node`, `pnpm tc:web` and `pnpm tc:cli`. Finish with `pnpm check:changed`.
- Launch the app only as `ORCA_BACKGROUND_LAUNCH=1 pnpm dev`, and never focus or show its window.
- Regenerate generated files with `pnpm generate:plugin-author-typings` and `pnpm generate:plugin-authoring-skill-references`, and commit the result. On a merge conflict in a generated file, regenerate; never hand-merge.
- Add no unit tests.

### Acceptance criteria

- After `commands.run {action: 'sidebar.ports.toggle'}`, `ui.readState` shows `rightSidebarOpen: true, rightSidebarTab: 'ports'`. After a second toggle, it shows the sidebar closed or on another tab, matching CDP screenshots.
- `sidebar.left.toggle` flips `leftSidebarOpen`.
- With Settings open on Voice, the result has `view: 'settings'` and `settingsPage: 'voice'`.
- `pnpm check:changed` passes.

### How to test

Use the probe plugin below with capability `workspace:write`. Alternate `commands.run` and `ui.readState`, taking CDP screenshots.

**Probe plugin.** Make a scratch folder outside the repo, e.g. `/tmp/OR-9-probe`, with two files:

- `orca-plugin.json`: `{"manifestVersion":2,"id":"probe","name":"Probe","version":"0.0.1","description":"Probe","engines":{"orca":">=1.4.246"},"pluginApi":1,"execution":"trusted-worker","main":"worker.mjs","capabilities":[{"kind":"workspace:write"}]}`
- `worker.mjs`: `export default async function activate(orca) { orca.panels.handle('call', ({ method, params }) => orca.host.call(method, params)) }`

Then:

1. Run `pnpm run build:cli` once.
2. Start the app in the background with `ORCA_BACKGROUND_LAUNCH=1 pnpm dev`.
3. Run `node config/scripts/development/launch/orca-dev.mjs plugin dev load /tmp/OR-9-probe`, and approve it.
4. Call `node config/scripts/development/launch/orca-dev.mjs plugin dev request /tmp/OR-9-probe call --data '{"method":"ui.readState","params":{}}'`.
5. Look at the window only through CDP screenshots (the `$electron` skill).

---

## OR-10: App version in the host API

**Size:** S. **Depends on:** OR-0 (the host API 1.11 stub files named below), merged into `main`.

### What the user gets

Nothing visible. Voice-nav rebuilds its navigation map when Orca updates. Today the worker has no reliable way to know Orca's version:

- `ORCA_APP_VERSION` is filtered out of the worker's environment.
- `orca` on PATH is GNOME's screen reader on Linux. The spike once read version "2.62.2" from it.
- The workaround runs `<ORCA_USER_DATA_PATH>/linux-orca-cli-shim/orca --version`.

### API

The host method is `app.info`, worker and panels, capability `null`, `mutation: false`, `scope: 'plugin-private'`, `since: 11`.

```ts
params?: {}
result: {
  version: string          // the Orca app version, e.g. '1.4.310'; '0.0.0-dev' in a dev build without one
  hostVersion: string      // the version plugins are gated against (pluginHostVersion)
  hostApi: { major: number; minor: number }
  platform: 'darwin' | 'linux' | 'win32'
  surface: 'desktop' | 'server'   // headless serve answers 'server'
}
```

### Files

Paths are relative to `/home/john230/Projects/orca-dev`:

- `src/shared/plugins/workers/plugin-host-api-app-info.ts`: fill `PLUGIN_APP_INFO_API` with the spec. Copy the `spec({...})` style of `plugin-host-api-agent-history.ts`.
- `src/main/plugins/workers/host-api/plugin-host-app-info-bindings.ts`: fill `PLUGIN_APP_INFO_HANDLERS`:
  - `version`: `process.env.ORCA_APP_VERSION?.trim() || '0.0.0-dev'`, which main sets.
  - `hostVersion`: `pluginHostVersion(version)` from `src/shared/plugins/installation/plugin-host-version.ts`.
  - `hostApi`: the same major/minor `orca.api` reports. Find where it is computed: `rg "pluginHostApiMinor|api.minor|PLUGIN_HOST_API_MINOR" src/shared/plugins/workers src/main/plugins`.
  - `platform`: `process.platform`.
  - `surface`: `'desktop'` when `services.renderer` is present, else `'server'`.

  Keep the file free of Electron imports.

### Rules for orca-dev

- Work in your own worktree of `/home/john230/Projects/orca-dev`, on a branch `feat/OR-10` from `main`. Read `AGENTS.md` first.
- Change only the files listed under **Files**. If you need another file, stop and ask the coordinator.
- Never run raw `tsc`. Use `pnpm tc:node`, `pnpm tc:web` and `pnpm tc:cli`. Finish with `pnpm check:changed`.
- Launch the app only as `ORCA_BACKGROUND_LAUNCH=1 pnpm dev`, and never focus or show its window.
- Regenerate generated files with `pnpm generate:plugin-author-typings` and `pnpm generate:plugin-authoring-skill-references`, and commit the result. On a merge conflict in a generated file, regenerate; never hand-merge.
- Add no unit tests.

### Acceptance criteria

- In the dev app, `app.info` returns the version and host API that `node config/scripts/development/launch/orca-dev.mjs --version` and `orca.api` report, and `surface: 'desktop'`.
- No Electron import appears in the binding file.
- `pnpm check:changed` passes.

### How to test

Use the probe plugin below with no capabilities: `"capabilities": []`.

**Probe plugin.** Make a scratch folder outside the repo, e.g. `/tmp/OR-10-probe`, with two files:

- `orca-plugin.json`: `{"manifestVersion":2,"id":"probe","name":"Probe","version":"0.0.1","description":"Probe","engines":{"orca":">=1.4.246"},"pluginApi":1,"execution":"trusted-worker","main":"worker.mjs","capabilities":[]}`
- `worker.mjs`: `export default async function activate(orca) { orca.panels.handle('call', ({ method, params }) => orca.host.call(method, params)) }`

Then:

1. Run `pnpm run build:cli` once.
2. Start the app in the background with `ORCA_BACKGROUND_LAUNCH=1 pnpm dev`.
3. Run `node config/scripts/development/launch/orca-dev.mjs plugin dev load /tmp/OR-10-probe`, and approve it.
4. Call `node config/scripts/development/launch/orca-dev.mjs plugin dev request /tmp/OR-10-probe call --data '{"method":"app.info","params":{}}'`.

---

## OR-11: Projects: paired servers' projects and `project.open`

**Size:** M. **Depends on:** paired-server support in `workspace.list` and `workspace.open` (the port of upstream PR [#51918](https://github.com/stablyai/orca/pull/51918)) and the host API 1.11 stubs, both merged into the fork's `main`. **Issue:** [#51917](https://github.com/stablyai/orca/issues/51917).

### What the user gets

"Open the snowstorm project" goes to that project's most recently used workspace, wherever it lives, paired servers included. Today:

- `project.list` returns only this machine's projects.
- A paired server's workspace rows have `projectId: null`.
- There's no way to open a project, only a workspace.

### API

**`project.list`** (existing) adds each paired server's projects:

- `hostId` is `runtime:<encodeURIComponent(environmentId)>`, the same form `workspace.list` uses for those servers.
- `id` is `"<hostId>|<server repo id>"`.

`workspace.list` rows from a paired server then carry that `projectId` instead of `null`. No new params.

**`project.open`** (new). Worker only, capability `workspace:write`, `mutation: true`, `scope: 'desktop'`, `since: 11`.

```ts
params: { projectId: string }            // as project.list gives it
result: { opened: true; workspaceId: string }
```

It opens the project's most recently visited workspace in this window. Without one, it opens the most recently active one (`lastActivityAt`), then the project's main/primary worktree, then its folder workspace.

- `action_failed` "no project has this id" for an unknown id.
- `action_failed` "this project has no workspace" when it has none.

### Files

Paths are relative to `/home/john230/Projects/orca-dev`:

- `src/main/plugins/workers/host-api/plugin-host-workspace-list.ts`: in `listPluginProjects`, append the paired servers' projects, using the paired-runtime host helpers that the paired-server support added. Look in `src/main/plugins/workers/host-api/plugin-paired-runtime-hosts.ts`, `plugin-host-runtime-workspace-list.ts` and `plugin-runtime-workspace-id.ts`, and reuse their `runtime:` id helpers. In the paired rows of `workspace.list`, set `projectId`. Handle offline servers the way `workspace.list` does, by leaving them out. If `project.list`'s result schema has no `skippedHosts`, don't add one.
- `src/shared/plugins/workers/plugin-host-api-workspace-methods.ts`: only the doc comments of `project.list` and `workspace.list`'s `projectId`, to describe the paired rows.
- `src/shared/plugins/workers/plugin-host-api-project-open.ts`: fill `PLUGIN_PROJECT_OPEN_API` with the `project.open` spec. Copy the `spec({...})` style of `plugin-host-api-agent-history.ts`.
- `src/main/plugins/workers/host-api/plugin-host-project-open-bindings.ts`: fill `PLUGIN_PROJECT_OPEN_HANDLERS`. It:
  1. Calls `ctx.scope.assertActive()`.
  2. Calls `pluginHostRenderer(ctx.services).extension('project.open', { projectId })`, imported from `./plugin-host-runtime-call`.
  3. Validates the result.
- `src/renderer/src/components/plugins/view/extensions/project-open.ts`: fill `handlers['project.open']`:
  - Find the repo, local or paired. See how the sidebar groups worktrees by repo (`selectWorktreesByRepo` in `src/renderer/src/store/workspaces/catalog/workspace-record-fields.ts`) and how execution hosts are named (`src/shared/execution-host/execution-host.ts`).
  - Pick the workspace from visit recency (`src/renderer/src/lib/workspace/activation/worktree-visit-recency.ts`), with the fallbacks above.
  - Activate it with `activateWorktreeFromSidebar` (`src/renderer/src/lib/workspace/activation/sidebar-worktree-activation.ts`), or `activateAndRevealFolderWorkspaceWithOutcome` for a folder workspace.
  - Return the workspace id in `workspace.list`'s form.

### Rules for orca-dev

- Work in your own worktree of `/home/john230/Projects/orca-dev`, on a branch `feat/OR-11` from `main`. Read `AGENTS.md` first. Don't assume every workspace is a git worktree.
- Change only the files listed under **Files**. If you need another file, stop and ask the coordinator.
- Never run raw `tsc`. Use `pnpm tc:node`, `pnpm tc:web` and `pnpm tc:cli`. Iterate with `pnpm test <file.test.ts> --maxWorkers=2`, `pnpm exec oxlint <files>` and `pnpm exec oxfmt --write <files>`. Finish with `pnpm check:changed`.
- Launch the app only as `ORCA_BACKGROUND_LAUNCH=1 pnpm dev`, and never focus or show its window.
- Regenerate generated files with `pnpm generate:plugin-author-typings` and `pnpm generate:plugin-authoring-skill-references`, and commit the result. On a merge conflict in a generated file, regenerate; never hand-merge.
- If `plugin-host-workspace-list.test.ts` exists, extend it with one case: a paired project row and its workspace's `projectId` match. No other new tests.

### Acceptance criteria

- With a paired server, `project.list` includes its projects with `runtime:` host ids, and that server's `workspace.list` rows carry the matching `projectId`.
- `project.open` for a local project with two workspaces opens the one visited last (CDP screenshot). It does the same for a paired server's project.
- A project with no workspaces gives `action_failed`.
- An offline server's projects are left out without failing the call.
- `pnpm check:changed` passes.

### How to test

You need a paired server; ask the coordinator which one to pair the dev app with. Use the probe plugin below with capabilities `workspace:read` and `workspace:write`:

1. Call `project.list {}`.
2. Visit two workspaces of one project, in a known order.
3. Call `project.open {projectId}` and take a CDP screenshot.

**Probe plugin.** Make a scratch folder outside the repo, e.g. `/tmp/OR-11-probe`, with two files:

- `orca-plugin.json`: `{"manifestVersion":2,"id":"probe","name":"Probe","version":"0.0.1","description":"Probe","engines":{"orca":">=1.4.246"},"pluginApi":1,"execution":"trusted-worker","main":"worker.mjs","capabilities":[{"kind":"workspace:read"},{"kind":"workspace:write"}]}`
- `worker.mjs`: `export default async function activate(orca) { orca.panels.handle('call', ({ method, params }) => orca.host.call(method, params)) }`

Then:

1. Run `pnpm run build:cli` once.
2. Start the app in the background with `ORCA_BACKGROUND_LAUNCH=1 pnpm dev`.
3. Run `node config/scripts/development/launch/orca-dev.mjs plugin dev load /tmp/OR-11-probe`, and approve it.
4. Call `node config/scripts/development/launch/orca-dev.mjs plugin dev request /tmp/OR-11-probe call --data '{"method":"project.open","params":{"projectId":"…"}}'`.
5. Look at the window only through CDP screenshots (the `$electron` skill).

---

## OR-12: Maximize or restore the active pane

**Size:** M. **Depends on:** the fork's runnable-action list for `commands.run` (`PLUGIN_RUNNABLE_ACTION_IDS` in `src/shared/plugins/contributions/plugin-command-actions.ts`) and the tab and pane actions added to it, both merged into `main`. **Issue:** [#15505](https://github.com/stablyai/orca/issues/15505) ("Maximize/zoom the active pane (keyboard shortcut + right-click menu)").

### What the user gets

"Maximize this pane" and "restore the panes" work by voice, by keyboard and from the pane's right-click menu, for every pane kind: terminal, chat, editor and browser. Today only terminal panes can expand (`terminal.expandPane`, Mod+Shift+Enter, in the terminal scope).

### API

- A new keybinding action, `pane.toggleMaximize`. Its title is "Maximize / restore active pane", in group "Panes". The default binding is `Mod+Shift+Enter` if that doesn't conflict outside the terminal scope; otherwise propose one in your report.
- It's added to `PLUGIN_RUNNABLE_ACTION_IDS` with since `'1.4.310'`, so `commands.run {action: 'pane.toggleMaximize'}` works.
- Existing `terminal.expandPane` keeps working. Make it an alias that calls the same code for terminal panes, if that's simple; otherwise leave it.

### Files

Paths are relative to `/home/john230/Projects/orca-dev`:

- `src/shared/keybindings/types.ts`: add `'pane.toggleMaximize'` to `KeybindingActionId`.
- `src/shared/keybindings/definitions-core-4.ts`, next to `terminal.expandPane`: add the definition, with scope chosen so it works in any pane. Read how `scope` is matched in `src/shared/keybindings/effective.ts` and `window-shortcut-policy.ts`.
- `src/shared/keybindings/definitions.ts`: add the default binding, only if defaults live there.
- The handler: find how `terminal.expandPane` is implemented (`rg "expandPane" src/renderer/src`) and how tab groups and splits are laid out (`src/shared/workspace-layout/tab-groups/`, `src/renderer/src/store/slices/tabs/`). Implement maximize as "show only the focused group; remember the layout; restore it on the next toggle or when another group is focused". Put it in a new file, `src/renderer/src/lib/workspace/layout/pane-maximize.ts` (create the folder if needed), and wire it into the app command handlers (`src/renderer/src/lib/app-commands/app-command-handlers.ts`).
- The right-click menu entry on a pane's tab bar: find the existing tab context menu (`rg "ContextMenu" src/renderer/src/components/tab-bar -l`, or wherever the tab context menu lives) and add one item.
- `src/shared/plugins/contributions/plugin-command-actions.ts`: append `'pane.toggleMaximize'` to `PLUGIN_RUNNABLE_ACTION_IDS` and `PLUGIN_RUNNABLE_ACTION_SINCE`, with `PLUGIN_HOST_API_1_11_SINCE` from `src/shared/plugins/workers/plugin-host-api-1-11.ts`.

### Rules for orca-dev

- Work in your own worktree of `/home/john230/Projects/orca-dev`, on a branch `feat/OR-12` from `main`. Read `AGENTS.md`, `docs/STYLEGUIDE.md` (UI) and `docs/agents-md-refs/cross-platform-support.md` (shortcuts) first.
- Change only the files listed under **Files**, plus the tab-context-menu file you find, which you name in your report. If you need another file, stop and ask the coordinator.
- Never run raw `tsc`. Use `pnpm tc:node`, `pnpm tc:web` and `pnpm tc:cli`. Iterate with `pnpm exec oxlint <files>` and `pnpm exec oxfmt --write <files>`. Finish with `pnpm check:changed`.
- Launch the app only as `ORCA_BACKGROUND_LAUNCH=1 pnpm dev`, and never focus or show its window.
- Regenerate generated files with `pnpm generate:plugin-author-typings` and `pnpm generate:plugin-authoring-skill-references`, and commit the result. On a merge conflict in a generated file, regenerate; never hand-merge.
- Layout save and restore is state-machine logic: add one unit test that maximize then restore gives back the same group layout. No UI tests.

### Acceptance criteria

- In a workspace split into two groups (terminal | editor), `pane.toggleMaximize` by key, by menu and by `commands.run` shows only the focused group. Toggling again restores the exact split sizes (CDP screenshots).
- It works when the focused group is a chat, an editor and a browser.
- The maximized state isn't persisted across restarts, or, if it is, it restores correctly; say which in your report.
- `terminal.expandPane` still works.
- `pnpm check:changed` passes, including the new test.

### How to test

Use the probe plugin below with capability `workspace:write`. Call `commands.run {action:'pane.toggleMaximize'}` twice, taking CDP screenshots. Test the key and the menu through CDP input.

**Probe plugin.** Make a scratch folder outside the repo, e.g. `/tmp/OR-12-probe`, with two files:

- `orca-plugin.json`: `{"manifestVersion":2,"id":"probe","name":"Probe","version":"0.0.1","description":"Probe","engines":{"orca":">=1.4.246"},"pluginApi":1,"execution":"trusted-worker","main":"worker.mjs","capabilities":[{"kind":"workspace:write"}]}`
- `worker.mjs`: `export default async function activate(orca) { orca.panels.handle('call', ({ method, params }) => orca.host.call(method, params)) }`

Then:

1. Run `pnpm run build:cli` once.
2. Start the app in the background with `ORCA_BACKGROUND_LAUNCH=1 pnpm dev`.
3. Run `node config/scripts/development/launch/orca-dev.mjs plugin dev load /tmp/OR-12-probe`, and approve it.
4. Call `node config/scripts/development/launch/orca-dev.mjs plugin dev request /tmp/OR-12-probe call --data '{"method":"commands.run","params":{"action":"pane.toggleMaximize"}}'`.
5. Look at the window only through CDP screenshots (the `$electron` skill).

---

## DS-1: Decision server: case-safe labels for 52 options

**Size:** M. **Depends on:** nothing. **Where:** the GX10, in `~/Projects/qwen4-decision-serving` (`scripts/decide_shim.py`) and Infernix's `/v1/decide`. The server under test is `http://100.73.210.77:8094/v1`, model `Qwen4-35B-A3B-Decision`, owner `infernix`. You need a shell on the GX10; the repo isn't reachable from the desktop machine. If you don't have one, ask the coordinator.

### What the user gets

Voice navigation picks the right target even when it sits in options 27–52 of a menu. Today the server labels options by position: `A`–`Z`, then `a`–`z`. A target in a lowercase slot is usually read as its uppercase twin, the option exactly 26 places earlier. The voice-nav plugin measured this, picking a named fruit out of N options:

| Options | Target in slots 1–26 (A–Z) | Target in slots 27–52 (a–z) |
|---|---|---|
| 26 | 26/26 | — |
| 52 | 26/26 | **3/26**: picks the uppercase twin, e.g. "e" read as "E" |
| 58 | 26/26 | 10/32 |

The server also ignores the option keys the client sends (`o0`, `k0`, even `A`/`a`), and labels by position. In the plugin's real evaluation, three of five misses on one map were exactly this bug.

### API (unchanged in shape)

`POST /v1/decide`:

- Request: `{ model, state, questions: { <name>: { type: 'choice', instructions, criteria: { <key>: <text>, … } } } }`.
- Response: `{ answers: { <name>: { choice: <key>, probabilities?: { <key>: number }, confidence?: number } } }`.

Requirements:

1. Every one of up to **52** options must be readable with the same accuracy as slots 1–26. Pick one of these, measure it, and document why:
   - **(a)** A label alphabet of 52 labels that are each a **single token** in the model's tokenizer and have no case-folded or near-identical twin. Check each candidate with the tokenizer; candidates include `A`–`Z`, `0`–`9` and other single-token symbols or two-letter uppercase pairs.
   - **(b)** Score each option's full label sequence instead of one position's logits.
   - **(c)** Reserved option tokens, if the served model has them.
2. `choice` and the keys of `probabilities` must be the **client's keys**, exactly as sent.
3. More options than the server supports is answered with HTTP 400 and `{ error: { code: 'too_many_options', max: <n> } }`, never silently truncated or relabelled.
4. `GET /v1/models` (or the decide endpoint's docs) states the maximum option count.
5. Latency must not regress by more than 10% at 26 and 52 options for a single request. Today a single request takes 0.2–0.3 s.

### Files

- `~/Projects/qwen4-decision-serving/scripts/decide_shim.py`: the labelling, the prompt rendering, the logit readout, and the mapping back to the client's keys.
- Infernix's `/v1/decide` handler, if the labelling or readout lives there. Find it on the GX10: `rg -n "/v1/decide" <infernix source>`. Change it only if the shim can't fix this alone, and say which you changed.
- New: `~/Projects/qwen4-decision-serving/scripts/probe_label_case.py`. It sends N named-fruit options (N = 26, 52 and 53), places the target in each slot in turn, and prints a table like the one above, plus the p50 latency.

### Rules

- Work on a branch `fix/label-case` in `~/Projects/qwen4-decision-serving`, and commit there. Don't restart the shared production server on port 8094 without asking the coordinator. Run your version on a spare port, and give the coordinator the command to switch over.
- Keep the request and response shapes compatible. The voice-nav plugin's `jev` client must work unchanged.

### Acceptance criteria

- `probe_label_case.py` against your server gives **26/26 for slots 1–26 and at least 25/26 for slots 27–52** at N = 52. N = 53 gives the 400 error above.
- Responses carry the client's keys, checked by the probe with keys `o0`…`o51`.
- Single-request p50 at 52 options is within 10% of today's.
- The voice-nav eval: in the voice-nav repo (`/home/john230/orca/workspaces/orca-voice-nav/tetra`, branch `nav-map-option-limit`), `eval/matrix-budget.sh` pointed at your server gives at least 33/35 on the fixture at `maxOptions` 52. Say which tag and the results file.
- The README in `qwen4-decision-serving` describes the label scheme and the option limit.

### How to test

1. Run your server on a spare port.
2. Run `python scripts/probe_label_case.py --url http://<host>:<port>/v1 --model Qwen4-35B-A3B-Decision` before and after the change, and paste both tables in your report.
3. Run the voice-nav matrix as above.

---

## VC-1: Voice chat: nav trigger that keeps nav out of the chat

**Size:** M. **Depends on:** nothing to start. When Orca's `commands.execute` host method (host API 1.11, the command catalog) is available, use it. Until then, use the dev-request fallback described below. **Where:** the voice-chat plugin, `/home/john230/Projects/voice-chat`.

### What the user gets

The owner talks to coding agents in voice mode, and also gives navigation commands in the same breath: "Orca, go to the snowstorm lite workspace". A navigation command must **never** reach the agent's chat. Voice-chat decides, before it sends a turn, whether the turn is navigation or dictation:

- **Navigation turns** go to the voice-nav plugin. Voice-chat speaks its short answer ("Now in snowstorm lite", "I couldn't find that") and doesn't send the turn to the chat.
- **Dictation turns** go to the chat exactly as today, with **no added latency**.

### Options compared, and the choice

| Option | Added latency on every dictation turn | False positives (dictation swallowed) | False negatives (nav reaches the chat) | Verdict |
|---|---|---|---|---|
| **A. Decision-model yes/no gate on every turn**, with a confidence threshold | Every turn waits for one model call: 0.2–0.3 s on the GX10 decision server today (0.7 s via the cloud stand-in); about 20–60 ms with a fine-tuned 1B model later | High on exactly the hard cases. Agent instructions that name places ("um tell the agent to run the tests again") were taken as navigation in 8 of 9 spike runs. A threshold needs calibrated probabilities, which no served model has yet | Whatever falls under the threshold | Not chosen |
| **B. Wake word, "Orca, …"** | **None**: a string match on the final transcript | Only when a dictation turn starts with "Orca" followed by a pause (comma, full stop) or a nav verb. "Orca has a bug" isn't caught | When speech-to-text mishears "Orca"; an alias list, tuned on the owner's own STT, reduces this | **Chosen, as the hands-free trigger** |
| **C. Nav key** (push-to-talk for navigation) | None | None | None | **Chosen, alongside B**, for noisy rooms or when the wake word keeps being misheard |
| D. Nav mode button (stays on until pressed again) | None | Every dictation turn while the mode is forgotten | None | Not chosen |

The decision model is still used, but **only after a trigger**, to pick the target. Its "None of these" answer means the turn is dropped with a spoken "I couldn't find that", and it is **not** forwarded to the chat.

### Behaviour

**Wake-word detection** runs on the final transcript of every kept turn: after `judge()` in `src/worker.ts`, at the start of `onUserTurn`, before `this.target.forTurn(...)`, so no chat is started for a nav turn.

1. Normalise: trim, and drop a leading "hey", "ok" or "okay".
2. The first word must match an alias from the `navWakeWords` setting. The default is `orca, orka, orcas, or ca, okra`, compared case-insensitively. The possessive "orca's" is never a wake word.
3. Then one of these must follow:
   - punctuation (`,` `.` `:` `!` `?` `-`), or
   - a nav verb: go, open, show, switch, take, jump, focus, close, hide, toggle, back, forward, next, previous, find, bring, maximize, minimize, restore, select, pick, approve, allow, deny, answer.

   Otherwise it's dictation.
4. The utterance is the rest of the transcript after the wake word.
5. If the rest is empty ("Orca."), voice-chat speaks "Yes?" and arms navigation for the next turn, for at most 8 s.

**Nav key.** A new command, `voice-chat.nav`, titled "Voice chat: next turn is navigation", with keybinding `Mod+Alt+N` (check that Orca doesn't already use it). It arms navigation for the next turn:

- In push-to-talk mode it also starts the turn, and the second press sends it.
- In automatic mode it arms the next turn for at most 8 s.
- The status bar item and the panel show "Navigation" while it is armed.

**Sending to voice-nav.**

- With `commands.execute` available (`orca.host.has('commands.execute')`), call `orca.host.call('commands.execute', { command: <navCommand setting>, args: { utterance, source: 'voice-chat' } })`. The default `navCommand` is `plugin:local.voice-nav/voice-nav.go`.
- Fallback: run `orca plugin dev request <navDevFolder> nav.go --data <json>` through the same CLI helper (`orcaJson`) voice-chat already uses for `agent send`. The new setting `navDevFolder` is the voice-nav plugin's folder.
- Timeout 5 s.

The expected result is `{ outcome: 'went' | 'none' | 'blocked' | 'error', said: string }`. Speak `said` through the existing reply path, `replyDelta(itemId, said)` then `replyDone(itemId)`. When voice-nav can't be reached, speak "Navigation isn't available right now". **In every case the turn is not sent to the chat.**

**Bookkeeping.**

- A nav turn doesn't update `lastSent`, `alreadySent` or `continues`, so it doesn't count as a sent chat turn.
- If the server continues a nav turn (`external.turn.cancelled`, because the user kept talking), the re-transcribed whole turn is judged again from scratch. It is nav again if it still starts with the wake word.
- The panel's Heard line shows the turn with "→ navigation: <said>".
- Log every decision to `orca.log`: `nav-gate: <nav|dictation> (<reason>) "<first 60 chars>"`. That gives the owner data to tune the alias list.

**Settings** (in `orca-plugin.json`):

- `navEnabled`: boolean, default `true`.
- `navWakeWords`: string, comma-separated, with the default above.
- `navCommand`: string, with the default above.
- `navDevFolder`: string, default `''`.

### Files

All in `/home/john230/Projects/voice-chat`:

- `src/navgate.ts` (new): pure functions with no I/O.
  - `detectNav(transcript: string, opts: { wakeWords: string[]; armed: boolean }): { nav: false; reason: string } | { nav: true; utterance: string; reason: 'wake-word' | 'armed' } | { nav: 'arm' }`
  - `parseWakeWords(setting: string): string[]`
- `src/navgate.test.ts` (new): tests with `orca/testing`, in the style of `src/turnfilter.test.ts`.
- `src/worker.ts`: the gate in `onUserTurn`, arming state on the session, the `voice-chat.nav` command, the two transports, speaking the answer, and the log line.
- `src/protocol.ts` and `src/panel.tsx`: the "Navigation" armed state and the "→ navigation" Heard line, only if the panel protocol needs a new field.
- `orca-plugin.json`: the command, the keybinding and the four settings. If the host has `commands.execute`, the capability it needs is `workspace:write`. Add it only if your fallback doesn't work without it, and note that adding a capability asks the user to approve the plugin again.
- `README.md`: a short "Navigation" section: the wake word, the key, and the settings.

### Rules

- Work on a branch `nav-trigger` in `/home/john230/Projects/voice-chat`. Keep the style of the existing code: plain functions, comments that say why, no new dependencies.
- Don't change how dictation turns are judged or sent.
- Run the tests with `orca plugin test .` (see `README.md`).

### Acceptance criteria

- `src/navgate.test.ts` has at least 30 cases, and all pass. They include:
  - **Nav:** "Orca, go to snowstorm lite", "orca go to the ports panel", "Orka, switch to the governor chat", "Okay Orca, next tab", "Orca: open voice settings", and "Orca." (gives `arm`).
  - **Dictation:** "Orca has a bug in the plugin API", "Orca's plugin host needs a tabs method", "the orca plugin is broken", "go to the README and fix the typo" (no wake word), "tell the agent to run the tests again", and "orchestration is slow".
  - **Armed:** with `armed: true`, any non-empty transcript is nav.
- Live, in auto turn-taking with a chat focused:
  - "Orca, show me the ports" opens the ports sidebar through voice-nav, speaks voice-nav's answer, and the chat receives **nothing**. Check with `orca agent read` on the chat.
  - "Please add a test for the parser" reaches the chat as before.
- Live, in push-to-talk: the nav key, then "the governor chat", then the key again navigates without the wake word, and the chat receives nothing.
- With voice-nav unloaded, a nav turn speaks "Navigation isn't available right now" and the chat receives nothing.
- No dictation turn is delayed. Compare the `send` timestamps in the log for ten dictation turns before and after; they should be the same within noise.

### How to test

1. Run `orca plugin test .` for the unit tests.
2. Live:
   1. Load voice-nav as a dev plugin, as voice-nav's README says, and set `navDevFolder` to its folder, until `commands.execute` exists.
   2. Start voice mode with a chat focused, and say the acceptance phrases.
   3. Read the chat with `orca agent read --id <chat> --environment <server>` after each phrase.
   4. Read the gate's log lines with `orca plugin logs voice-chat`.

---

## VN-1: voice-nav adopts the new APIs and serves voice-chat

**Size:** L. **Depends on:** host API 1.11 in the Orca fork, with these methods merged into its `main`:

- paired-server `workspace.list`, `workspace.open` and `workspace.readContext`
- `agent.open`
- `tabs.list`, `tabs.activate` and the `tab.changed` event
- the larger `commands.run` action list
- `settings.pages` and `settings.open`
- `commands.list` and `commands.execute`, with the `callableByPlugins` manifest field
- `plugin.openPanel`
- `agent.pendingPrompt` and `agent.respond`
- `ui.readState`
- `app.info`
- paired projects and `project.open`

Also the voice-chat nav trigger, which calls `voice-nav.go`. **Where:** this repo (`/home/john230/orca/workspaces/orca-voice-nav/tetra`), starting from branch `nav-map-option-limit`.

### What the user gets

Everything the spike couldn't do now works by voice, without the workarounds:

- Go to any workspace or project on any paired server.
- Focus any tab: chat, terminal, editor or browser.
- Next or previous tab, split, maximize.
- Open any Settings page, plugin panel or palette command.
- Open or close sidebars idempotently.
- Answer an agent's approval.

The plugin stops reading Orca's private profile database and stops shelling out to the CLI for reads.

### API this plugin provides

The command `voice-nav.go`, declared with `"callableByPlugins": true`, and the worker request `nav.go` (both kept). Both take `{ utterance: string; source?: string; dryRun?: boolean }` and return:

```ts
{ outcome: 'went' | 'none' | 'blocked' | 'error'
  said: string        // ≤ 80 chars, written to be spoken: "Now in snowstorm lite", "I couldn't find that",
                      // "That workspace is on gx10, which is offline", "Navigation failed"
  target?: { id: string; label: string }
  steps: number; ms: number }
```

### Files

All in this repo:

- `src/snapshot.ts`:
  - Replace the CLI supplements (`orca worktree list`, `repo list`, `agent list --environment`) with `workspace.list`, `project.list` and `agents.list`. Paired servers are included; use `skippedHosts` to label offline servers.
  - Replace the profile-DB reads (`profile_state_document_parts`) with `tabs.list` and `workspace.readContext`.
  - Read the version with `app.info`.
  - Keep each old path only behind `orca.host.has(<method>)`, so the plugin still runs on a stock Orca 1.4.30x.
- `src/catalog.ts`:
  - Take built-in actions from `commands.list` when available, instead of parsing `orca-host.d.ts`.
  - Add Settings pages from `settings.pages`, and plugin panels and plugin commands from `commands.list`.
  - Keep the synonyms.
- `src/map.ts`:
  - Add `tab:<tabId>` leaves under "This workspace", `proj:<projectId>` leaves that call `project.open`, `settings:<page>` leaves, `panel:<key>/<id>` leaves, and `cmd:<id>` leaves for palette commands.
  - Remove the "can't go there: it's on the gx10 server" blocking for servers the desktop shows.
  - Keep the 52-option budget, pins and retrieval exactly as on this branch.
- `src/decide.ts`, where the action is performed:
  - New `NavAction` kinds: `tabs.activate`, `agent.open`, `project.open`, `settings.open`, `plugin.openPanel` and `commands.execute`.
  - "Open X" and "close X" for sidebars check `ui.readState` before `commands.run`, so they never toggle the wrong way.
  - A new "Answer" menu, shown when `agent.pendingPrompt` has a prompt for the focused chat. Its options are the prompt's options, and it performs `agent.respond`.
- `src/worker.ts`: `voice-nav.go` and `nav.go` return the result shape above. Mark the map dirty on `tab.changed`.
- `orca-plugin.json`:
  - Set `"callableByPlugins": true` on `voice-nav.go`.
  - Add capabilities `agent:read` and `agent:launch` (for `agent.respond`), keeping the existing ones.
  - Set `engines.orca` to `>=1.4.246`. The new methods are guarded with `orca.host.has`.
- `eval/`:
  - Extend `eval/fixture.json`, or add `eval/fixture-1.11.json`, with tabs, settings pages and a paired server's projects.
  - Add about 15 utterances for tabs, settings, panels, projects and approvals to `eval/utterances.json`.
- `README.md` and a short "1.11" section in `SPIKE.md` §8: which gaps are closed, and by which method.

### Rules

- Work on a branch `vn-1.11` from `nav-map-option-limit`, in this repo. Keep the code style, and keep ids stable: never derive an id from a position.
- Every new method call is guarded with `orca.host.has(method)`, with the old behaviour as the fallback.
- Don't read Orca's profile database when `tabs.list` is available.

### Acceptance criteria

- Offline checks pass: `node --experimental-strip-types eval/check-map.ts` (invariants: stable ids, every leaf reachable, no menu over 52) and `eval/test-budget.ts`.
- Against the decision server, `eval/matrix-budget.sh` keeps at least the branch's current accuracy on the 35-utterance fixture (32–33/35 at 52 options) and gets at least 13 of the 15 new utterances right.
- Live, in the fork's dev app with a paired server, each of these works by `voice-nav.go` (CDP screenshots or `ui.readState`):
  - "take me to the TensorFold workspace" (on a paired server)
  - "open the snowstorm project"
  - "go to the governor chat"
  - "next tab"
  - "open the voice settings"
  - "open the voice panel"
  - "close the ports panel" (it stays closed when already closed)
  - "approve that", with a chat waiting on an approval
- Called by voice-chat through `commands.execute`, the result has the shape above, and `said` is spoken.
- On a stock Orca 1.4.30x (host API 1.10) the plugin still loads and the old paths work.

### How to test

1. Offline: run the eval scripts above.
2. Live:
   1. Run the fork's app with `ORCA_BACKGROUND_LAUNCH=1 pnpm dev` in `/home/john230/Projects/orca-dev`.
   2. Load this plugin with `node config/scripts/development/launch/orca-dev.mjs plugin dev load /home/john230/orca/workspaces/orca-voice-nav/tetra`.
   3. Send each phrase with `… plugin dev request /home/john230/orca/workspaces/orca-voice-nav/tetra nav.go --data '{"utterance":"…"}'`.
   4. Check the window with CDP screenshots.
   5. Then test end to end through voice-chat's nav trigger.
