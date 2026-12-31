import { createI18n } from '../shared/i18n/i18n.mjs';
import { DICTIONARY_UI } from './dictionary-ui.mjs';

const $ = id => document.getElementById(id);
const repo = 'https://github.com/waterdolphinkiller/sao-100-floors';
const draftKey = 'aincrad.dictionary.draft.v1';
const limit = 45;
const kinds = ['ui', 'term', 'floor', 'place', 'item', 'npc', 'boss', 'quest', 'skill', 'guild'];
const locale = createI18n({ bundles: DICTIONARY_UI, preference: document.documentElement.dataset.previewLanguage });
const { t } = locale;
const scopeName = scope => scope.startsWith('floor') ? t('scope.floor', { number: Number(scope.slice(5)) }) : t('scope.' + scope);
const languageFields = new Map();
let catalog, official;
let rows = [];
let current = null;
let editing = null;
let draft = null;
let shown = limit;
let notice = ['loading'];

function element(tag, text, className) {
  const el = document.createElement(tag);
  el.textContent = text;
  if (className) el.className = className;
  return el;
}

function dictionaryPath(scope) {
  return scope.startsWith('floor') ? 'floors/floor-' + scope.slice(5) + '/dictionary.json' : 'systems/dictionary/' + scope + '.json';
}

function repoLink(path, { history = false, title = path } = {}) {
  const [file, line] = path.split('#');
  const link = element('a', title);
  link.href = repo + '/' + (history ? 'commits' : 'blob') + '/main/' + file.split('/').map(encodeURIComponent).join('/') + (line && !history ? '#' + encodeURIComponent(line) : '');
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

function canLeaveEditor() { return $('editor').hidden || !editing.dirty || confirm(t('editDiscard')); }

function displayList() {
  const query = $('search').value.trim().toLowerCase();
  const status = $('state').value;
  const missing = status.startsWith('missing-') ? status.slice(8) : null;
  const matches = rows.filter(row =>
    (!$('scope').value || row.scope === $('scope').value)
    && (!$('kind').value || row.kind === $('kind').value)
    && (!status || (
      missing ? !row.text[missing] || (row.description?.['zh-Hant'] && !row.description[missing])
        : (status === 'source') === row.sourceOnly
    ))
    && (!query || [row.id, row.source, ...Object.values(row.text), ...Object.values(row.description ?? {})]
      .some(value => value?.toLowerCase().includes(query))));
  const fragment = document.createDocumentFragment();
  for (const row of matches.slice(0, shown)) {
    const name = displayName(row);
    const nameNode = element('span', name.text);
    if (name.language) nameNode.lang = name.language;
    const button = element('button', '');
    button.append(nameNode);
    button.type = 'button';
    if (row === current) button.setAttribute('aria-current', 'true');
    const state = row.sourceOnly ? t('sourceOnly') : t('status.' + row.status);
    const captions = [scopeName(row.scope), t('kind.' + row.kind), state];
    if (name.language && name.language !== locale.locale) captions.push(t('fallback', { language: catalog.locales[name.language] }));
    button.append(element('span', captions.join(' · '), 'meta'));
    button.addEventListener('click', () => {
      if (!canLeaveEditor()) return;
      showRecord(row);
      for (const active of $('results').querySelectorAll('[aria-current]')) active.removeAttribute('aria-current');
      button.setAttribute('aria-current', 'true');
    });
    const item = document.createElement('li');
    item.append(button);
    fragment.append(item);
  }
  $('results').replaceChildren(fragment);
  $('count').textContent = matches.length ? Math.min(shown, matches.length) + ' / ' + matches.length : t('noResults');
  $('more').hidden = shown >= matches.length;
}

function permissions(scope) {
  if (scope === 'canon') return t('protected');
  if (scope === 'common') return t('sharedReview');
  const floor = catalog.floors[scope];
  const keeper = floor.keeper && floor.keeper !== '—' ? floor.keeper : t('noKeeper');
  return t('floorReview', { keeper });
}

function field(list, name, value, language) {
  if (!value) return;
  const data = element('dd', typeof value === 'string' ? value : '');
  if (language) data.lang = language;
  if (typeof value !== 'string') data.append(value);
  list.append(element('dt', name), data);
}

function showRecord(row, { focus = true } = {}) {
  current = row;
  $('editor').hidden = true;
  $('review').hidden = true;
  $('record').hidden = false;
  $('record').replaceChildren();
  const name = row ? displayName(row) : { text: t('detail'), language: null };
  $('detail-title').textContent = name.text;
  $('detail-title').lang = name.language || locale.locale;
  if (!row) {
    $('record').append(element('p', t('firstRecord')));
    return;
  }
  const dl = document.createElement('dl');
  field(dl, t('inputId'), row.id);
  field(dl, t('permissions'), permissions(row.scope));
  for (const [language, label] of Object.entries(catalog.locales)) {
    field(dl, label, row.text[language] || t('untranslated'), row.text[language] ? language : null);
    field(dl, t('description', { language: label }), row.description?.[language], language);
  }
  field(dl, t('note'), row.note);
  if (row.anchor) field(dl, t('anchor'), t('anchorInfo'));
  if (row.source) field(dl, t('source'), repoLink(row.source));
  if (!row.sourceOnly) field(dl, t('history'), repoLink(dictionaryPath(row.scope), { history: true, title: t('viewHistory') }));
  if (row.references?.length) {
    const links = document.createElement('ul');
    for (const path of row.references) {
      const item = document.createElement('li');
      item.append(repoLink(path));
      links.append(item);
    }
    field(dl, t('references'), links);
  }
  $('record').append(dl);
  const edit = element('button', t(row.sourceOnly ? 'fromSource' : 'edit'));
  edit.type = 'button';
  edit.addEventListener('click', () => showEditor(row.scope, row.sourceOnly ? null : raw(row), row.sourceOnly ? row : null));
  $('record').append(edit);
  if (focus) $('detail-title').focus();
}

function raw(row) {
  const { scope, references, sourceOnly, ...data } = row;
  return data;
}

function showEditor(scope, before, source, previous = before, reason = '') {
  editing = { before, dirty: false };
  $('record').hidden = true;
  $('review').hidden = true;
  $('editor').hidden = false;
  $('detail-title').textContent = t(before ? 'editTitle' : 'add');
  $('detail-title').lang = locale.locale;
  $('edit-scope').value = scope;
  $('edit-scope').disabled = !!before;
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
  $('detail-title').focus();
}

function updatePermissions() {
  const scope = $('edit-scope').value;
  $('permissions').textContent = permissions(scope);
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
  if (typeof reason !== 'string' || !reason.trim() || reason.length > 500 || (!before && !after)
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
  for (const [values, max] of [[after.text, 240], [after.description ?? {}, 800]]) {
    if (typeof values !== 'object' || Array.isArray(values)) throw new InvalidProposal('invalidText');
    for (const [language, value] of Object.entries(values)) {
      if (!languageFields.has(language) || typeof value !== 'string' || !value.trim() || [...value].length > max) {
        throw new InvalidProposal('invalidText');
      }
    }
    const variables = text => [...(text ?? '').matchAll(/\{\w+\}/g)].map(match => match[0]).sort().join(',');
    if (Object.values(values).some(value => variables(value) !== variables(values['zh-Hant']))) {
      throw new InvalidProposal('invalidTokens');
    }
  }
  if (after.note !== undefined && (typeof after.note !== 'string' || after.note.length > 500)) throw new InvalidProposal('invalidNote');
  if ((scope === 'canon' || after.source !== undefined)
      && (typeof after.source !== 'string' || !/^[a-zA-Z0-9_. /-]+(?:#L[1-9]\d*)?$/.test(after.source)
        || after.source.startsWith('/') || after.source.split('/').includes('..') || after.source.length > 240)) {
    throw new InvalidProposal('invalidSource');
  }
}

function normalize(value) {
  if (value === null || typeof value !== 'object') return value;
  return Object.fromEntries(Object.keys(value).sort().map(key => [key, normalize(value[key])]));
}

const draftId = proposal => (proposal.change.after ?? proposal.change.before).id;

function renderReview() {
  $('record').hidden = true;
  $('editor').hidden = true;
  $('review').hidden = false;
  $('detail-title').textContent = t('draft');
  $('detail-title').lang = locale.locale;
  const { scope, change: { before, after, reason } } = draft;
  $('review-message').textContent = permissions(scope) + ' ' + t('reviewReason', { reason });
  $('before').textContent = before ? JSON.stringify(before, null, 2) : t('created');
  $('after').textContent = after ? JSON.stringify(after, null, 2) : t('deleted');
  $('review-path').textContent = dictionaryPath(scope);
  $('apply-command').textContent = 'python scripts/dictionary.py --apply ' + draftId(draft) + '.proposal.json';
}

function preview(proposal, { save = true } = {}) {
  inspectProposal(proposal);
  if (save && draft && draftId(draft) !== draftId(proposal) && !confirm(t('draftReplace'))) return;
  draft = proposal;
  let stored = !save;
  if (save) {
    try { localStorage.setItem(draftKey, JSON.stringify(proposal)); stored = true; } catch { /* 可下載備份 */ }
  }
  $('view-draft').hidden = false;
  renderReview();
  $('review-title').focus();
  announce(stored ? 'draftReady' : 'draftStorage');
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
  fieldset.append(element('legend', language));
  const inputs = {};
  for (const [key, tag, max, message] of [['text', 'input', 240, 'name'], ['description', 'textarea', 800, 'description']]) {
    const label = document.createElement('label');
    const caption = element('span', t(message, { language }));
    const input = document.createElement(tag);
    input.id = (key === 'text' ? 'term-' : 'description-') + code;
    input.lang = code;
    input.maxLength = max;
    input.required = key === 'text' && code === 'zh-Hant';
    label.append(caption, input);
    fieldset.append(label);
    inputs[key] = input;
    inputs[key + 'Label'] = caption;
  }
  languageFields.set(code, inputs);
  $('translation-fields').append(fieldset);
}

function translatePage() {
  locale.apply();
  for (const link of $('display-language').querySelectorAll('[data-locale]')) {
    if (link.dataset.locale === locale.locale) link.setAttribute('aria-current', 'true');
    else link.removeAttribute('aria-current');
  }
  document.title = t('title');
  const home = $('home');
  const base = home.dataset.base || (home.dataset.base = home.getAttribute('href'));
  home.href = base + (locale.locale === 'zh-Hant' ? '' : locale.locale + '/');
  $('notice').textContent = t(...notice);
  if (!catalog) {
    $('detail-title').textContent = t('detail');
    $('record').replaceChildren(element('p', t('firstRecord')));
    return;
  }
  for (const select of [$('scope'), $('edit-scope')]) {
    for (const option of select.options) if (option.value) {
      const floor = catalog.floors[option.value];
      option.textContent = scopeName(option.value) + (floor ? ' · ' + floor.name : '');
    }
  }
  for (const select of [$('kind'), $('edit-kind')]) {
    for (const option of select.options) if (option.value) option.textContent = t('kind.' + option.value);
  }
  for (const [code, inputs] of languageFields) {
    if (code !== 'zh-Hant') $('state').querySelector('[value="missing-' + code + '"]').textContent = t('missingFilter', { language: catalog.locales[code] });
    inputs.textLabel.textContent = t('name', { language: catalog.locales[code] });
    inputs.descriptionLabel.textContent = t('description', { language: catalog.locales[code] });
  }
  if (!$('editor').hidden) {
    $('detail-title').textContent = t(editing.before ? 'editTitle' : 'add');
    $('detail-title').lang = locale.locale;
    updatePermissions();
  } else if (!$('review').hidden) renderReview();
  else showRecord(current, { focus: false });
  displayList();
}

async function start() {
  translatePage();
  const embedded = $('dictionary-data');
  if (embedded) catalog = JSON.parse(embedded.textContent);
  else {
    const response = await fetch('./catalog.json');
    if (!response.ok) throw new InvalidProposal('loadFailure');
    catalog = await response.json();
  }
  if (catalog.version !== 1 || !catalog.locales) throw new InvalidProposal('versionFailure');
  official = new Map(catalog.entries.map(row => [row.id, row]));
  rows = [
    ...catalog.entries.map(row => ({ ...row, sourceOnly: false })),
    ...catalog.sources.map(row => ({ ...row, sourceOnly: true })),
  ];
  for (const [code, label] of Object.entries(catalog.locales)) {
    if (![...$('display-language').children].some(link => link.dataset.locale === code)) {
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
  translatePage();
  $('preview-index')?.remove();
  announce('counts', { entries: catalog.entries.length, sources: catalog.sources.length });
  try {
    const saved = localStorage.getItem(draftKey);
    if (saved) preview(JSON.parse(saved), { save: false });
  } catch (error) {
    announce('draftLoad', { error: error instanceof InvalidProposal ? error.message : t('invalidFile') });
  }
}

$('display-language').addEventListener('click', event => {
  const link = event.target.closest('[data-locale]');
  if (!link || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  locale.setLocale(link.dataset.locale);
  const url = new URL(location.href);
  url.searchParams.set('lang', locale.locale);
  history.replaceState(null, '', url);
  translatePage();
});
for (const id of ['search', 'scope', 'kind', 'state']) $(id).addEventListener('input', () => {
  if (!catalog) return;
  shown = limit;
  displayList();
});
$('more').addEventListener('click', () => { shown += limit; displayList(); });
$('edit-scope').addEventListener('change', () => {
  const key = $('key').value.split('.');
  $('key').value = [$('edit-scope').value, ...key.slice(1)].join('.');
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
$('editor').addEventListener('input', () => { editing.dirty = true; });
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
  try { localStorage.removeItem(draftKey); } catch { /* 沒有可用的本機儲存 */ }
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
start().catch(error => announce(error.key || 'loadFailure', error.variables));
