# Testing scope

The user's current instruction is to run every test within Codex. Automated code tests run in the Codex terminal. Interactive browser QA must use Codex's built-in in-app browser.

`title.png`, `first-steps.png` and `smoke.json` were captured during the earlier standalone browser attempt, before the user changed the required testing surface. They are historical work-in-progress evidence only. They do not verify the final candidate or satisfy the required fresh Codex browser replay.

The standalone browser runner was removed and its task-owned process tree stopped. No external Chrome, Edge, extension browser, or headless browser test path may be used for subsequent verification.
