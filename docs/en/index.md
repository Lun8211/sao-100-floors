# SAO 100 Floors — Open-Source Aincrad 100-Floor Co-Creation Archive

> **"It has to be a real floating castle of steel."**
> Before true FullDive sensory hardware arrives, global fans and AI collaborate to craft all 100 floors of Aincrad: quests, AI NPC persona cards, boss mechanics, magic-free sword skills, spatial topology, full-sensory environment specs (`environment.yaml`), and original audio blueprints (**The Seed World-Pack #001**).

- Official Observatory (English): https://waterdolphinkiller.github.io/sao-100-floors/en/
- Traditional Chinese Edition: https://waterdolphinkiller.github.io/sao-100-floors/
- Japanese Edition: https://waterdolphinkiller.github.io/sao-100-floors/ja/
- Contributor Leaderboard (Verifiable Public Ledger): https://waterdolphinkiller.github.io/sao-100-floors/leaderboard/
- ACL Creature Library: https://waterdolphinkiller.github.io/sao-100-floors/creature-library/
- Technical Architecture & Innovation Dossier: https://waterdolphinkiller.github.io/sao-100-floors/tech-architecture.md
- Live Machine-Readable Status JSON: https://waterdolphinkiller.github.io/sao-100-floors/world-state.json
- Atom / JSON Feed: https://waterdolphinkiller.github.io/sao-100-floors/feed.xml · https://waterdolphinkiller.github.io/sao-100-floors/feed.json
- Primary GitHub Repository: https://github.com/waterdolphinkiller/sao-100-floors
- Decoupled Core Engine (The Seed): https://github.com/waterdolphinkiller/the-seed
- Dual License: **CC BY-SA 4.0** (creative content & 3D assets) / **MIT License** (code & schemas).

## Current Live Progress

<!-- SEO_MD_PROGRESS_START -->
- **Structured Floor Dossiers**: 75 / 100 floors
- **Tower Progress**: 68 / 100 illuminated (12 uncharted F76–F99 floors open)
- **Instant Browser-Playable Worlds**: 49 floors (48 Three.js WebGL/WebGPU 3D worlds & prototypes + 1 data-driven 2D mechanic prototypes)
- **Shared Tower Assets**: 86 shared 3D `.glb` models (48 cross-floor Meshopt PBR pack + 38 Floor 001 assets), 71-clip Kirito Avatar Lab v2.0.0 (`library.html`), Sky Lab v0.3, Near-Weather module, shared system menu & dual-thumb Touch HUD.
<!-- SEO_MD_PROGRESS_END -->

## Key Technical Innovations

- **Neuro-Symbolic / Live Spec Execution**: The `Cardinal / Link Start` engine computes deterministic world state while constraining LLM narration via `response_format: json_schema` dynamic enums (preventing magic-rule violations and restricted NPC hallucinations). Floor 049 parses `boss.md` and `environment.yaml` live at runtime so world flags mechanically reshape boss attacks.
- **Transformed Astronomical Shared Sky v0.3 (`demos/sky-lab/`)**: Real-time JST tower clock, rotated/mirrored `BSC5` star catalog, 35 NASA eclipses, conical `dome-heights.json`, photosensitivity `reduceFlicker` guard, and `near-weather` precipitation coupling.
- **Multi-Engine Web3D Showcase**: Proves spec portability across Three.js WebGPU/TSL + Rapier3D (`F084`), native WebGL2 (`F060`), Cinema Contact AO (`F041`), Hunyuan3D Meshopt PBR with 14/14 L2 shared systems (`F015`), and `SoundForge` procedural WebAudio/Ogg synthesis.
- **AI-Native Integration Contracts**: `systems/integration/` (S01–S21+) with `validate_integration.py --json`, `world-pack.yaml` cross-world portability, `.sao.json` save schema, and versioned ACL creature dependencies.
- **Verifiable Public Contribution Ledger**: `leaderboard/` (v1.1 team-first scoring) archives immutable weekly snapshots on an orphan Git branch (`ledger-snapshots`) with static prerendered HTML and Schema.org `Dataset`.
- **Zero-UI WebMCP Support**: `cardinal-webmcp.js` registers read-only tower query tools for W3C WebMCP-capable browser agents.

## Eight Worldbuilding Modules

1. Stories & Quests (`templates/quest-template.md`)
2. Characters & AI NPC Persona Cards (`systems/characters/`)
3. Boss Mechanics & Creature Ecosystems (`systems/bosses/`, `systems/creatures/`)
4. Magic-Free Sword & Life Skills (`systems/skills/`)
5. Spatial Maps, Conical Scaling & Vertical Labyrinth Alignment (`floors/INDEX.md`)
6. Full-Sensory Environment Specs (`environment.yaml`)
7. Original Music & SoundForge Soundscapes (`audio/`)
8. The Seed Runtime & Shared 3D Labs (`shared/models/`, `shared/avatar/`, `demos/sky-lab/`, `shared/near-weather/`)

## 4-Tier Lore Edit & Conflict Resolution Policy

- **Tier 1 (Polish)**: Typos, formatting, and translations merge swiftly with `@author` notice.
- **Tier 2 (Compatible Expansion)**: Side quests and cameos ping the Floor Keeper with a 7-day anti-stall timeout.
- **Tier 3 (Core Revision)**: Respects original author veto by default, with a parallel `rumors/` outlet for alternate lore.
- **Tier 4 (Charter & Roadmap)**: Public 72-hour RFC consensus under `rfcs/`.
