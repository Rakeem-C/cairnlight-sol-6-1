# Codex browser verification matrix

Current browser surface: built-in Codex preview at `http://127.0.0.1:5191/`, browser ID `2`, tab ID `1`. Worker-scoped CUA routing times out/aborts. The visible root initially acted as blind input/output relay; after fresh runtime verification as Sol 6.1, it received explicit ownership of the interactive acceptance slice. Runtime provenance is recorded separately.

Retained failure: `codex-title.jpg` and `codex-new-journey-fresh.jpg`, viewport 662×893. A decorative banner placed 0.44 m in front of the opening camera covers the upper half of the view. The repair moves cloth outside the central street and restricts camera blockers to structural hulls. Fresh changed-candidate Codex proof: `codex-occlusion-title-replay.jpg` and `codex-occlusion-replay.jpg`. The Sol 6.1 owner inspected the latter: hero, road and mountain are clear. This verifies the observed portrait opening occlusion fix only. Source identity is recorded in `candidate-occlusion-replay.json`.

| Feature inventory | Expected observable outcome | Current fresh Codex proof |
| --- | --- | --- |
| Startup and three slots | New journey, valid Continue and distinct slots | Title controls observed; rest pending |
| Save and recover | Save, reload, continue; valid backup after corruption | Journey 1 manual save→reload→Continue restored exact recorded position/weather/discoveries in Codex; backup terminal only; other slots pending |
| Locomotion and orbit | Camera-relative walk/sprint/jump, clear hero and collision | Portrait opening occlusion repaired and replayed; movement/orbit pending |
| Climb, swim, glide, mount | Real stamina/capability/surface effects | Terminal evidence; IAB pending |
| Combat families | Free/locked strike, heavy, dart/bow, guard/parry, dodge, stagger | Terminal evidence; IAB pending |
| Enemy families and bosses | Distinct telegraphs/defenses and actual multi-phase defeats | Terminal evidence; IAB pending |
| Four tones and memory | Visible environment/object/collision changes | Terminal evidence; IAB pending |
| Weather and day/night | Lighting, rain, grip, conductivity, routine consequences | Terminal evidence; IAB pending |
| Camps and captives | Distinct approaches with actual persistent rescue choices | Terminal evidence; IAB pending |
| NPC schedules and dialogue | Characters physically change activity; real choices update story | Terminal evidence; IAB pending |
| Quest discovery and consequences | Unknown threads stay hidden; truthful events and ending flags | Regressions pending final combined gate; IAB pending |
| Regions, landmarks and wildlife | Coherent travel, meaningful discoveries, ecology | Terminal evidence; IAB pending |
| Eight cave interiors | Enter, navigate, solve, claim treasure, return without state corruption | Terminal evidence; IAB pending |
| Six major temples | Both branches, spatial mechanisms, gates, shortcut, elite and boss | Latest layouts need combined gate; IAB pending |
| Earned abilities and revisits | Actual new traversal/combat opportunities in old places | Regressions pending final combined gate; IAB pending |
| Atlas and journal | Pan/zoom/marks, discovery precision, real next step | Source reviewed; IAB pending |
| Satchel and crafting | Costs consumed atomically, weapon changes and upgrades | Terminal evidence; IAB pending |
| Settings and controller menus | Actual quality/text/audio/camera/shake/subtitle/difficulty effects | High→Low/shake off applied and persisted across reload (fresh AX); other settings/controller pending |
| Music, atmosphere and cues | Contextual original score, audible spatial feedback, bounded voices | Graph tests; listening/IAB pending |
| Cinematics and feedback | Brief real camera framing and legible story captions | Source reviewed; IAB pending |
| Death, ending and postgame | Valid recovery and usable continuation with truthful consequences | Terminal evidence; IAB pending |
| Performance and stability | No page errors; measured frame times/resource bounds across regions | Current IAB measurement pending |

The exact ten A–J scenarios have a separate deterministic engine suite. Those passes establish simulated behavior and do not replace the interactive matrix above. Update this record with the exact source/commit identity and captured evidence for each fresh replay.

The narrow basic-pass observations are retained in `codex-basic-observations.json`. Pause froze exact player coordinates and world time across a held movement key. The active movement sample was only 0.83 m over a two-second input; responsiveness, direction and collision remain unverified. An unexplained earlier displacement has not been attributed to code or user input. FPS samples were inconsistent under heavy machine activity and do not establish performance.
