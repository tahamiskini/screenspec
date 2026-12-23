#!/usr/bin/env bash
# Records the demo from the last commit, in a temporary folder. See README.md.
set -euo pipefail
: "${DEMO_WORK:?Set DEMO_WORK to an empty temporary folder}"
here="$(cd "$(dirname "$0")" && pwd)"
repo="$(cd "$here/../../.." && pwd)"
mkdir -p "$DEMO_WORK"/{screens,wscreens,site}
export DEMO_WORK
demo="$DEMO_WORK/demo/screenspec"
wizard="$DEMO_WORK/wizard/screenspec"
runs="$demo/harness-results/demo/runs"

# Two throwaway copies: one for the builder and the agent, one without acme for the wizard
copy() {
  [ -d "$1" ] || git clone -q --no-hardlinks "$repo" "$1"
}
copy "$demo"
(cd "$demo" && pnpm install --frozen-lockfile --prefer-offline >/dev/null && pnpm build:preview >/dev/null)
rm -rf "$DEMO_WORK/wizard"
copy "$wizard"
(cd "$wizard" && rm -r design-systems/acme catalogs/acme@* && pnpm install --no-frozen-lockfile --prefer-offline >/dev/null)
cp "$demo/screens/team-members.screen.json" "$DEMO_WORK/tm.json"
cp "$wizard/screens/login.screen.json" "$DEMO_WORK/wscreens/"
rm -f "$DEMO_WORK/wscreens/acme-sign-up.screen.json"

if [ ! -f "$runs/team-members-mcp-1/run.json" ] || [ ! -f "$runs/team-members-baseline-1/run.json" ]; then
  echo "The two agent runs are missing. They call a model and cost money (about \$0.15 in December 2026):"
  echo "  (cd $demo && pnpm harness run --screens team-members --conditions baseline,mcp --repeats 1 --out harness-results/demo --yes)"
  echo "Then run this script again."
  exit 1
fi

for kind in baseline mcp; do
  app="$demo/apps/harness/templates/demo-$kind"
  rm -rf "$app"
  cp -a "$demo/apps/harness/templates/mantine" "$app"
  cp "$runs/team-members-$kind-1/Screen.tsx" "$app/src/Screen.tsx"
  (cd "$app" && npx vite build --base ./ --outDir "$DEMO_WORK/site/$kind" --emptyOutDir >/dev/null 2>&1)
  rm -rf "$app"
done

pids=()
trap 'kill "${pids[@]}" 2>/dev/null || true' EXIT
serve() { (cd "$1/apps/builder" && SCREENS_DIR="$2" exec node node_modules/vite/bin/vite.js --host 127.0.0.1 --port "$3" --strictPort --bypass-lock) >"$DEMO_WORK/$3.log" 2>&1 & pids+=($!); }
serve "$demo" "$DEMO_WORK/screens" 5195
serve "$wizard" "$DEMO_WORK/wscreens" 5196
(cd "$DEMO_WORK/site" && exec python3 -m http.server 5197 --bind 127.0.0.1) >"$DEMO_WORK/5197.log" 2>&1 & pids+=($!)
for port in 5195 5196 5197; do
  for _ in $(seq 50); do curl -fs -o /dev/null "http://127.0.0.1:$port/" && break; sleep 0.2; done
done

cd "$here"
node make-assets.ts
scenes=()
node scene-stage.ts 1 2 5 7 & scenes+=($!)
node scene-stage.ts 4 & scenes+=($!)
node scene-design.ts & scenes+=($!)
node scene-library.ts & scenes+=($!)
for pid in "${scenes[@]}"; do wait "$pid"; done
node assemble.ts
echo "Written: $DEMO_WORK/out/demo.mp4 and demo.gif"
