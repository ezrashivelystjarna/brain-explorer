# Claim check: regions.json (17 descriptions)

Date: 2026-12-20. Result: 17 descriptions checked, 17 confirmed after fixes. 7 sentences were overstated or unsupported on the first pass and were rewritten; the rewrites were rechecked.

NOT INDEPENDENT. The claim-check skill's Skill tool and an Agent tool were not available to this run, so the same agent that rewrote the descriptions ran the check, following the skill's rules. Ezra's rule wants a checker who did not write the text. Re-run it from the main session with a fresh agent before release.

Method: every source was opened and read on 2026-12-20 through WebFetch. The NCBI Bookshelf (reCAPTCHA wall), NINDS (HTTP 403) and Britannica pages could not be read, so none is cited. All text is paraphrased.

## Problems found on the first pass, now fixed
| Region | First wording | Problem | Fix |
|---|---|---|---|
| nucleus accumbens | "A small area ... deep in the brain" | Size and depth not in source | Dropped both; now basal forebrain, between caudate and putamen (Kenhub) |
| cerebellum white matter | fibres "link the cerebellum with the rest of the brain" | Source names peduncles but does not say what they link | Now: white matter relays signals between brain regions (Cleveland Clinic gray matter page) |
| hippocampus | "keeps track of where you are" | Source says it supports spatial memory and a sense of surroundings | "supports your sense of your surroundings" |
| inferior lateral ventricle | "most of its floor" | Source says "main part" | "the main part of its floor" |
| third ventricle | "narrow", "between the two thalami" | Neither in source | Now: within the diencephalon, links lateral and fourth ventricles |
| caudate | "curved structure" | Shape not in source | Removed |
| ventral diencephalon | hypothalamus link | Hypothalamus-in-this-label link was not in the two function sources | Added FreeSurfer wiki, which says the region includes the hypothalamus |

## Ledger (all Confirmed)
| Key | Source (checked 2026-12-20) | Supports |
|---|---|---|
| cerebral-white-matter | Merck Manual Consumer, "Brain", rev. Apr 2025 | under cortex, nerve fibres linking regions and spinal cord, myelin speeds signals |
| cerebral-cortex | Cleveland Clinic, "Cerebral Cortex", 2022-05-23 | outer layer, folded with ridges and grooves, thinking, language, planning, movement, senses |
| lateral-ventricle | Kenhub, "Lateral ventricles", 2023-08-08 | one per hemisphere, C-shaped, one of four connected cavities, choroid plexus makes fluid |
| inferior-lateral-ventricle | same | inferior horn runs into temporal lobe, hippocampus forms main part of floor |
| cerebellum-white-matter | Kenhub, "Cerebellum: nuclei and tracts", 2023-10-30; also CC "Gray Matter", 2026-02-22 | white core inside grey cortex; white matter relays signals |
| cerebellum-cortex | Cleveland Clinic, "Cerebellum", 2022-07-07; also CC "Gray Matter" | accordion-like folded sheet, balance and coordination; cerebellar cortex is the outer layer |
| thalamus | Cleveland Clinic, "Thalamus", 2026-02-05 | middle of brain above brainstem, relay, all sensory input except smell |
| caudate, putamen, pallidum | Cleveland Clinic, "Basal Ganglia", 2022-08-05 | group near centre; lists caudate, globus pallidus, putamen; filters movement; learning and habits. Roles are stated for the group, not each part |
| hippocampus | Cleveland Clinic, "Hippocampus", 2024-05-14 | seahorse shape, deep temporal lobe, short- to long-term memory, spatial memory |
| amygdala | Cleveland Clinic, "Amygdala", 2023-04-11 | almond-shaped, temporal lobe, emotion especially fear, links memories to emotions |
| nucleus-accumbens | Kenhub, "Nucleus accumbens", 2023-10-30; also NIDA "Cocaine", 2024-03 | basal forebrain, between putamen and caudate, reward system, motivation |
| ventral-diencephalon | Merck "Brain"; CC "Brain", 2025-01-25; FreeSurfer wiki (edited 2018-01-04) | below thalamus, includes hypothalamus; sleep, temperature, hunger and thirst, hormones |
| third-ventricle, fourth-ventricle | Lowery and Sive, BioEssays 2009 (PMC3003255) | third in diencephalon linking lateral ventricles and fourth; fourth between cerebellum and pons, joins spinal canal and the space around the brain. Read first 100,000 of 141,000 characters |
| brainstem | Cleveland Clinic, "Brainstem", 2024-06-12 | joins brain and spinal cord, midbrain, pons, medulla, both-way relay, breathing, heart rate |

## Remaining weak spots
- Merck and Cleveland Clinic are consumer health pages and Kenhub is an educational site, not textbooks. Textbook sources (StatPearls, Purves) were not readable here.
- Caudate, putamen and pallidum share one group-level source.
- The fourth-ventricle source is a 2009 review.
