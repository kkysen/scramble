set shell := ["bash", "./scripts/just.sh"]

_default:
    just --list

push *args:
    git push {{args}}

pull *args:
    git pull {{args}}

script name *args:
    bun "./scripts/{{name}}.mjs" {{args}}

# Test every browser before each push.
installHooks:
    ln -sf ../../scripts/pre-push.sh .git/hooks/pre-push

# Run after editing `public/favicon.svg`.
renderIcons: (script "renderIcons")

# List the words that players reported.
wordReports *args:
    bun ./scripts/wordReports.ts {{args}}

# Build the lexicons that are missing, and check that they're the same as everyone's.
buildLexicons:
    bun ./scripts/buildLexicons.ts

# Build all the lexicons again, after editing `scripts/buildLexicons.ts`.
updateLexicons:
    bun ./scripts/buildLexicons.ts --update
