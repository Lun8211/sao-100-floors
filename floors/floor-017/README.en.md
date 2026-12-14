---
floor: 17
name_zh: "第 17 層：熔潮林與回音驛站"
name_en: "Floor 17: Eruptide Volcanic Forest and the Echo Post"
status: review
floor_keeper: "@roblox01011"
canon_anchor: false
diameter_km: 8.4
recommended_level: "29-33"
biome: "volcanic fertile forest, geothermal steam, basalt echo tubes"
ai_assisted: true
ai_role: "AI-assisted English translation and deepening; original content annotated in the Chinese master files"
human_curator: "@roblox01011"
---

# Floor 17: Eruptide Volcanic Forest and the Echo Post

> Source tiering: the original light novel, Progressive, and anime do not depict Floor 17. Integral Factor Chapter 2 (non-canon game material) places a volcanic area with fertile soil and lush forest here, with field names Eruptide Volcanic Grove and Eruptide Volcanic Forest, dungeon boss Tarkus the Tyrant Tusk, and floor boss Wex the Extreme Wyrm. This project borrows only those names and the volcanic-fertility theme; the town, NPCs, quests, prices, and mechanics are original to this project and annotated as such in the Chinese files. The Holy weakness and high-level Chapter 2 values are not imported; thrust weakness is implemented physically through scale seams.

## Overview

Water is lifted into the sky by geothermal heat, and roads are written underground in echo. Volcanic ash feeds a dense forest; steam vents, mineral springs, and basalt echo tubes let surveyors read pressure and monsters by sound. The main town is Cinderpost, with the Steam Nursery and Obsidian Watch as satellite settlements, and the Eruptide Echo Tower as the labyrinth.

- Act II signature floor, diameter 8.4 km, steel visibility about 20%.
- Recommended level 29-33, floor boss 5 HP bars, recommended raid size 36.
- No magic: every effect is physical, geothermal, acoustic, architectural, or sword-skill based.

## Cross-floor continuity

Floor 16 sets `flag_f016_water_ledger_to_f017`: a survey team carries the water-level ledger, root-vein map, and caravan water supplies upward. Floor 17 rewrites that ledger into an echo and steam ledger, expands the Cloud Sail Caravan into ash-fertilizer and seedling transport, and leaves `flag_f017_echo_ledger_to_f018` with the echo ledger, ash-fertilizer supply list, and beast-trail records for Floor 18 and its town Knotford.

## Engine-loadable spec

See `design-spec.yaml` for the machine-readable package: level and EXP/HP tables, economy baseline (expected income = inn median 330 Col x 50 = 16,500 Col), zones with safe-zone spawn at Cinderpost, boss damage as percent of player HP, sword-skill frame data JSON, NPC five-class mapping with package-stack routines and three-tier knowledge boundaries, and tech budgets (Three.js WebGPU + TSL, Rapier3D physics, Tripo3D/Mixamo assets, 60 fps, draw calls under 120).

## Files

- `boss.md` — Wex the Extreme Wyrm, three phases, telegraphs, Switch windows, LA item.
- `environment.yaml` — sensory and physical parameters, mist, spatial acoustics, zone tags, spawn.
- `audio.md` — original score blueprint and global BGM/SFX ID mapping; no official OST.
- `quests/` — four quests with state machines, branching costs, and world flags.
- `npcs/` — four NPC persona cards with knowledge boundaries and daily routines.
- `items/item-echo-straight-sword.md` — Last Attack Bonus weapon spec.
- `rumors/canon-and-rumors.md` — canon, game, and original tiering with sources.
