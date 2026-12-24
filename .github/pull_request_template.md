## What and why
<!-- One or two sentences. Link the plan or the issue. -->

## Requirements (docs/REQUIREMENTS.md)
<!-- Row IDs this PR moves, and their new status. A row is OK only with file:line, test and live step. -->
- R-xx: TODO → PARTIAL / OK

## Tests
<!-- New or changed tests, by file and name. Assertions changed to make code pass: must be 0. -->

## Screenshots (UI only)
<!-- docs/design/screens/<DS-id>.light.png and .dark.png -->

## Ledger
<!-- D-, PATTERN-, C-, Q- entries added or changed. -->

## Checklist
- [ ] Branch is `feat/`, `fix/`, `chore/` or `docs/`; commits say `Refs: …`
- [ ] `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` pass; CI is green
- [ ] `python3 docs/agents/tools/ledger-lint.py` passes
- [ ] New environment variables are set in Render before merging (`docs/DEPLOY.md`; a missing secret stops the app), or this PR adds none
- [ ] After deploy: `bash scripts/smoke.sh <live url>` prints PASS on every line
- [ ] No secret, password or personal data in the diff
