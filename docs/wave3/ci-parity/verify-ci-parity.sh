#!/usr/bin/env bash
# ============================================================
# WASL AI — the proof of the CI parity (the wave 4, `pf-23`)
# ------------------------------------------------------------
# ⭐ WHAT THIS DOES: it reproduces the two clones that GitHub
#   Actions makes, and it shows the difference between them:
#   ① the shallow clone (`fetch-depth: 1`) ⇒ the default of
#     `actions/checkout@v4` ⇒ and the board guard FAILS in it.
#   ② the full clone (`fetch-depth: 0`) ⇒ and the board guard PASSES.
# ⭐ IT WRITES NOTHING OUTSIDE ITS OWN FOLDER.
# ⛔ It runs NO test and touches NO database.
#
# ⭐ HOW TO USE IT:  bash /workspace/wave4/w4-5-ci-parity/verify-ci-parity.sh
# ============================================================
set -uo pipefail

REPO=${1:-/workspace/wasl-ai}
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
WORK="${HERE}/parity-run"

echo "=== the source of the clones: ${REPO}"
rm -rf "${WORK}"
mkdir -p "${WORK}"

# ① the shallow clone — what `actions/checkout@v4` does by default.
git clone --depth 1 "file://${REPO}" "${WORK}/shallow" >/dev/null 2>&1
# ② the full clone — what `fetch-depth: 0` does.
git clone "file://${REPO}" "${WORK}/full" >/dev/null 2>&1

echo "=== the depth of each clone"
printf 'shallow: %s commit(s)\n' "$(git -C "${WORK}/shallow" rev-list --count HEAD)"
printf 'full   : %s commit(s)\n' "$(git -C "${WORK}/full" rev-list --count HEAD)"

echo "=== the board guard in each clone (the step that turns the line red)"
for clone in shallow full; do
  printf '%-8s -> ' "${clone}"
  ( cd "${WORK}/${clone}" && python3 tools/completion_board.py --check >/dev/null 2>&1 )
  echo "exit=$?"
done

echo "=== the core-baseline helpers in each clone (the test that turns the run red)"
for clone in shallow full; do
  printf '%-8s -> ' "${clone}"
  ( cd "${WORK}/${clone}" && git cat-file -e d1b17ae90b838605f3108388e310b3049d81ee99^{commit} 2>/dev/null )
  echo "exit=$? (0 means the baseline commit is there)"
done

echo "=== the verdict"
shallow_board=$( cd "${WORK}/shallow" && python3 tools/completion_board.py --check >/dev/null 2>&1; echo $? )
full_board=$( cd "${WORK}/full" && python3 tools/completion_board.py --check >/dev/null 2>&1; echo $? )
if [ "${shallow_board}" != "0" ] && [ "${full_board}" = "0" ]; then
  echo "CONFIRMED: the shallow default breaks the guard and 'fetch-depth: 0' fixes it"
  exit 0
fi
echo "NOT CONFIRMED: shallow=${shallow_board} full=${full_board}"
exit 1
