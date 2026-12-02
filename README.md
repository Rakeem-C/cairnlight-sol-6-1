# Cairnlight: The Quiet Engine

An original browser fantasy adventure about Nera, a cartographer in a kingdom whose forgotten histories become physical. The world, characters, creatures, architecture, textures, animation, music and sound are code-native creations. All contributing game agents verified GPT-6.1 Sol before working; see `MODEL-PROVENANCE.md`.

The current benchmark candidate contains a continuous nine-reach landscape, six authored major temple layouts, eight smaller connected interiors in four families, sixty-five landmarks, fifteen scheduled characters, eighteen quests, and twenty enemy entries across eight behavior families. These are implementation inventories, not a claim of twenty hours or current-generation console parity. Current-candidate interactive proof and the original weighted rubric gate are recorded separately under `qa/`.

## Run

Requires Node.js and npm. Install with `npm ci`, start with `npm run dev`, verify with `npm test`, and package with `npm run build`. The shipped site is a static Vite build using Three.js/WebGL2 and WebAudio. No API keys, accounts, remote asset packs or generated media services are required to play the static game.

## Play

| Input | Action |
| --- | --- |
| W A S D / arrows | Move relative to camera |
| Right mouse drag | Orbit camera |
| Shift | Sprint |
| Space | Jump; hold to glide after learning |
| C / Ctrl | Climb / crouch |
| E | Speak, use or enter |
| J / left mouse | Strike |
| K / G | Heavy strike / ranged shot |
| Q / F | Dodge / guard and timed parry |
| Tab | Lock a nearby target |
| 1–4 / R | Select tone / sound resonance |
| V | Memory shift after discovery |
| H / B / T | Remedy / mount / rest |
| M / I / L / Escape | Atlas / satchel / journal / pause |

The title and menus support keyboard/mouse and standard browser gamepads. Controller labels are displayed in How to play. Three journey slots support manual saves and autosaves in IndexedDB with a checked browser-storage backup. A corrupted primary checkpoint falls back to the previous valid backup.

Explore from Warmwick, speak to the people who live there, and follow physical clues. The atlas shows discovered places. Weather changes grip and conductivity; dry fire spreads; rain extinguishes it; copper and water can carry a storm. Resonance changes machinery and the material world. Major guardians have distinct phase defenses and telegraphed attacks. Earlier places can become meaningful again after learning a new way through.

## Verification

All further tests run inside Codex: terminal tests for deterministic behavior and the built-in Codex browser for interactive QA. The earlier standalone browser runner was removed after the user specified this testing surface. Its screenshots are retained only as explicitly historical evidence. Current in-Codex browser failures and their fresh replays must remain in the QA record.

No score of 85/100, multi-hour runtime, physical-controller compatibility, or visual/audio quality is established merely by passing the automated suites. The benchmark remains open until the original rubric and required interactive scenarios are defensibly proven.
