# Integrated candidate verification

The current integrated candidate passed `npm test` inside the Codex terminal: **110 tests passed, 0 failed, 0 skipped**, with test-file concurrency fixed at one. Actual output is preserved in `TERMINAL-GATE.txt`. The complete run took 246.76 seconds under the user's reported heavy computer activity.

`npm run build` passed: 30 modules, JavaScript 832.28 kB / 240.64 kB gzip and CSS 26.43 kB / 6.37 kB gzip. The nonfatal bundle-size warning remains. Actual output is in `BUILD.txt`.

The independent scenario suite uses normal gameplay actions and finite resources. It covers all ten A–J engine outcomes, real cave traversal/treasure/return, armor-tone and close-combat counters, NPC movement, free elemental chains, truthful consequences and nonlinear chronology. It does not replace interactive Codex browser proof.

Renderer tests establish finite geometry, correct scene transitions and disposal, structural camera blockers, the retained banner-frustum failure, LOD terrain/road contact, animation rig integrity, equipment and shared preset allocation behavior. Audio tests establish original contextual score selection and bounded signal graphs. Neither suite establishes rendered fidelity, combat feel or listening quality.

Fresh Codex browser evidence has verified the earlier portrait opening banner repair, pause, manual Journey 1 save/continue and Low/shake setting persistence. Most current-candidate interactive features remain pending in `CODEX-BROWSER-MATRIX.md`. The source changed after that earlier browser pass, so the integrated shader/camera/terrain/gameplay candidate requires a new pass.

The original 100-point rubric is unchanged. **No score of 85/100, many-hour runtime, current-generation graphics or physical-controller compatibility is claimed.** The benchmark remains open. Future character/environment fidelity work is isolated in ignored `.staging/` and is not part of this candidate until explicitly integrated and verified.
