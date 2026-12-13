# orca-voice-nav

Spike: voice navigation for Orca. A trusted-worker plugin generates a navigation map of the live app, and a decision model picks one option (at most 256) per level from a spoken-style utterance. Orca then goes there.

See **[SPIKE.md](SPIKE.md)**: what the plugin API allows, the map schema, the decision-model interface, voice integration options, the model and training plan, and the evaluation.

On Orca host API 1.11 the map also covers the focused workspace's tabs, paired servers' workspaces and projects, Settings pages, palette commands and pending agent approvals (see [SPIKE.md §8.1](SPIKE.md#81-host-api-111-in-voice-nav-vn-1)). `voice-nav.go` replies `{ outcome, said, target, steps, ms }`, for voice-chat to read aloud.

**Back and forward, by the words.** `go back`, `go back twice`, `back two steps`, `2 steps back`, `go forward`, `forward two steps` (`src/steps.ts`) never reach the decision model, so they can't come back as "I couldn't find that". With host API `navigation.back` / `navigation.forward` / `navigation.history` (Orca's app history, the one the titlebar arrows use; feat/plugin-history), they go through that history (`src/backend.ts`), and the root's Go back option is the app's previous entry. Without those methods, the stack below is the fallback. Nothing to go back to is said as such.

**Go back works the first time.** A request said while a question waits ("Confirm: run check for updates?", "Confirm: start a chat there?") drops the question and runs; it used to be spent as the question's "no", so go back worked only when said again. More ways to say it count ("go back a step", "go back to the previous workspace", "let's go back"), and so does a go back at the end of a transcript that caught the spoken landing ("main. Go back."). Every go back or forward logs one line: `go back/forward: back 1: history [0 ~] [*1 OpenResearcher (main)] ... back=true fwd=true; chose 0; navigation.back moved 1 to 0; in front after 156 ms` (`src/app-walk.ts`). The landing names the project and the workspace as direct navigation does ("Now in OpenResearcher (main)").

**Project, theme and sidebar actions** (Orca Dev feat/test4-host, feature-detected; `src/host-actions.ts`, `src/commands-test4.ts`). "collapse X", "expand X" (`project.setCollapsed`), "hide project X", "show project X" (`project.setHidden`), "remove project X" / "delete project X" (`project.remove`, which opens Orca's own Remove Project dialog: that dialog is the confirmation), "change theme to light" / "dark mode" (`appSettings.set`, also on the Appearance page), "collapse server groups", "expand chats", "group by PR status", "sort by recent" (`sidebar.serverGroups.*`, `sidebar.chats.*`, `sidebar.groupBy.*`, `sidebar.sortBy.*`). These are actions by the words, never places. On an Orca without the method or command, voice nav says "I can't do that by voice yet" and nothing moves. "Open voice nav in the sidebar" opens this plugin's own panel (`plugin.openPanel`, `src/own-panel.ts`).

**Already there.** Asked for the place on screen, the answer is "Already there" and nothing moves (`src/here.ts`).

**Say where I landed** (`sayLanding`, on by default, also a switch on the Voice nav panel): a place move says "Now in ..."; off, it says nothing (failures still do). "Already there" follows the same setting.

**New chats.** "start a chat in X" / "new chat in X" starts an agent in the workspace or project named X (`src/shortcut.ts`). `openWithoutChat` says what a workspace with no chat does when it is opened: `open` (the default, just open), `offer` ("Start a chat there?", a yes starts one) or `start`.

**Home chat.** "Home chat" alone goes to that bot's home chat; with several, voice nav asks "Did you mean A or B?". A bot whose chats the map does not have (a paired server's) is found by its workspace, a folder under a `bots` folder, which opens on its Home chat (`src/bots.ts`).

**Toggles.** A safe or undoable pick that clearly leads its runner-up goes in one turn, with no "Did you mean ...?" (`asksFirst`, `src/turn.ts`). "toggle sidebar" is the workspaces sidebar (`EXTRA_NAMES`, `src/exact.ts`).

**Go back (stack).** Without the app's history, voice nav keeps a stack of the places you have been (workspaces, tabs, chats, Settings pages, projects; 20 at most) in plugin storage, in `src/history.ts`. The root offers one extra option, `Go back to: <place>`, in the root's per-turn tail (after the stable options, see below), and it counts against the option budget. Saying go back again within 60 seconds walks one place further; any other move, or 60 seconds without one, makes where you are the newest place. A back move never pushes a place, and a place that no longer exists is skipped. `worktree.history.back` is unchanged.

See **[NAVMAP-BUDGET.md](NAVMAP-BUDGET.md)** for how the map keeps every menu within the decision model's 52-option budget: budgeted collapse by usage, pins, and per-utterance retrieval shortcuts.

Quick start (desktop app profile):

```sh
export ORCA_USER_DATA_PATH=/home/john230/.local/share/orca-viewer/config/orca
ORCA=~/.local/opt/orca-server-1.4.301-linux-x64/bin/orca-ide
$ORCA plugin validate .
$ORCA plugin dev load .            # prints the access it asks for; re-run with --approve <fingerprint>
$ORCA plugin dev request . nav.configure --data '{"apiKeyFile":"/home/john230/Projects/litellm/.env","decisionExtraBody":"{\"thinking\":{\"type\":\"disabled\"}}"}'
$ORCA plugin dev request . nav.go --data '{"utterance":"um show me the uh ports","dryRun":true}'
```

## Confirmation and undo

Every action has a risk class, in one table (`src/risk.ts`):

| Class | What | What happens |
|---|---|---|
| safe | navigate, open, focus, show | runs at once |
| undoable | toggles, tab moves, closing a tab (reopened by undo) | runs at once; its inverse is journaled (`src/undo.ts`) |
| irreversible | answering an agent (approve, deny), renames, window size, other plugins' commands, anything unclassified | asks first |

- **Ask first.** An irreversible action, or a pick below `confirmBelow` (default 0.6, needs a server with confidence), is not run. The reply is `outcome: "confirm"` with the question read back as `Confirm: <action>?`, e.g. `Confirm: run check for updates?` or `Confirm: approve "Run npm test in the workspace" in Voice mode chat?`. The next turn, within 8 seconds, answers it: "confirm", "yes", "affirmative", "go ahead", "do it" are yes and "cancel", "no", "stop" are no, by the words (`src/confirm-words.ts`); a new request ("go back", "open settings") drops the question and runs; anything else is classified yes or no by the decision model's yes/no question (`noul`, Infernix /v1/decide): yes only when its probability of yes is at least 0.6 (`src/confirm.ts`). Yes runs it; no, or a turn after the window, gives `outcome: "cancelled"`, said "Cancelled". The panel says "Say confirm or cancel".
- **Undo.** Before an undoable action runs, its inverse is recorded (the prior sidebar state, or the command that reverses it: `tab.reopenClosed` for a closed tab). The last 20 are kept in plugin storage. The newest is offered at the root as `Undo: <what it was>`, in the root's per-turn tail, so "undo that" is one step. Repeated undo walks further back.
- **Sure enough to go.** A safe move (opening a workspace, project or Settings page) whose pick is under `confirmBelow` still goes in one turn when its probability, counted with the same project's other options (a project and its own workspaces), is at least 0.25 and 2.5 times that of any other place (`isUnsure`, `src/turn.ts`). "Open the voice chat workspace" splits its probability between the project, its workspaces and "None of these", and no other place comes close.
- **The window starts when the question is spoken.** voice-chat calls `voice-nav.spoken` with `{ id }` (the pending id) once it has said the question; the 8 seconds start again from then.
- **Speed.** A turn reads the map, history, state and the focused chat's pending approval at once, and waits at most 400 ms for the approval (60 ms for a chat that did not answer before): Orca's `agent.pendingPrompt` waits 5 s for a chat this desktop has not loaded (one on a paired server). The map is rebuilt in the background 300 ms after live state changes, so a turn finds it ready. Each turn logs `go "…" -> … (ms since asked: map, state, history, prompt, plan, act, saved)`.
- **Where you are.** The history records the view in front as well as the workspace and tab: a Settings page, and the app views (Tasks, Activity, Automations, ...), are places. Orca sends no event for a view change, so voice-nav reads `ui.readState` every second; clicks and keys are recorded as well as voice. A workspace and then its tab are one place. A plain "go back" ("go back", "navigate back", "back again") goes at once, with no model and no question (`isPlainBack`).
- **Exact names.** When what was said, less "open" or "go to", is exactly the name of one place ("Open chat UI", "open workspaces", "Open activity"), it goes there without the model (`src/exact.ts`). Settings pages have plain-word aliases (`PAGE_ALIASES`), and the app views (Workspaces, Activity, Tasks, Automations, Artifacts, Skills, Plugins, Mobile, Space) and Settings are always root options. The views need Orca Dev's `view.*` runnable actions (orca-dev `feat/view-actions`).
- **Projects.** A project leaf opens the project's live workspace (one with a chat, else the most recent), never `project.open`, which can start a new terminal. "New chat in <project>" starts an agent there (`agent.launch`); it is offered at the root only when "new" is said.
- **Reply contract** (`voice-nav.go`, `nav.go`): `{ outcome, said, pending?, … }`. `outcome` is `went | none | blocked | error | confirm | cancelled`. With `confirm`, `pending: { id, question, expiresInMs }` (8000). The next turn must go to `voice-nav.go` with the transcript as `utterance`, even without the wake word, until the window closes.

Undo, confirmation and the risk table are covered by `eval/test-confirm-undo.ts` (offline, deterministic) and `eval/confirm-undo.ts` (scripted turns against the decision server).

```sh
node --experimental-strip-types eval/test-confirm-undo.ts     # risk table, journal, confirmation state machine, timeout (offline)
node --experimental-strip-types eval/confirm-undo.ts          # "approve that", "yes", "no, cancel", "close this tab" then "undo that" (decision server)
```

Development:

```sh
npm install && npx tsc -p .                                   # typecheck (needs .orca/types from `plugin dev load`)
node --experimental-strip-types eval/check-map.ts             # map invariants
node --experimental-strip-types eval/test-budget.ts           # budget spec checks
node --experimental-strip-types eval/test-confirm-undo.ts     # risk table, undo journal, confirmation and timeout
node --experimental-strip-types eval/test-history.ts          # navigation history specs (go back)
node --experimental-strip-types eval/test-exact.ts            # exact names, project leaves, new chats
node --experimental-strip-types eval/test-merge.ts            # Go back and Undo together at the root (test/voice-nav)
node --experimental-strip-types eval/test-test3.ts            # back and forward words, already there, home and new chats, open without chat, the quiet setting
node --experimental-strip-types eval/test-test4.ts            # go back during a question, confirm words, project/theme/sidebar actions, own panel, bot home chat
node --experimental-strip-types eval/test-stable-first.ts     # stable-first menus and cache_boundary_after (perf/stable-first)
eval/matrix-budget.sh                                         # budget evaluation against the GX10 decision server (vn1: the 1.11 fixture)
node --experimental-strip-types eval/build-fixture-1.11.ts    # rebuilds eval/fixture-1.11.json
KEY_FILE=/home/john230/Projects/litellm/.env eval/matrix.sh   # evaluation matrix -> eval/results/
```
