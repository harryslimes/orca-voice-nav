#!/usr/bin/env bash
# The budget evaluation (NAVMAP-BUDGET.md) against the JEV-style decision server.
# DECISION_URL defaults to the GX10's; runs one configuration at a time so latencies are comparable.
# Pass configuration tags to run only those, e.g. `eval/matrix-budget.sh retr26 retr52`.
cd "$(dirname "$0")/.."
URL="${DECISION_URL:-http://100.73.210.77:8094/v1}"
MODEL="${DECISION_MODEL:-Qwen4-35B-A3B-Decision}"
R="node --experimental-strip-types --no-warnings eval/run.ts --protocol jev --url $URL --model $MODEL"
declare -A CONF=(
  [legacy256]="--variant nested"
  [tree52]="--variant budget --budget 52"
  [retr52]="--variant budget --budget 52 --retrieve"
  [retr52-beam]="--variant budget --budget 52 --retrieve --beam 0.5"
  [tree26]="--variant budget --budget 26"
  [retr26]="--variant budget --budget 26 --retrieve"
  [retr26-beam]="--variant budget --budget 26 --retrieve --beam 0.5"
)
TAGS=("$@")
[ ${#TAGS[@]} -eq 0 ] && TAGS=(legacy256 tree52 retr52 retr52-beam tree26 retr26 retr26-beam)
for fx in eval/fixture.json eval/synthetic-300.json; do
  for t in "${TAGS[@]}"; do $R --fixture $fx ${CONF[$t]} --tag $t; done
done
