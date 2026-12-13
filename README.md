# orca-voice-nav

Spike: voice navigation for Orca. A trusted-worker plugin generates a navigation map of the live app, and a decision model picks one option (at most 256) per level from a spoken-style utterance. Orca then goes there.

See **[SPIKE.md](SPIKE.md)**: what the plugin API allows, the map schema, the decision-model interface, voice integration options, the model and training plan, and the evaluation.

On Orca host API 1.11 the map also covers the focused workspace's tabs, paired servers' workspaces and projects, Settings pages, palette commands and pending agent approvals (see [SPIKE.md §8.1](SPIKE.md#81-host-api-111-in-voice-nav-vn-1)). `voice-nav.go` replies `{ outcome, said, target, steps, ms }`, for voice-chat to read aloud.

**Go back.** Voice nav keeps a stack of the places you have been (workspaces, tabs, chats, Settings pages, projects; 20 at most) in plugin storage, in `src/history.ts`. The root offers one extra option, `Go back to: <place>`, first in the list, and it counts against the option budget. Saying go back again within 60 seconds walks one place further; any other move, or 60 seconds without one, makes where you are the newest place. A back move never pushes a place, and a place that no longer exists is skipped. `worktree.history.back` is unchanged.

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

Development:

```sh
npm install && npx tsc -p .                                   # typecheck (needs .orca/types from `plugin dev load`)
node --experimental-strip-types eval/check-map.ts             # map invariants
node --experimental-strip-types eval/test-budget.ts           # budget spec checks
node --experimental-strip-types eval/test-history.ts          # navigation history specs (go back)
eval/matrix-budget.sh                                         # budget evaluation against the GX10 decision server (vn1: the 1.11 fixture)
node --experimental-strip-types eval/build-fixture-1.11.ts    # rebuilds eval/fixture-1.11.json
KEY_FILE=/home/john230/Projects/litellm/.env eval/matrix.sh   # evaluation matrix -> eval/results/
```
