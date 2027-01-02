import { createI18n } from '../shared/i18n/i18n.mjs';
import { DICTIONARY_UI } from './dictionary-ui.mjs';

const $ = id => document.getElementById(id);
const repo = 'https://github.com/waterdolphinkiller/sao-100-floors';
const draftKey = 'aincrad.dictionary.draft.v1';
const limit = 45;
const kinds = ['ui', 'term', 'floor', 'place', 'item', 'npc', 'boss', 'quest', 'skill', 'guild'];
const docEl = document.documentElement;
const assetBase = docEl.dataset.dictBase || './';
const siteHome = docEl.dataset.siteHome || '../';
const locale = createI18n({ bundles: DICTIONARY_UI, preference: docEl.dataset.previewLanguage });
const { t } = locale;

const scopeName = scope => scope.startsWith('floor')
  ? t('scope.floor', { number: Number(scope.slice(5)) })
  : t('scope.' + scope);

const scopeBadgeCode = scope => {
  if (!scope) return 'ALL';
  if (scope === 'common') return 'SYS';
  if (scope === 'canon') return 'CANON';
  return 'F' + scope.slice(5);
};

function splitFloorName(raw = '') {
  const m = raw.match(/^(.+?)[（(](.+)[）)]$/);
  return m ? { main: m[1].trim(), sub: m[2].trim() } : { main: raw, sub: '' };
}

const languageFields = new Map();
const scopeCounts = new Map();
let catalog, official;
let rows = [];
let filteredMatches = [];
let current = null;
let editing = null;
let draft = null;
let shown = limit;
let notice = ['loading'];
let toastTimer = null;
let pickerTarget = 'scope'; // 'scope' | 'edit-scope'
let pickerRange = 'all';
let pickerActiveIdx = 0;
let pickerItems = [];
let cmdActiveIdx = 0;
let cmdItems = [];

function element(tag, text, className) {
  const el = document.createElement(tag);
  if (text !== undefined && text !== null) el.textContent = text;
  if (className) el.className = className;
  return el;
}

function showToast(message) {
  const node = $('toast');
  if (!node) return;
  node.textContent = message;
  node.hidden = false;
  node.style.animation = 'none';
  void node.offsetWidth;
  node.style.animation = '';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { node.hidden = true; }, 2200);
}

async function copyText(text, { toast = null } = {}) {
  const short = text.length > 36 ? text.slice(0, 36) + '…' : text;
  let ok = false;
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      ok = true;
    }
  } catch { /* fall back to execCommand */ }
  if (!ok) {
    const area = document.createElement('textarea');
    area.value = text;
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.append(area);
    area.select();
    try { ok = Boolean(document.execCommand('copy')); } catch { ok = false; }
    area.remove();
  }
  showToast(ok ? (toast || t('copied', { value: short })) : t('copyFailed'));
  return ok;
}

function isMissingLocale(row, lang) {
  return !row.text[lang] || Boolean(row.description?.['zh-Hant'] && !row.description[lang]);
}

function tokenSignature(text) {
  return [...(text ?? '').matchAll(/\{\w+\}/g)].map(m => m[0]).sort().join(',');
}

function escapeMdCell(value) {
  return String(value ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/`/g, '&#96;')
    .replace(/\|/g, '\\|')
    .replace(/\r?\n/g, '<br>');
}

function escapeMdInline(value) {
  return String(value ?? '')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\r?\n/g, ' ');
}

function dictionaryPath(scope) {
  return scope.startsWith('floor')
    ? 'floors/floor-' + scope.slice(5) + '/dictionary.json'
    : 'systems/dictionary/' + scope + '.json';
}

function repoLink(path, { history = false, title = path } = {}) {
  const [file, line] = path.split('#');
  const link = element('a', title);
  link.href = repo + '/' + (history ? 'commits' : 'blob') + '/main/'
    + file.split('/').map(encodeURIComponent).join('/')
    + (line && !history ? '#' + encodeURIComponent(line) : '');
  link.target = '_blank';
  link.rel = 'noopener';
  return link;
}

function announce(key, variables) {
  notice = [key, variables];
  $('notice').textContent = t(...notice);
}

class InvalidProposal extends Error {
  constructor(key, variables) {
    super(t(key, variables));
    this.key = key;
    this.variables = variables;
  }
}

function displayName(row) {
  for (const language of new Set([locale.locale, 'zh-Hant', ...Object.keys(catalog.locales)])) {
    if (row.text[language]) return { text: row.text[language], language };
  }
  return { text: row.id, language: null };
}

function positionLangThumb() {
  const nav = $('display-language');
  const thumb = nav?.querySelector('.lang-thumb');
  const active = nav?.querySelector('[aria-current="true"]');
  if (!thumb || !active) return;
  thumb.style.width = active.offsetWidth + 'px';
  thumb.style.transform = `translateX(${active.offsetLeft - 3}px)`;
}

function syncPickerTrigger(selectId, codeId, textId) {
  const val = $(selectId).value;
  $(codeId).textContent = scopeBadgeCode(val);
  if (!val) {
    $(textId).textContent = t('allScopes');
    return;
  }
  const floor = catalog?.floors?.[val];
  $(textId).textContent = floor ? `${scopeName(val)} · ${splitFloorName(floor.name).main}` : scopeName(val);
}

function syncQuickPills() {
  const status = $('state').value;
  for (const pill of $('quick-pills').querySelectorAll('[data-quick]')) {
    pill.setAttribute('aria-pressed', String(pill.dataset.quick === status));
  }
  const hasFilter = Boolean($('search').value.trim() || $('scope').value || $('kind').value || $('state').value);
  $('reset-filters').hidden = !hasFilter;
  $('search-clear').hidden = !$('search').value;
}

function updateTelemetry() {
  if (!catalog) return;
  const canonCount = catalog.entries.filter(r => r.scope === 'canon').length;
  const total = rows.length || 1;
  const zhCount = rows.filter(r => Boolean(r.text['zh-Hant'])).length;
  const enCount = rows.filter(r => Boolean(r.text.en)).length;
  const jaCount = rows.filter(r => Boolean(r.text.ja)).length;
  const missingEnCount = rows.filter(r => isMissingLocale(r, 'en')).length;
  const missingJaCount = rows.filter(r => isMissingLocale(r, 'ja')).length;
  const zhPct = Math.round((100 * zhCount) / total);
  const enPct = Math.round((100 * enCount) / total);
  const jaPct = Math.round((100 * jaCount) / total);

  $('kpi-entries').textContent = String(catalog.entries.length);
  $('kpi-entries-sub').textContent = t('kpiEntriesSub', { canon: canonCount });
  $('kpi-sources').textContent = catalog.sources.length.toLocaleString();
  const kindCount = new Set(catalog.sources.map(s => s.kind)).size;
  $('kpi-sources-sub').textContent = t('kpiSourcesSub', { kinds: kindCount });
  $('kpi-floors').textContent = String(Object.keys(catalog.floors).length);

  $('cov-zh').style.width = zhPct + '%';
  $('cov-en').style.width = enPct + '%';
  $('cov-ja').style.width = jaPct + '%';
  $('cov-zh-pct').textContent = zhPct + '%';
  $('cov-en-pct').textContent = enPct + '%';
  $('cov-ja-pct').textContent = jaPct + '%';

  $('pill-missing-en').textContent = `${t('missingShort', { code: 'EN' })} (${missingEnCount})`;
  $('pill-missing-ja').textContent = `${t('missingShort', { code: 'JA' })} (${missingJaCount})`;
}

function canLeaveEditor() { return $('editor').hidden || !editing.dirty || confirm(t('editDiscard')); }

function rowMatches(row, query, scopeVal, kindVal, status) {
  if (scopeVal && row.scope !== scopeVal) return false;
  if (kindVal && row.kind !== kindVal) return false;
  if (status) {
    if (status === 'canon') {
      if (row.scope !== 'canon' && !row.anchor) return false;
    } else if (status === 'source') {
      if (!row.sourceOnly) return false;
    } else if (status === 'published') {
      if (row.sourceOnly) return false;
    } else if (status.startsWith('missing-')) {
      const lang = status.slice(8);
      if (!isMissingLocale(row, lang)) return false;
    }
  }
  if (query) {
    return [row.id, row.source, row.summary, ...Object.values(row.text), ...Object.values(row.description ?? {})]
      .some(value => value?.toLowerCase().includes(query));
  }
  return true;
}

function displayList() {
  const query = $('search').value.trim().toLowerCase();
  const scopeVal = $('scope').value;
  const kindVal = $('kind').value;
  const status = $('state').value;
  syncQuickPills();

  filteredMatches = rows.filter(row => rowMatches(row, query, scopeVal, kindVal, status));
  const fragment = document.createDocumentFragment();
  if (!filteredMatches.length) {
    const empty = element('li', t('noResultsHint'), 'empty-state');
    fragment.append(empty);
  }
  for (const row of filteredMatches.slice(0, shown)) {
    const name = displayName(row);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'entry-btn';
    if (row === current) button.setAttribute('aria-current', 'true');

    const top = element('div', '', 'entry-top');
    const titleSpan = element('span', name.text, 'entry-title');
    if (name.language) titleSpan.lang = name.language;
    const dots = element('span', '', 'lang-dots');
    for (const [code, label] of [['zh-Hant', '繁'], ['en', 'EN'], ['ja', 'JA']]) {
      dots.append(element('span', label, 'l-dot ' + (row.text[code] ? 'ok' : 'miss')));
    }
    top.append(titleSpan, dots);

    const idLine = element('span', row.id, 'entry-id-line');
    const badges = element('div', '', 'entry-badges');
    badges.append(element('span', scopeBadgeCode(row.scope), 'tag scope'));
    badges.append(element('span', t('kind.' + row.kind), 'tag kind'));
    if (row.scope === 'canon' || row.anchor) badges.append(element('span', t('scope.canon'), 'tag canon'));
    badges.append(element('span', row.sourceOnly ? t('sourceOnly') : t('status.' + row.status), 'tag ' + (row.sourceOnly ? 'source' : row.status)));
    if (name.language && name.language !== locale.locale) {
      badges.append(element('span', t('fallback', { language: t('langName.' + name.language) }), 'tag fallback'));
    }

    button.append(top, idLine, badges);
    button.addEventListener('click', () => {
      if (!canLeaveEditor()) return;
      selectEntry(row);
    });
    const item = document.createElement('li');
    item.append(button);
    fragment.append(item);
  }
  $('results').replaceChildren(fragment);
  $('count').textContent = filteredMatches.length
    ? `${Math.min(shown, filteredMatches.length)} / ${filteredMatches.length}`
    : t('noResults');
  $('more').hidden = shown >= filteredMatches.length;
}

function selectEntry(row, { focus = true, updateUrl = true } = {}) {
  showRecord(row, { focus });
  const idx = filteredMatches.indexOf(row);
  if (idx >= shown) {
    shown = Math.min(filteredMatches.length, Math.ceil((idx + 1) / limit) * limit);
    displayList();
  }
  for (const active of $('results').querySelectorAll('[aria-current]')) active.removeAttribute('aria-current');
  if (idx >= 0) {
    const btn = $('results').querySelectorAll('.entry-btn')[idx];
    btn?.setAttribute('aria-current', 'true');
    btn?.scrollIntoView({ block: 'nearest' });
  }
  if (updateUrl && row) {
    const url = new URL(location.href);
    url.searchParams.set('entry', row.id);
    history.replaceState(null, '', url);
  }
  if (window.innerWidth <= 900) $('workspace').classList.add('show-detail');
}

function permissions(scope) {
  if (scope === 'canon') return t('protected');
  if (scope === 'common') return t('sharedReview');
  const floor = catalog.floors[scope];
  const keeper = floor?.keeper && floor.keeper !== '—' ? floor.keeper : t('noKeeper');
  return t('floorReview', { keeper });
}

function renderOverviewDashboard() {
  $('detail-badges').replaceChildren();
  $('detail-quick-actions').replaceChildren();
  $('detail-title').textContent = t('detail');
  $('detail-title').lang = locale.locale;

  const missingJa = rows.filter(r => isMissingLocale(r, 'ja')).length;
  const missingEn = rows.filter(r => isMissingLocale(r, 'en')).length;
  const canonN = rows.filter(r => r.scope === 'canon' || r.anchor).length;
  const uiN = rows.filter(r => r.kind === 'ui').length;

  const wrap = document.createElement('div');
  wrap.append(element('p', t('overviewLead'), 'muted'));

  const grid = element('div', '', 'overview-grid');
  const missions = [
    ['BOUNTY · JA', t('missionJa'), t('missionJaSub', { count: missingJa }), () => applyQuickFilter('', '', 'missing-ja')],
    ['BOUNTY · EN', t('missionEn'), t('missionEnSub', { count: missingEn }), () => applyQuickFilter('', '', 'missing-en')],
    ['PROTECTED', t('missionCanon'), t('missionCanonSub') + ` (${canonN})`, () => applyQuickFilter('', '', 'canon')],
    ['RUNTIME UI', t('missionUi'), t('missionUiSub') + ` (${uiN})`, () => applyQuickFilter('', 'ui', 'published')],
  ];
  for (const [kicker, heading, sub, handler] of missions) {
    const card = element('button', '', 'mission-card');
    card.type = 'button';
    card.append(element('span', kicker), element('strong', heading), element('small', sub));
    card.addEventListener('click', handler);
    grid.append(card);
  }
  wrap.append(grid);

  const flow = element('div', '', 'workflow-strip');
  flow.append(element('h3', t('flowTitle')));
  const steps = element('ol', '', 'workflow-steps');
  for (const [num, txt] of [['01', t('flow1')], ['02', t('flow2')], ['03', t('flow3')]]) {
    const li = document.createElement('li');
    li.append(element('strong', 'STEP ' + num), element('span', txt));
    steps.append(li);
  }
  flow.append(steps);
  wrap.append(flow);
  $('record').replaceChildren(wrap);
}

function applyQuickFilter(scopeVal, kindVal, stateVal) {
  $('scope').value = scopeVal;
  $('kind').value = kindVal;
  $('state').value = stateVal;
  syncPickerTrigger('scope', 'scope-trigger-code', 'scope-trigger-text');
  shown = limit;
  displayList();
}

function metaCell(grid, label, value, { full = false, language } = {}) {
  if (!value) return;
  const box = element('div', '', 'meta-item' + (full ? ' full' : ''));
  const dd = element('dd', typeof value === 'string' ? value : '');
  if (language) dd.lang = language;
  if (typeof value !== 'string') dd.append(value);
  box.append(element('dt', label), dd);
  grid.append(box);
}

function buildPlaceholderPreview(row) {
  const tokenSet = new Set();
  for (const source of [...Object.values(row.text || {}), ...Object.values(row.description || {})]) {
    for (const m of source.matchAll(/\{(\w+)\}/g)) tokenSet.add(m[1]);
  }
  if (!tokenSet.size) return null;
  const box = element('div', '', 'preview-box');
  box.append(element('h4', t('previewTitle')));
  const inputsRow = element('div', '', 'preview-inputs');
  const vars = Object.create(null);
  const sampleOut = element('p', '', 'preview-output');
  const render = () => {
    const base = row.text[locale.locale] || row.text['zh-Hant'] || '';
    sampleOut.textContent = base.replace(/\{(\w+)\}/g, (tok, k) => (Object.hasOwn(vars, k) && vars[k] ? vars[k] : tok));
  };
  for (const key of tokenSet) {
    vars[key] = key;
    const lbl = document.createElement('label');
    lbl.append(element('code', `{${key}}`));
    const inp = document.createElement('input');
    inp.value = key;
    inp.addEventListener('input', () => { vars[key] = inp.value; render(); });
    lbl.append(inp);
    inputsRow.append(lbl);
  }
  render();
  box.append(inputsRow, sampleOut);
  return box;
}

function showRecord(row, { focus = true } = {}) {
  current = row;
  $('editor').hidden = true;
  $('review').hidden = true;
  $('record').hidden = false;
  if (!row) {
    renderOverviewDashboard();
    return;
  }

  const name = displayName(row);
  $('detail-title').textContent = name.text;
  $('detail-title').lang = name.language || locale.locale;

  const badgeRow = $('detail-badges');
  badgeRow.replaceChildren(
    element('span', scopeBadgeCode(row.scope) + ' · ' + scopeName(row.scope), 'tag scope'),
    element('span', t('kind.' + row.kind), 'tag kind'),
    element('span', row.sourceOnly ? t('sourceOnly') : t('status.' + row.status), 'tag ' + (row.sourceOnly ? 'source' : row.status)),
  );
  if (row.scope !== 'canon' && row.anchor) badgeRow.append(element('span', t('scope.canon'), 'tag canon'));

  const quick = $('detail-quick-actions');
  const copyIdBtn = element('button', t('copyId'), 'btn-chip');
  copyIdBtn.type = 'button';
  copyIdBtn.addEventListener('click', () => copyText(row.id));
  const copyLinkBtn = element('button', t('copyLink'), 'btn-chip');
  copyLinkBtn.type = 'button';
  copyLinkBtn.addEventListener('click', () => {
    const url = new URL(location.href);
    url.searchParams.set('entry', row.id);
    copyText(url.toString());
  });
  quick.replaceChildren(copyIdBtn, copyLinkBtn);

  const frag = document.createDocumentFragment();

  // 3-column Trilingual Matrix Cards
  const matrix = element('div', '', 'locale-matrix');
  for (const [code, label] of Object.entries(catalog.locales)) {
    const hasText = Boolean(row.text[code]);
    const card = element('div', '', 'locale-card' + (hasText ? '' : ' is-missing'));
    const head = element('div', '', 'locale-card-head');
    head.append(element('strong', label), element('code', code));
    card.append(head);
    const term = element('p', hasText ? row.text[code] : t('untranslated'), 'locale-term' + (hasText ? '' : ' is-empty'));
    if (hasText) term.lang = code;
    card.append(term);
    if (row.description?.[code]) {
      const desc = element('p', row.description[code], 'locale-desc');
      desc.lang = code;
      card.append(desc);
    }
    if (!hasText) {
      const cta = element('button', t('translateThis', { language: t('langName.' + code) }), 'btn-chip');
      cta.type = 'button';
      cta.addEventListener('click', () => {
        showEditor(row.scope, row.sourceOnly ? null : raw(row), row.sourceOnly ? row : null);
        languageFields.get(code)?.text?.focus();
      });
      card.append(cta);
    }
    matrix.append(card);
  }
  frag.append(matrix);

  // Read-only summary extracted from repository specs (kept separate from formal descriptions)
  if (row.sourceOnly && row.summary) {
    const sumBox = element('div', '', 'summary-box');
    sumBox.append(element('span', t('sourceSummary'), 'summary-label'));
    const sumText = element('p', row.summary, 'summary-text');
    sumText.lang = 'zh-Hant';
    sumBox.append(sumText);
    frag.append(sumBox);
  }

  // Live Interpolation Preview (only when placeholders exist)
  const previewNode = buildPlaceholderPreview(row);
  if (previewNode) frag.append(previewNode);

  // Code Integration Snippet for floor authors
  const snippet = element('div', '', 'snippet-box');
  const sHead = element('div', '', 'snippet-head');
  sHead.append(element('span', t('snippetTitle')));
  const jsExpr = `t('${row.id}')`;
  const htmlExpr = `<span data-i18n="${row.id}"></span>`;
  snippet.append(sHead);
  for (const expr of [jsExpr, htmlExpr]) {
    const sRow = element('div', '', 'snippet-code-row');
    sRow.append(element('code', expr));
    const cp = element('button', t('copy'), 'btn-chip');
    cp.type = 'button';
    cp.addEventListener('click', () => copyText(expr));
    sRow.append(cp);
    snippet.append(sRow);
  }
  frag.append(snippet);

  // Structured Metadata Grid
  const grid = element('dl', '', 'meta-grid');
  metaCell(grid, t('inputId'), row.id);
  metaCell(grid, t('permissions'), permissions(row.scope));
  if (row.note) metaCell(grid, t('note'), row.note, { full: true });
  if (row.anchor) metaCell(grid, t('anchor'), t('anchorInfo'), { full: true });
  if (row.source) metaCell(grid, t('source'), repoLink(row.source));
  if (!row.sourceOnly) metaCell(grid, t('history'), repoLink(dictionaryPath(row.scope), { history: true, title: t('viewHistory') }));
  if (row.references?.length) {
    const ul = element('ul', '', 'ref-chips');
    for (const path of row.references) {
      const li = document.createElement('li');
      li.append(repoLink(path));
      ul.append(li);
    }
    metaCell(grid, t('references'), ul, { full: true });
  }
  frag.append(grid);

  const editBtn = element('button', t(row.sourceOnly ? 'fromSource' : 'edit'), 'btn-amber');
  editBtn.type = 'button';
  editBtn.addEventListener('click', () => showEditor(row.scope, row.sourceOnly ? null : raw(row), row.sourceOnly ? row : null));
  frag.append(editBtn);

  $('record').replaceChildren(frag);
  if (focus) $('detail-title').focus();
}

function raw(row) {
  const { scope, references, sourceOnly, ...data } = row;
  return data;
}

function updateTokenCheck() {
  const status = $('token-status');
  const zhText = languageFields.get('zh-Hant')?.text.value ?? '';
  const zhDesc = languageFields.get('zh-Hant')?.description.value ?? '';
  const baseT = tokenSignature(zhText);
  const nonEmptyDescs = [...languageFields]
    .map(([code, inputs]) => [code, inputs.description.value.trim()])
    .filter(([, val]) => val);
  const descBaseline = zhDesc.trim() ? ['zh-Hant', zhDesc] : (nonEmptyDescs[0] ?? ['zh-Hant', '']);
  const baseD = tokenSignature(descBaseline[1]);
  const anyNonZhTextTokens = [...languageFields].some(
    ([code, inputs]) => code !== 'zh-Hant' && inputs.text.value.trim() && tokenSignature(inputs.text.value),
  );
  const anyDescTokens = nonEmptyDescs.some(([, val]) => tokenSignature(val));
  if (!baseT && !baseD && !anyNonZhTextTokens && !anyDescTokens) {
    status.hidden = true;
    return;
  }
  for (const [code, inputs] of languageFields) {
    if (code !== 'zh-Hant' && inputs.text.value.trim() && tokenSignature(inputs.text.value) !== baseT) {
      status.hidden = false;
      status.className = 'token-status warn';
      status.textContent = t('tokenWarn', { language: t('langName.' + code), tokens: baseT || '—' });
      return;
    }
    if (code !== descBaseline[0] && inputs.description.value.trim() && tokenSignature(inputs.description.value) !== baseD) {
      status.hidden = false;
      status.className = 'token-status warn';
      status.textContent = t('tokenWarn', { language: t('langName.' + code), tokens: baseD || '—' });
      return;
    }
  }
  status.hidden = false;
  status.className = 'token-status ok';
  status.textContent = t('tokenOk', { tokens: [baseT, baseD].filter(Boolean).join(' · ') });
}

function updateCharCounters() {
  for (const [, inputs] of languageFields) {
    inputs.textCount.textContent = `${[...inputs.text.value].length} / 240`;
    inputs.descCount.textContent = `${[...inputs.description.value].length} / 800`;
  }
}

function showEditor(scope, before, source, previous = before, reason = '') {
  editing = { before, dirty: false };
  $('record').hidden = true;
  $('review').hidden = true;
  $('editor').hidden = false;
  $('detail-badges').replaceChildren(element('span', scopeBadgeCode(scope), 'tag scope'));
  $('detail-quick-actions').replaceChildren();
  $('detail-title').textContent = t(before ? 'editTitle' : 'add');
  $('detail-title').lang = locale.locale;
  $('edit-scope').value = scope;
  $('edit-scope').disabled = !!before;
  $('edit-scope-trigger').disabled = !!before;
  syncPickerTrigger('edit-scope', 'edit-scope-code', 'edit-scope-text');
  $('key').readOnly = !!before;
  $('key').value = previous?.id ?? scope + '.';
  $('edit-kind').value = previous?.kind ?? (source?.kind === 'floor' ? 'place' : source?.kind) ?? 'ui';
  for (const [language, inputs] of languageFields) {
    inputs.text.value = (previous ?? source)?.text?.[language] ?? '';
    inputs.description.value = (previous ?? source)?.description?.[language] ?? '';
  }
  $('source').value = (previous ?? source)?.source ?? '';
  $('note').value = previous?.note ?? '';
  $('reason').value = reason;
  $('deprecated').checked = previous?.status === 'deprecated';
  updatePermissions();
  updateCharCounters();
  updateTokenCheck();
  if (window.innerWidth <= 900) $('workspace').classList.add('show-detail');
  $('detail-title').focus();
}

function updatePermissions() {
  const scope = $('edit-scope').value;
  $('permissions').textContent = permissions(scope);
  $('permissions').className = 'perm-banner' + (scope === 'canon' ? ' is-canon' : '');
  $('source').required = scope === 'canon';
  $('remove').hidden = !editing.before || scope === 'canon' || !!official.get(editing.before.id)?.references.length;
}

function readEntry() {
  const values = field => Object.fromEntries(
    [...languageFields].map(([language, inputs]) => [language, inputs[field].value.trim()]).filter(([, value]) => value));
  const entry = {
    id: $('key').value.trim(), kind: $('edit-kind').value, text: values('text'),
    status: $('deprecated').checked ? 'deprecated' : 'active',
  };
  const description = values('description');
  if (Object.keys(description).length) entry.description = description;
  for (const key of ['source', 'note']) if ($(key).value.trim()) entry[key] = $(key).value.trim();
  return entry;
}

function inspectProposal(proposal) {
  if (proposal?.version !== 1 || !proposal.change || !['common', 'canon', ...Object.keys(catalog.floors)].includes(proposal.scope)) {
    throw new InvalidProposal('invalidFile');
  }
  const { scope, change: { before, after, reason } } = proposal;
  const token = /^[a-z0-9]+(?:[._-][a-z0-9]+)*$/;
  if (typeof reason !== 'string' || !reason.trim() || [...reason].length > 500 || (!before && !after)
      || before === undefined || after === undefined) {
    throw new InvalidProposal('invalidReason');
  }
  const key = (before ?? after).id;
  if (typeof key !== 'string' || !key.startsWith(scope + '.') || !token.test(key) || key.length > 120 || (before && after && before.id !== after.id)) {
    throw new InvalidProposal('invalidId', { prefix: scope + '.' });
  }
  const published = official.get(key);
  const equal = (one, two) => JSON.stringify(normalize(one)) === JSON.stringify(normalize(two));
  if (!equal(before, published ? raw(published) : null)) {
    throw new InvalidProposal('stale');
  }
  if (equal(before, after)) throw new InvalidProposal('noChange');
  if (!after && (scope === 'canon' || published?.references.length)) {
    throw new InvalidProposal('blockedDelete');
  }
  if (!after) return;
  if (!kinds.includes(after.kind) || after.kind === 'floor'
      || !['active', 'deprecated'].includes(after.status)
      || Object.keys(after).some(key => !['id', 'kind', 'text', 'status', 'description', 'note', 'source'].includes(key))) {
    throw new InvalidProposal('invalidFields');
  }
  if (typeof after.text?.['zh-Hant'] !== 'string' || !after.text['zh-Hant'].trim()) throw new InvalidProposal('requiredZh');
  for (const [values, max, requireZh] of [[after.text, 240, true], [after.description === undefined ? {} : after.description, 800, false]]) {
    if (!values || typeof values !== 'object' || Array.isArray(values)) throw new InvalidProposal('invalidText');
    const entries = Object.entries(values);
    for (const [language, value] of entries) {
      if (!languageFields.has(language) || typeof value !== 'string' || !value.trim() || [...value].length > max) {
        throw new InvalidProposal('invalidText');
      }
    }
    if (entries.length) {
      const baseKey = requireZh || Object.hasOwn(values, 'zh-Hant') ? 'zh-Hant' : entries[0][0];
      const expected = tokenSignature(values[baseKey]);
      if (entries.some(([, value]) => tokenSignature(value) !== expected)) {
        throw new InvalidProposal('invalidTokens');
      }
    }
  }
  if (after.note !== undefined && (typeof after.note !== 'string' || [...after.note].length > 500)) throw new InvalidProposal('invalidNote');
  if (scope === 'canon' || (after.source !== undefined && after.source !== '')) {
    const filePart = typeof after.source === 'string' ? after.source.split('#', 1)[0] : '';
    if (typeof after.source !== 'string' || !/^[a-zA-Z0-9_. /-]+(?:#L[1-9]\d*)?$/.test(after.source)
        || filePart.startsWith('/') || filePart.split('/').includes('..') || after.source.length > 240) {
      throw new InvalidProposal('invalidSource');
    }
  }
}

function normalize(value) {
  if (value === null || typeof value !== 'object') return value;
  return Object.fromEntries(Object.keys(value).sort().map(key => [key, normalize(value[key])]));
}

const draftId = proposal => (proposal.change.after ?? proposal.change.before).id;

function flattenForDiff(obj) {
  if (!obj) return {};
  const flat = { id: obj.id, kind: obj.kind, status: obj.status };
  for (const code of Object.keys(catalog.locales)) {
    flat[`text.${code}`] = obj.text?.[code] ?? '';
    flat[`description.${code}`] = obj.description?.[code] ?? '';
  }
  flat.source = obj.source ?? '';
  flat.note = obj.note ?? '';
  return flat;
}

function renderSemanticDiff(before, after) {
  const b = flattenForDiff(before);
  const a = flattenForDiff(after);
  const keys = [...new Set([...Object.keys(b), ...Object.keys(a)])];
  const changes = keys.filter(k => (b[k] ?? '') !== (a[k] ?? ''));
  const container = $('semantic-diff');
  if (!changes.length) {
    container.replaceChildren(element('p', t('diffEmpty'), 'muted'));
    return;
  }
  const table = element('table', '', 'diff-table');
  const thead = document.createElement('thead');
  const headRow = document.createElement('tr');
  for (const label of [t('fieldCol'), t('before'), t('after')]) headRow.append(element('th', label));
  thead.append(headRow);
  const tbody = document.createElement('tbody');
  for (const k of changes) {
    const tr = document.createElement('tr');
    tr.append(element('td', k), element('td', b[k] || '—', 'diff-old'), element('td', a[k] || '—', 'diff-new'));
    tbody.append(tr);
  }
  table.append(thead, tbody);
  container.replaceChildren(table);
}

function githubEditUrl(scope) {
  const path = dictionaryPath(scope);
  const existingScopes = Array.isArray(catalog.existingDictionaryScopes)
    ? new Set(catalog.existingDictionaryScopes)
    : null;
  const hasPublishedInScope = existingScopes
    ? existingScopes.has(scope)
    : (scope === 'common' || scope === 'canon' || catalog.entries.some(entry => entry.scope === scope));
  if (hasPublishedInScope) {
    return `${repo}/edit/main/${path.split('/').map(encodeURIComponent).join('/')}`;
  }
  const dir = path.slice(0, path.lastIndexOf('/'));
  return `${repo}/new/main/${dir.split('/').map(encodeURIComponent).join('/')}?filename=dictionary.json`;
}

function buildProposalMarkdown(proposal) {
  const { scope, change: { before, after, reason } } = proposal;
  const id = draftId(proposal);
  const target = dictionaryPath(scope);
  const b = flattenForDiff(before);
  const a = flattenForDiff(after);
  const fields = [...new Set([...Object.keys(b), ...Object.keys(a)])]
    .filter(k => (b[k] ?? '') !== (a[k] ?? ''));
  const tableRows = fields.length
    ? fields.map(k => `| \`${k}\` | ${escapeMdCell(b[k] || '—')} | ${escapeMdCell(a[k] || '—')} |`).join('\n')
    : '| — | — | — |';
  const jsonBlock = JSON.stringify(proposal, null, 2);
  return [
    `## 詞典提案：\`${id}\`（${scope}）`,
    '',
    `- **目標檔案**：\`${target}\``,
    `- **修改原因**：${escapeMdInline(reason)}`,
    `- **審核說明**：${escapeMdInline(permissions(scope))}`,
    '',
    '### 欄位變更',
    '',
    '| 欄位 | 修改前 | 修改後 |',
    '| :--- | :--- | :--- |',
    tableRows,
    '',
    '### 提案 JSON（可直接交由維護者執行套用）',
    '',
    '```json',
    jsonBlock,
    '```',
    '',
    '### 套用指令',
    '',
    '```bash',
    `python scripts/dictionary.py --apply ${id}.proposal.json`,
    'python scripts/dictionary.py --check',
    '```',
  ].join('\n');
}

function renderReview() {
  $('record').hidden = true;
  $('editor').hidden = true;
  $('review').hidden = false;
  $('detail-badges').replaceChildren(element('span', scopeBadgeCode(draft.scope), 'tag scope'));
  $('detail-quick-actions').replaceChildren();
  $('detail-title').textContent = t('draft');
  $('detail-title').lang = locale.locale;
  const { scope, change: { before, after, reason } } = draft;
  $('review-message').textContent = permissions(scope) + ' ' + t('reviewReason', { reason });
  $('review-message').className = 'perm-banner' + (scope === 'canon' ? ' is-canon' : '');
  renderSemanticDiff(before, after);
  $('before').textContent = before ? JSON.stringify(before, null, 2) : t('created');
  $('after').textContent = after ? JSON.stringify(after, null, 2) : t('deleted');
  $('review-path').textContent = dictionaryPath(scope);
  $('apply-command').textContent = 'python scripts/dictionary.py --apply ' + draftId(draft) + '.proposal.json';
  const ghEdit = $('github-edit');
  if (ghEdit) ghEdit.href = githubEditUrl(scope);
  if (window.innerWidth <= 900) $('workspace').classList.add('show-detail');
}

function preview(proposal, { save = true } = {}) {
  inspectProposal(proposal);
  if (save && draft && draftId(draft) !== draftId(proposal) && !confirm(t('draftReplace'))) return;
  draft = proposal;
  let stored = !save;
  if (save) {
    try { localStorage.setItem(draftKey, JSON.stringify(proposal)); stored = true; } catch { /* backup downloadable */ }
  }
  $('view-draft').hidden = false;
  renderReview();
  $('review-title').focus();
  announce(stored ? 'draftReady' : 'draftStorage');
  if (save) showToast(t(stored ? 'draftReady' : 'draftStorage'));
}

function submit(after) {
  try {
    preview({
      version: 1, scope: $('edit-scope').value,
      change: { before: editing.before, after, reason: $('reason').value.trim() },
    });
  } catch (error) { announce(error.key || 'invalidFile', error.variables); }
}

function registerFields(code, language) {
  const fieldset = document.createElement('fieldset');
  fieldset.append(element('legend', `${language} (${code})`));
  const inputs = {};
  for (const [key, tag, max, message, countKey] of [
    ['text', 'input', 240, 'name', 'textCount'],
    ['description', 'textarea', 800, 'description', 'descCount'],
  ]) {
    const label = document.createElement('label');
    const head = element('span', '', 'label-head');
    const caption = element('span', t(message, { language }));
    const counter = element('span', `0 / ${max}`, 'char-count');
    head.append(caption, counter);
    const input = document.createElement(tag);
    input.id = (key === 'text' ? 'term-' : 'description-') + code;
    input.lang = code;
    input.maxLength = max;
    input.required = key === 'text' && code === 'zh-Hant';
    label.append(head, input);
    fieldset.append(label);
    inputs[key] = input;
    inputs[key + 'Label'] = caption;
    inputs[countKey] = counter;
  }
  languageFields.set(code, inputs);
  $('translation-fields').append(fieldset);
}

/* ——— Custom Searchable Scope / Floor Picker (replaces 102-row native select) ——— */
function buildScopeCounts() {
  scopeCounts.clear();
  for (const row of rows) {
    const cur = scopeCounts.get(row.scope) || { official: 0, sources: 0 };
    if (row.sourceOnly) cur.sources += 1;
    else cur.official += 1;
    scopeCounts.set(row.scope, cur);
  }
}

function openScopePicker(targetSelectId) {
  if (!catalog) return;
  pickerTarget = targetSelectId;
  pickerRange = 'all';
  pickerActiveIdx = 0;
  $('scope-search').value = '';
  for (const tab of $('strata-tabs').querySelectorAll('[role="tab"]')) {
    tab.setAttribute('aria-selected', String(tab.dataset.range === 'all'));
  }
  renderScopePicker();
  $('scope-picker').showModal();
  requestAnimationFrame(() => $('scope-search').focus());
}

function renderScopePicker() {
  const query = $('scope-search').value.trim().toLowerCase();
  const includeAll = pickerTarget === 'scope';
  const currentVal = $(pickerTarget).value;
  const options = [];
  if (includeAll) {
    options.push({
      value: '', code: 'ALL', title: t('allScopes'),
      sub: t('allScopeSub', { total: rows.length, official: catalog.entries.length, sources: catalog.sources.length }),
      isCore: true, count: '',
    });
  }
  options.push(
    { value: 'common', code: 'SYS', title: t('scope.common'), sub: t('sharedReview'), isCore: true, count: formatScopeCount('common') },
    { value: 'canon', code: 'CANON', title: t('scope.canon'), sub: t('protected'), isCore: true, count: formatScopeCount('canon') },
  );
  for (const [scopeKey, floor] of Object.entries(catalog.floors)) {
    const num = Number(scopeKey.slice(5));
    const parts = splitFloorName(floor.name);
    const keeper = floor.keeper && floor.keeper !== '—' ? floor.keeper : t('noKeeper');
    options.push({
      value: scopeKey,
      code: 'F' + scopeKey.slice(5),
      num,
      title: `${scopeName(scopeKey)} · ${parts.main}`,
      sub: [parts.sub, keeper].filter(Boolean).join(' · '),
      isCore: false,
      count: formatScopeCount(scopeKey),
    });
  }

  pickerItems = options.filter(opt => {
    if (pickerRange === 'core' && !opt.isCore) return false;
    if (pickerRange.includes('-')) {
      if (opt.isCore) return false;
      const [lo, hi] = pickerRange.split('-').map(Number);
      if (opt.num < lo || opt.num > hi) return false;
    }
    if (!query) return true;
    return `${opt.value} ${opt.code} ${opt.num ?? ''} ${opt.title} ${opt.sub}`.toLowerCase().includes(query);
  });

  if (pickerActiveIdx >= pickerItems.length) pickerActiveIdx = 0;
  const frag = document.createDocumentFragment();
  pickerItems.forEach((opt, i) => {
    const li = document.createElement('li');
    const btn = element('button', '', 'scope-opt' + (i === pickerActiveIdx ? ' is-active' : ''));
    btn.type = 'button';
    btn.setAttribute('role', 'option');
    btn.setAttribute('aria-selected', String(opt.value === currentVal));
    btn.append(element('span', opt.code, 'scope-opt-badge' + (opt.isCore ? ' is-core' : '')));
    const body = element('span', '', 'scope-opt-body');
    body.append(element('span', opt.title, 'scope-opt-title'), element('span', opt.sub, 'scope-opt-sub'));
    btn.append(body);
    if (opt.count) btn.append(element('span', opt.count, 'scope-opt-count'));
    btn.addEventListener('click', () => commitScopeSelection(opt.value));
    li.append(btn);
    frag.append(li);
  });
  $('scope-list').replaceChildren(frag);
  $('scope-picker-count').textContent = t('scopeMatches', { count: pickerItems.length });
}

function formatScopeCount(scope) {
  const c = scopeCounts.get(scope) || { official: 0, sources: 0 };
  if (!c.official && !c.sources) return '';
  return `${c.official}/${c.sources}`;
}

function commitScopeSelection(value) {
  const sel = $(pickerTarget);
  sel.value = value;
  if (pickerTarget === 'scope') {
    syncPickerTrigger('scope', 'scope-trigger-code', 'scope-trigger-text');
    shown = limit;
    displayList();
  } else {
    syncPickerTrigger('edit-scope', 'edit-scope-code', 'edit-scope-text');
    const currentKey = $('key').value.trim();
    const keyParts = currentKey ? currentKey.split('.') : [];
    $('key').value = keyParts.length > 1 ? [value, ...keyParts.slice(1)].join('.') : `${value}.`;
    if (editing) editing.dirty = true;
    updatePermissions();
  }
  $('scope-picker').close();
}

/* ——— Cardinal Quick Command Palette (Ctrl/Cmd+K) ——— */
function openCommandPalette() {
  if (!catalog) return;
  $('cmd-input').value = '';
  cmdActiveIdx = 0;
  renderCommandPalette();
  $('cmd-palette').showModal();
  requestAnimationFrame(() => $('cmd-input').focus());
}

function renderCommandPalette() {
  const q = $('cmd-input').value.trim().toLowerCase();
  const baseActions = [
    { badge: 'ACT', title: t('add'), sub: t('cmdNewProposal'), run: () => { if (canLeaveEditor()) showEditor($('scope').value || 'common', null); } },
    { badge: 'FLT', title: t('missionJa'), sub: t('missingFilter', { language: t('langName.ja') }), run: () => applyQuickFilter('', '', 'missing-ja') },
    { badge: 'FLT', title: t('missionEn'), sub: t('missingFilter', { language: t('langName.en') }), run: () => applyQuickFilter('', '', 'missing-en') },
    { badge: 'FLT', title: t('scope.canon'), sub: t('missionCanonSub'), run: () => applyQuickFilter('', '', 'canon') },
    { badge: 'FLR', title: t('chooseScope'), sub: t('scopePickerSub'), run: () => openScopePicker('scope') },
    ...Object.entries(catalog.locales).map(([code, label]) => ({
      badge: code.toUpperCase(),
      title: label,
      sub: t('language'),
      run: () => switchLocale(code),
    })),
  ];

  const matchingTerms = q
    ? rows.filter(r => [r.id, ...Object.values(r.text)].some(v => v?.toLowerCase().includes(q))).slice(0, 8).map(r => ({
      badge: scopeBadgeCode(r.scope),
      title: displayName(r).text,
      sub: r.id,
      run: () => { if (canLeaveEditor()) selectEntry(r); },
    }))
    : [];

  const matchingFloors = q
    ? Object.entries(catalog.floors).filter(([k, f]) => `${k} ${f.name}`.toLowerCase().includes(q)).slice(0, 4).map(([k, f]) => ({
      badge: 'F' + k.slice(5),
      title: `${scopeName(k)} · ${splitFloorName(f.name).main}`,
      sub: f.keeper || t('noKeeper'),
      run: () => applyQuickFilter(k, '', ''),
    }))
    : [];

  cmdItems = [
    ...matchingTerms,
    ...matchingFloors,
    ...baseActions.filter(a => !q || `${a.title} ${a.sub}`.toLowerCase().includes(q)),
  ];
  if (cmdActiveIdx >= cmdItems.length) cmdActiveIdx = 0;
  const frag = document.createDocumentFragment();
  cmdItems.forEach((item, i) => {
    const li = document.createElement('li');
    const btn = element('button', '', 'cmd-opt' + (i === cmdActiveIdx ? ' is-active' : ''));
    btn.type = 'button';
    btn.setAttribute('role', 'option');
    btn.setAttribute('aria-selected', String(i === cmdActiveIdx));
    btn.append(element('span', item.badge, 'scope-opt-badge is-core'));
    const body = element('span', '', 'scope-opt-body');
    body.append(element('span', item.title, 'scope-opt-title'), element('span', item.sub, 'scope-opt-sub'));
    btn.append(body);
    btn.addEventListener('click', () => { $('cmd-palette').close(); item.run(); });
    li.append(btn);
    frag.append(li);
  });
  $('cmd-list').replaceChildren(frag);
}

function switchLocale(code) {
  locale.setLocale(code);
  const url = new URL(location.href);
  url.searchParams.set('lang', locale.locale);
  history.replaceState(null, '', url);
  translatePage();
}

function translatePage() {
  locale.apply();
  for (const link of $('display-language').querySelectorAll('[data-locale]')) {
    if (link.dataset.locale === locale.locale) link.setAttribute('aria-current', 'true');
    else link.removeAttribute('aria-current');
  }
  positionLangThumb();
  document.title = t('title');
  const home = $('home');
  home.href = siteHome.includes('/en/') || siteHome.includes('/ja/')
    ? (locale.locale === 'zh-Hant' ? '../../' : `../../${locale.locale}/`)
    : siteHome + (locale.locale === 'zh-Hant' ? '' : locale.locale + '/');
  $('notice').textContent = t(...notice);
  if (!catalog) {
    $('detail-title').textContent = t('detail');
    return;
  }
  for (const select of [$('scope'), $('edit-scope')]) {
    for (const option of select.options) if (option.value) {
      const floor = catalog.floors[option.value];
      option.textContent = scopeName(option.value) + (floor ? ' · ' + floor.name : '');
    }
  }
  syncPickerTrigger('scope', 'scope-trigger-code', 'scope-trigger-text');
  syncPickerTrigger('edit-scope', 'edit-scope-code', 'edit-scope-text');
  for (const select of [$('kind'), $('edit-kind')]) {
    for (const option of select.options) if (option.value) option.textContent = t('kind.' + option.value);
  }
  for (const [code, inputs] of languageFields) {
    const localizedName = t('langName.' + code);
    if (code !== 'zh-Hant') $('state').querySelector('[value="missing-' + code + '"]').textContent = t('missingFilter', { language: localizedName });
    inputs.textLabel.textContent = t('name', { language: localizedName });
    inputs.descriptionLabel.textContent = t('description', { language: localizedName });
  }
  updateTelemetry();
  if (!$('editor').hidden) {
    $('detail-title').textContent = t(editing.before ? 'editTitle' : 'add');
    $('detail-title').lang = locale.locale;
    updatePermissions();
    updateTokenCheck();
  } else if (!$('review').hidden) renderReview();
  else showRecord(current, { focus: false });
  displayList();
}

async function start() {
  translatePage();
  const embedded = $('dictionary-data');
  if (embedded) catalog = JSON.parse(embedded.textContent);
  else {
    const init = typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
      ? { signal: AbortSignal.timeout(10000) }
      : undefined;
    const response = await fetch(assetBase + 'catalog.json', init);
    if (!response.ok) throw new InvalidProposal('loadFailure');
    catalog = await response.json();
  }
  if (catalog?.version !== 1 || !catalog.locales || !Array.isArray(catalog.entries) || !Array.isArray(catalog.sources) || !catalog.floors || typeof catalog.floors !== 'object') {
    throw new InvalidProposal('versionFailure');
  }
  official = new Map(catalog.entries.map(row => [row.id, row]));
  rows = [
    ...catalog.entries.map(row => ({ ...row, sourceOnly: false })),
    ...catalog.sources.map(row => ({ ...row, sourceOnly: true })),
  ];
  buildScopeCounts();

  for (const [code, label] of Object.entries(catalog.locales)) {
    if (![...$('display-language').querySelectorAll('[data-locale]')].some(link => link.dataset.locale === code)) {
      const link = element('a', label);
      link.href = '?lang=' + encodeURIComponent(code);
      link.lang = code;
      link.dataset.locale = code;
      $('display-language').append(link);
    }
    if (code !== 'zh-Hant') $('state').add(new Option('', 'missing-' + code));
    registerFields(code, label);
  }
  for (const scope of ['common', 'canon', ...Object.keys(catalog.floors)]) {
    for (const id of ['scope', 'edit-scope']) $(id).add(new Option('', scope));
  }
  for (const value of kinds) {
    $('kind').add(new Option('', value));
    if (value !== 'floor') $('edit-kind').add(new Option('', value));
  }
  for (const id of ['add', 'import']) $(id).disabled = false;

  const params = new URLSearchParams(location.search);
  if ([...$('scope').options].some(option => option.value === params.get('scope'))) $('scope').value = params.get('scope');
  if ([...$('kind').options].some(option => option.value === params.get('kind'))) $('kind').value = params.get('kind');
  if (params.get('q')) $('search').value = params.get('q');

  translatePage();
  announce('counts', { entries: catalog.entries.length, sources: catalog.sources.length });

  const entryParam = params.get('entry');
  if (entryParam) {
    const target = rows.find(r => r.id === entryParam);
    if (target) selectEntry(target, { focus: false, updateUrl: false });
  }

  try {
    const saved = localStorage.getItem(draftKey);
    if (saved) preview(JSON.parse(saved), { save: false });
  } catch (error) {
    announce('draftLoad', { error: error instanceof InvalidProposal ? error.message : t('invalidFile') });
  }
  requestAnimationFrame(positionLangThumb);
}

/* ——— Event Wiring ——— */
window.addEventListener('resize', positionLangThumb);
$('display-language').addEventListener('click', event => {
  const link = event.target.closest('[data-locale]');
  if (!link || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  switchLocale(link.dataset.locale);
});

for (const id of ['search', 'scope', 'kind', 'state']) $(id).addEventListener('input', () => {
  if (!catalog) return;
  shown = limit;
  displayList();
});
$('search-clear').addEventListener('click', () => {
  $('search').value = '';
  shown = limit;
  displayList();
  $('search').focus();
});
$('quick-pills').addEventListener('click', event => {
  const btn = event.target.closest('[data-quick]');
  if (!btn || !catalog) return;
  $('state').value = btn.dataset.quick;
  shown = limit;
  displayList();
});
$('reset-filters').addEventListener('click', () => {
  $('search').value = '';
  applyQuickFilter('', '', '');
});
for (const card of document.querySelectorAll('[data-quick-state]')) {
  card.addEventListener('click', () => {
    if (!catalog) return;
    $('state').value = card.dataset.quickState;
    shown = limit;
    displayList();
    const scrollBehavior = matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
    $('workspace').scrollIntoView({ behavior: scrollBehavior, block: 'start' });
  });
}
$('kpi-floors-btn').addEventListener('click', () => openScopePicker('scope'));
$('scope-trigger').addEventListener('click', () => openScopePicker('scope'));
$('edit-scope-trigger').addEventListener('click', () => openScopePicker('edit-scope'));
$('mobile-back').addEventListener('click', () => $('workspace').classList.remove('show-detail'));

$('strata-tabs').addEventListener('click', event => {
  const tab = event.target.closest('[data-range]');
  if (!tab) return;
  pickerRange = tab.dataset.range;
  pickerActiveIdx = 0;
  for (const el of $('strata-tabs').querySelectorAll('[role="tab"]')) {
    el.setAttribute('aria-selected', String(el === tab));
  }
  renderScopePicker();
});
$('scope-search').addEventListener('input', () => { pickerActiveIdx = 0; renderScopePicker(); });
$('scope-search').addEventListener('keydown', event => {
  if (event.isComposing || event.keyCode === 229 || !pickerItems.length) return;
  if (event.key === 'ArrowDown') {
    event.preventDefault();
    pickerActiveIdx = (pickerActiveIdx + 1) % pickerItems.length;
    renderScopePicker();
    $('scope-list').children[pickerActiveIdx]?.scrollIntoView({ block: 'nearest' });
  } else if (event.key === 'ArrowUp') {
    event.preventDefault();
    pickerActiveIdx = (pickerActiveIdx - 1 + pickerItems.length) % pickerItems.length;
    renderScopePicker();
    $('scope-list').children[pickerActiveIdx]?.scrollIntoView({ block: 'nearest' });
  } else if (event.key === 'Enter') {
    event.preventDefault();
    commitScopeSelection(pickerItems[pickerActiveIdx].value);
  }
});

$('cmd-open').addEventListener('click', openCommandPalette);
$('cmd-input').addEventListener('input', () => { cmdActiveIdx = 0; renderCommandPalette(); });
$('cmd-input').addEventListener('keydown', event => {
  if (event.isComposing || event.keyCode === 229 || !cmdItems.length) return;
  if (event.key === 'ArrowDown') {
    event.preventDefault();
    cmdActiveIdx = (cmdActiveIdx + 1) % cmdItems.length;
    renderCommandPalette();
    $('cmd-list').children[cmdActiveIdx]?.scrollIntoView({ block: 'nearest' });
  } else if (event.key === 'ArrowUp') {
    event.preventDefault();
    cmdActiveIdx = (cmdActiveIdx - 1 + cmdItems.length) % cmdItems.length;
    renderCommandPalette();
    $('cmd-list').children[cmdActiveIdx]?.scrollIntoView({ block: 'nearest' });
  } else if (event.key === 'Enter') {
    event.preventDefault();
    const chosen = cmdItems[cmdActiveIdx];
    $('cmd-palette').close();
    chosen.run();
  }
});

for (const dialog of document.querySelectorAll('dialog.optical-dialog')) {
  dialog.addEventListener('click', event => {
    if (event.target === dialog || event.target.closest('[data-dialog-close]')) dialog.close();
  });
}

// Global keyboard power shortcuts
document.addEventListener('keydown', event => {
  if (event.isComposing || event.keyCode === 229) return;
  const activeEl = document.activeElement;
  const tag = activeEl?.tagName;
  const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || Boolean(activeEl?.isContentEditable);
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault();
    if ($('cmd-palette').open) $('cmd-palette').close();
    else openCommandPalette();
    return;
  }
  if (typing || event.ctrlKey || event.metaKey || event.altKey || $('scope-picker').open || $('cmd-palette').open) return;
  if (event.key === '/') {
    event.preventDefault();
    $('search').focus();
  } else if (event.key.toLowerCase() === 'j' && filteredMatches.length) {
    const idx = current ? filteredMatches.indexOf(current) : -1;
    const next = filteredMatches[Math.min(filteredMatches.length - 1, idx + 1)];
    if (next && canLeaveEditor()) selectEntry(next, { focus: false });
  } else if (event.key.toLowerCase() === 'k' && filteredMatches.length) {
    const idx = current ? filteredMatches.indexOf(current) : 1;
    const prev = filteredMatches[Math.max(0, idx - 1)];
    if (prev && canLeaveEditor()) selectEntry(prev, { focus: false });
  } else if (event.key.toLowerCase() === 'e' && current && $('editor').hidden && $('review').hidden) {
    event.preventDefault();
    showEditor(current.scope, current.sourceOnly ? null : raw(current), current.sourceOnly ? current : null);
  } else if (event.key.toLowerCase() === 'c' && current) {
    copyText(current.id);
  } else if (event.key === 'Escape' && $('workspace').classList.contains('show-detail')) {
    $('workspace').classList.remove('show-detail');
  }
});

$('more').addEventListener('click', () => { shown += limit; displayList(); });
$('edit-scope').addEventListener('change', () => {
  const currentKey = $('key').value.trim();
  const key = currentKey ? currentKey.split('.') : [];
  $('key').value = key.length > 1 ? [$('edit-scope').value, ...key.slice(1)].join('.') : `${$('edit-scope').value}.`;
  if (editing) editing.dirty = true;
  syncPickerTrigger('edit-scope', 'edit-scope-code', 'edit-scope-text');
  updatePermissions();
});
$('add').addEventListener('click', () => {
  if (canLeaveEditor()) showEditor($('scope').value || 'common', null);
});
$('import').addEventListener('click', () => {
  if (canLeaveEditor()) $('file').click();
});
$('file').addEventListener('change', async event => {
  const [file] = event.target.files;
  if (!file) return;
  try {
    if (file.size > 32768) throw new InvalidProposal('tooLarge');
    preview(JSON.parse(await file.text()));
  } catch (error) { announce(error.key || 'invalidJson', error.variables); }
  event.target.value = '';
});
$('editor').addEventListener('submit', event => { event.preventDefault(); submit(readEntry()); });
$('editor').addEventListener('input', () => {
  editing.dirty = true;
  updateCharCounters();
  updateTokenCheck();
});
$('remove').addEventListener('click', () => { if ($('reason').reportValidity()) submit(null); });
$('cancel').addEventListener('click', () => {
  if (canLeaveEditor()) {
    if (draft) preview(draft, { save: false });
    else showRecord(current);
  }
});
$('view-draft').addEventListener('click', () => {
  if (canLeaveEditor()) preview(draft, { save: false });
});
$('edit-draft').addEventListener('click', () => {
  const { scope, change } = draft;
  showEditor(scope, change.before, null, change.after ?? change.before, change.reason);
});
$('discard').addEventListener('click', () => {
  if (!confirm(t('draftDiscard'))) return;
  draft = null;
  $('view-draft').hidden = true;
  try { localStorage.removeItem(draftKey); } catch { /* storage unavailable */ }
  showRecord(current);
  announce('draftDiscarded');
});
$('export').addEventListener('click', () => {
  const payload = new Blob([JSON.stringify(draft, null, 2) + '\n'], { type: 'application/json' });
  const url = URL.createObjectURL(payload);
  const link = document.createElement('a');
  link.href = url;
  link.download = draftId(draft) + '.proposal.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
$('copy-apply').addEventListener('click', () => copyText($('apply-command').textContent));
$('copy-markdown')?.addEventListener('click', () => {
  if (!draft) return;
  copyText(buildProposalMarkdown(draft));
});
$('github-issue')?.addEventListener('click', async () => {
  if (!draft) return;
  const title = `[詞典提案] ${draftId(draft)} (${draft.scope})`;
  const body = buildProposalMarkdown(draft);
  const fullUrl = `${repo}/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}`;
  if (fullUrl.length <= 7000) {
    window.open(fullUrl, '_blank', 'noopener');
    return;
  }
  const copied = await copyText(body, { toast: t('githubBodyCopied') });
  if (!copied) showToast(t('githubBodyCopyFailed'));
  window.open(`${repo}/issues/new?title=${encodeURIComponent(title)}`, '_blank', 'noopener');
});

start().catch(error => announce(error.key || 'loadFailure', error.variables));
