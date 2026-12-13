# orca-voice-nav

Spike: voice navigation for Orca. A trusted-worker plugin generates a navigation map of the live app, and a decision model picks one option (at most 256) per level from a spoken-style utterance. Orca then goes there.

See **[SPIKE.md](SPIKE.md)**: what the plugin API allows, the map schema, the decision-model interface, voice integration options, the model and training plan, and the evaluation.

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
KEY_FILE=/home/john230/Projects/litellm/.env eval/matrix.sh   # evaluation matrix -> eval/results/
```
