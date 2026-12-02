# Cairnlight scenario engine review

Current audit status: **all 12 independently authored scenario cases passed together** in the coordinator's exclusive Codex terminal window using `node --test tests/scenarios.test.mjs` (12 passed, zero failed/skipped, about 6.1 seconds on the final replay). This includes A–J, actual-quest consequence integrity and out-of-order story progression. This is engine evidence only. The coordinator still owns the full combined release gate and built-in browser replay.

The former three failing cases were diagnosed and repaired in the test strategies, without source edits or injected outcomes. E/F now approach the real room-four elite into range, verify a wrong note keeps its armour closed, use its matching resonance and fight with heavy melee. The burrowing guard requires approaching/emerging or a heavy stagger; light starter darts were correctly rejected by its armour and could exhaust finite ammo. The helper now uses that actual close heavy counter. G's former assertion targeted a removed invisible causeway wall; the current test instead proves real phase-raised terrain beneath the player and newly available home-secret content after earning memory inside the cave.

No ammo, HP, stamina, solved rooms, abilities or rewards were inserted to pass these cases. Normal actions, movement, costs, loot and healing remain in effect; dungeon proof requires zero player deaths.

Final replay SHA256 identity:

- `src/simulation.js`: `15081E09A27FBC58847451A4D232797F4764CA562A6CC2A647013E8ED463ABF5`
- `src/content.js`: `25B46E26C33A65A79978E1327DB37BA0ADB037F3DEF6338FD9A626AFDAEE4B2A`
- `tests/scenarios.test.mjs`: `C800601529FA1E0A9F91E200656F9F5B64C06C903C2A529CA7127FAF808C533D`

Current material limits: this independent suite completes d0 and Hush Hollow; it does not independently complete all six revised major dungeons or all cave templates. It does not establish 20–40 hours of story, AAA quality, final graphics/audio/fun/performance, or a live controlled release. Historical findings below are retained as audit history and superseded where the current proof explicitly says so.

Reviewed 2026-12-02 using the sole attached benchmark. This is deterministic engine evidence from Codex terminal. It is not browser, visual, audio, controller, fun, performance, deployment, or AAA-quality proof. No rubric score is assigned before current Codex-integrated browser evidence exists.

Runtime verification: provider `openai`, model `gpt-6.1-sol`, reasoning `high`. Identity came only from the allowlisted current session `session_meta.model_provider` and `turn_context.model/effort`, read with `FileShare.ReadWrite`; credentials and broad runtime metadata were not printed.

## Historical initial candidate and commands

Workspace: `C:\Users\justa\Documents\Codex\cairnlight-sol-6-1`.

SHA256 at the passing combined run:

- `src/simulation.js`: `A2EE8442DE26675DFE98096EBEDDE921A2ACFD588FE44FB6EF1CBF5D33494F1B`
- `src/content.js`: `886072DF97A71B53F4211AC2761B1EA7040E53B0C92DBF79E135C434F85FFDD0`
- `tests/scenarios.test.mjs`: `1563390970302F75AB32BF9DB7CF1D8650DA2BFEF9E1AD0E98EC2DC8DE2A0D2C`

`node --test tests/scenarios.test.mjs`: 10 scenarios passed, zero failures.

`npm test`: 33 total tests passed, zero failures, including the ten independently written scenarios. Later source changes require a new run and new candidate identity.

## Historical initial scenario evidence

| Scenario | Exact exercised behavior | Scope limit |
|---|---|---|
| A | Starts in new-game Warmwick, walks and climbs Bellpeak through stamina-driven movement, gains more than 50 elevation, interacts with summit and earns glide without death. | Establishes a reachable rewarding mountain; sightlines and visual presentation need browser proof. |
| B | Three fresh instances approach Barleyfold from north/east/south. Crouched approach bypasses living guards; normal weapons defeat guards; ice followed by wet-memory conduction defeats guards with a different recorded solution. | Does not prove sophisticated stealth perception, authored captive animation, or tactical AI quality. |
| C | Equivalent two-second uphill inputs in clear weather and rain produce climbing actions, materially different displacement and more than ten additional rain stamina loss. | Weather presentation and long-term weather readability remain untested. |
| D | Walks around solid Warmwick homes to Hush Hollow with no active quest. Hidden cave stays undiscovered on proximity; actual interaction records discovery and reward. | **Hush Hollow currently functions as a landmark/lore interaction. This is not proof of a navigable underground cave interior.** |
| E | Enters d0 normally. Closed heart gate and shortcut are verified. Powers entrance hearth, restores both branches, pushes the real crate onto the plate, unlocks glide and the shortcut, fights three guards with actual weapons, restores room six, fights the boss and walks back out. No teleporting between rooms or injected solved flags. | Eight connected authored rooms exist. Most puzzle checks still amount to selecting a hinted tone; this does not establish large intricate dungeon depth. |
| F | Repeats normal dungeon progression, verifies wrong initial boss tone does not expose core, uses phase-appropriate resonance and actual attacks, observes phases 1/2/3 and earns completion through boss death. | Does not prove boss animation readability, audiovisual escalation, encounter balance or distinct bosses. |
| G | Fire ignites home props; ice extinguishes and freezes; wind physically moves a prop. Learns memory at Hush Hollow, changes world phase and verifies a formerly blocked causeway becomes traversable. | Causeway collision transition is engine proof; visual restoration must be inspected independently. |
| H | Visits inaccessible home secret before acquiring memory, walks to cave and gains the ability through resonance, changes phase, walks home and interacts with the secret to earn echoStep. | Proves gated revisit content. It does not prove echoStep itself has a useful downstream traversal action. |
| I | Vesper physically reaches work, evening gathering and home coordinates under successive day/evening/night times; schedule changes alone are insufficient for the assertions. | Uses initial time checkpoints to shorten waiting. Does not prove all NPC routines or social believability. |
| J | Fire spreads to a reed outside the original pulse radius; rain extinguishes it. Independently, burning pitch detonates and destroys an unlit copper prop. Storm-driven copper damages live camp guards without a quest or player damage command. | Demonstrates interacting world rules with existing spawned entities; broader physics/ecology remains unproven. |

## Fixture integrity and repaired test paths

The test harness permits only position, clock and weather starting checkpoints. It never sets outcome flags, abilities, entity HP, player HP/stamina, boss phases, solved rooms, gate states, inventory or completion. Camera facing is supplied through player yaw because that is the existing simulation boundary for looking/aiming. All post-checkpoint travel uses `Simulation.step`; interactions, weapon use, tones and phase use `Simulation.act`.

Initial failures were retained until diagnosed. Straight paths to Hush Hollow and the home secret ran into newly implemented solid settlement buildings; explicit navigable street waypoints fixed the test route. A rigid melee pursuit point for a moving ranged guard fell outside a dungeon corridor; using available ranged weapons fixed that test strategy. The northern camp approach preserved a safe crouch distance from its actual guard formation. No engine code was changed by this QA owner, and no successful outcome was inserted to bypass these cases.

## Remaining release and quality blockers

- No current built-in Codex browser replay was performed by this owner. Per user steering, external Chrome/Edge/headless/standalone Playwright results cannot substitute for that final QA path.
- A-J success is narrower than the benchmark's 20–40-hour story, 40–100-hour breadth, 6–10 substantial dungeons and 85/100 quality bar. These tests do not validate those claims.
- Cave interior depth, richer environmental puzzle reasoning, tactical differentiation and useful downstream ability breadth need further implementation or candid disclosure.
- Visual fidelity, audio quality, animation, controller behavior, rendering/collision alignment, frontend action wiring, browser saves and reliable performance require browser/manual evidence against the exact final candidate.

Prevention artifact: `tests/scenarios.test.mjs`, whose assertions exercise successful outcomes through live engine actions and retain negative checks for premature discovery, locked gates, wrong boss resonance and the initially inaccessible home secret.

Changed by this QA owner only: `tests/scenarios.test.mjs` and this document. Other workers own engine/content/UI/rendering changes.

## Second independent pass: implemented fixes and current limits

The extended cave cases now physically enter Hush Hollow, walk its connected passages, verify that a wrong note does not open the door, solve the memory door, travel to the deep treasure, verify entry/door solve alone do not grant memory, claim the actual fork, reject a remote exit, prevent repeated treasure reward, walk the shortcut to the mouth and restore the same living-world entity IDs outside. These checks replace the original landmark-only cave evidence. The original cave limitation in the historical table no longer describes this implementation.

The expanded camp test verifies both sides of the rescue consequence: an unseen rescue retains the ending flag; killing all guards alone does not fabricate a rescue; physically reaching the captive and selecting the cord-cutting dialogue does grant it. An independent complete `empty-bowl` quest path obtains cave memory, explores the phase-gated home, discovers the shrine, accepts and completes Sell's real dialogue quest, then asserts that no spared-enemy mercy flag was invented. This negative narrative consequence test passed after the owner's fix.

Source review found the earned-power gaps and reported them before remediation: initial climbing duplicated d2's reward, ranged attacks predated the bow reward, and storm/echoStep had no use sites. The current owner added a grip upgrade, powered bow properties, stronger storm conduction and a longer echo dodge. This reviewer has not yet independently compared all upgraded behaviors through earned progression; do not treat source presence as full gameplay proof.

Source review also found the original major dungeons shared all room positions and connections despite different described architectures. Their entrance/tide/phase rules differed, but most resonators were single hinted-tone checks and room-four miniboss descriptions mapped to ordinary guards. The owner introduced different layouts and actual armoured elites. This suite independently completes revised d0, including its matching-tone elite and heavy combat; other revised major layouts remain outside this reviewer's end-to-end scenario coverage. Final rendered geometry still needs the coordinator's current built-in browser inspection.

Story-stage selection based only on the number of completed dungeons can claim events from a different region when dungeons are completed out of order. The owner added `getStoryStage` and `getNextObjective`; this reviewer's independent regression covering side quests, out-of-order victories, gaps, duplicate entries, shuffled accomplishment order and full completion passed in the final 12-case replay. The cave cases also passed a real snapshot reload before solving the door, preserving interior coordinates, locked state and the suspended overworld. This review assigns no narrative credit to unreachable handlers, false consequence flags or text describing mechanics that cannot be played.
