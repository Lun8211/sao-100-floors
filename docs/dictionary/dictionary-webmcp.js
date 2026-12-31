/**
 * Dictionary WebMCP — Zero-UI progressive enhancement for WebMCP-capable browser agents.
 * Exposes trilingual glossary lookup, coverage metrics, and validated PR proposal drafting
 * without affecting rendering or fetching catalog.json until an agent calls a tool.
 */
const ctx =
  (typeof document !== 'undefined' && document.modelContext) ||
  (typeof navigator !== 'undefined' && navigator.modelContext) ||
  null;

if (ctx && typeof ctx.registerTool === 'function') {
  const base = document.documentElement?.dataset?.dictBase || './';
  let catalogPromise = null;

  function loadCatalog() {
    if (!catalogPromise) {
      catalogPromise = fetch(`${base}catalog.json`).then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status} loading catalog.json`);
        return res.json();
      });
    }
    return catalogPromise;
  }

  const reply = (obj) => ({
    content: [{ type: 'text', text: JSON.stringify(obj, null, 2) }],
  });

  const tools = [
    {
      name: 'search_dictionary_terms',
      description: 'Search SAO 100 Floors trilingual game dictionary entries and repository sources (zh-Hant / en / ja).',
      inputSchema: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Matches ID, source path, names, or descriptions.' },
          scope: { type: 'string', description: 'common, canon, or floor001..floor100.' },
          kind: { type: 'string', enum: ['ui', 'term', 'floor', 'place', 'item', 'npc', 'boss', 'quest', 'skill', 'guild'] },
          missingLocale: { type: 'string', enum: ['en', 'ja'] },
          sourceOnly: { type: 'boolean' },
          limit: { type: 'integer', minimum: 1, maximum: 50, default: 20 },
        },
      },
      execute: async (args = {}) => {
        const catalog = await loadCatalog();
        const q = String(args.query || '').trim().toLowerCase();
        const limit = Math.min(50, Math.max(1, Number(args.limit) || 20));
        const all = [
          ...catalog.entries.map((e) => ({ ...e, sourceOnly: false })),
          ...catalog.sources.map((s) => ({ ...s, sourceOnly: true })),
        ];
        const matches = all.filter((row) => {
          if (args.scope && row.scope !== args.scope) return false;
          if (args.kind && row.kind !== args.kind) return false;
          if (typeof args.sourceOnly === 'boolean' && row.sourceOnly !== args.sourceOnly) return false;
          if (args.missingLocale && row.text?.[args.missingLocale]) return false;
          if (q) {
            const hay = [
              row.id, row.source,
              ...Object.values(row.text || {}),
              ...Object.values(row.description || {}),
            ].join(' ').toLowerCase();
            if (!hay.includes(q)) return false;
          }
          return true;
        });
        return reply({
          total: matches.length,
          items: matches.slice(0, limit),
        });
      },
    },
    {
      name: 'get_dictionary_entry',
      description: 'Fetch exact trilingual names, descriptions, source citations, and static references for a dictionary ID.',
      inputSchema: {
        type: 'object',
        properties: { id: { type: 'string' } },
        required: ['id'],
      },
      execute: async ({ id }) => {
        const catalog = await loadCatalog();
        const entry = catalog.entries.find((e) => e.id === id) || catalog.sources.find((s) => s.id === id);
        if (!entry) return reply({ error: `Entry ${id} not found` });
        return reply(entry);
      },
    },
    {
      name: 'get_translation_coverage',
      description: 'Return live zh-Hant/en/ja translation coverage statistics across official entries and repository sources.',
      inputSchema: { type: 'object', properties: {} },
      execute: async () => {
        const catalog = await loadCatalog();
        const countLang = (rows, lang) => rows.filter((r) => Boolean(r.text?.[lang])).length;
        const byKind = {};
        for (const s of catalog.sources) {
          byKind[s.kind] = byKind[s.kind] || { total: 0, en: 0, ja: 0 };
          byKind[s.kind].total += 1;
          if (s.text?.en) byKind[s.kind].en += 1;
          if (s.text?.ja) byKind[s.kind].ja += 1;
        }
        return reply({
          floors: Object.keys(catalog.floors).length,
          official: {
            total: catalog.entries.length,
            en: countLang(catalog.entries, 'en'),
            ja: countLang(catalog.entries, 'ja'),
          },
          sources: {
            total: catalog.sources.length,
            en: countLang(catalog.sources, 'en'),
            ja: countLang(catalog.sources, 'ja'),
            byKind,
          },
        });
      },
    },
    {
      name: 'draft_translation_proposal',
      description: 'Generate a schema-v1 proposal JSON payload compatible with `python scripts/dictionary.py --apply`.',
      inputSchema: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          scope: { type: 'string' },
          kind: { type: 'string', enum: ['ui', 'term', 'place', 'item', 'npc', 'boss', 'quest', 'skill', 'guild'] },
          text: { type: 'object' },
          description: { type: 'object' },
          source: { type: 'string' },
          reason: { type: 'string' },
        },
        required: ['id', 'scope', 'kind', 'text', 'reason'],
      },
      execute: async (args) => {
        const catalog = await loadCatalog();
        const existing = catalog.entries.find((e) => e.id === args.id) || null;
        const before = existing ? (({ scope, references, ...rest }) => rest)(existing) : null;
        const after = {
          id: args.id,
          kind: args.kind,
          text: args.text,
          status: existing?.status || 'active',
          ...(args.description ? { description: args.description } : {}),
          ...(args.source ? { source: args.source } : {}),
        };
        return reply({
          version: 1,
          scope: args.scope,
          change: { before, after, reason: args.reason },
          applyCommand: `python scripts/dictionary.py --apply ${args.id}.proposal.json`,
        });
      },
    },
  ];

  for (const tool of tools) {
    try {
      ctx.registerTool(tool);
    } catch {
      // Silently ignore duplicate registration or browser policy rejections.
    }
  }
}
