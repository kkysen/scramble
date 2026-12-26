#!/usr/bin/env bash
# A `pre-push` hook, which `just installHooks` installs:
# test every browser before a push, since every push to `main` is deployed if CI passes.
# It tests the files as they are now, even if they aren't committed.
set -euo pipefail

# Git gives a line for each ref pushed. Deleting one, or pushing nothing new, needs no tests.
needs_tests=false
while read -r _ local_commit _ _; do
    if [[ $local_commit =~ [^0] ]]; then
        needs_tests=true
    fi
done
"$needs_tests" || exit 0

bun run test:e2e:all
