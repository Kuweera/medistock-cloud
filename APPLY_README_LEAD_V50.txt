LEAD DELIVERY (2026-11-30): rules v32 (approve sets effective date) + emulator tests + contract sections 25-26
Files: firestore.rules, tests-emulator/rules.test.js, docs/DATA_CONTRACT_V19.md
ORDER: upload this zip, let the GitHub workflow run (the rules job must be GREEN), then publish firestore.rules in Firebase. Developer 4's approve-form zip must not be used on the real app before the rules are published.
Checked here: node unit tests 361 pass. NOT checked here: the rules themselves (no emulator in my sandbox) - the CI rules job is the check, including the 1000-expression budget.
