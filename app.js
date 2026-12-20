'use strict';

const $ = id => document.getElementById(id);
const DATA_KEY = 'fund.data', CONFIG_KEY = 'fund.config', FILE = 'data.json';
const emptyData = () => ({ settings: { members: [], monthly: 0, currency: 'د.أ', updated: 0 }, entries: [] });
const load = key => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };

let data = load(DATA_KEY) || emptyData();
let config = load(CONFIG_KEY); // {owner, repo, token} أو {local: true}
let editing = null, entryType = 'expense', monthlyFor = null;

const save = () => localStorage.setItem(DATA_KEY, JSON.stringify(data));
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// المبالغ بالقروش/الفلسات (أعداد صحيحة) حتى ما يصير خطأ تقريب
const money = fils => (fils / 1000).toLocaleString('en-US', { maximumFractionDigits: 3 }) + ' ' + data.settings.currency;
const toFils = text => {
  const raw = String(text).trim();
  // "1,000" ملتبسة (ألف ولا دينار؟) فبنرفضها بدل ما نخمّن
  if (/[,٬][0-9٠-٩]{3}/.test(raw)) return NaN;
  const t = raw
    .replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
    .replace(/[٫,]/g, '.');
  return /^\d+(\.\d{1,3})?$/.test(t) ? Math.round(Number(t) * 1000) : NaN;
};
const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
// التاريخ يوم/شهر/سنة، ودايماً من اليسار لليمين حتى وسط الكلام العربي
const dmy = iso => iso.split('-').reverse().join('/');
const dateHtml = iso => `<bdi dir="ltr">${esc(dmy(iso))}</bdi>`;
const live = () => data.entries.filter(e => !e.deleted);

// ---------- العرض ----------
function render() {
  const entries = live().sort((a, b) => b.date.localeCompare(a.date) || b.updated - a.updated);
  const sum = list => list.reduce((s, e) => s + e.amount, 0);
  const deposits = sum(entries.filter(e => e.type === 'deposit'));
  const expenses = sum(entries.filter(e => e.type === 'expense'));
  $('balance').textContent = money(deposits - expenses);
  document.querySelector('.balance').classList.toggle('negative', deposits < expenses);
  $('totalIn').textContent = money(deposits);
  $('totalOut').textContent = money(expenses);

  const month = today().slice(0, 7), { monthly, members } = data.settings;
  const paid = entries.some(e => e.type === 'deposit' && e.monthly === month);
  $('monthlyBtn').hidden = !monthly || paid;
  $('monthlyBtn').textContent = `سجّل دفعة هذا الشهر: ${money(monthly)}`;

  const year = today().slice(0, 4);
  const names = [...new Set([...members, ...entries.map(e => e.member).filter(Boolean)])];
  $('byMember').innerHTML = names.map(n =>
    `<div><span>${esc(n)}</span><b>${esc(money(sum(entries.filter(e => e.type === 'expense' && e.member === n && e.date.startsWith(year)))))}</b></div>`
  ).join('') || '<p class="empty">ضيف أفراد العائلة من تاب "أفراد العائلة"</p>';

  const chosen = $('filter').value;
  $('filter').innerHTML = '<option value="">الكل</option>' + names.map(n => `<option>${esc(n)}</option>`).join('');
  $('filter').value = names.includes(chosen) ? chosen : '';

  const shown = entries.filter(e => !$('filter').value || e.member === $('filter').value);
  $('list').innerHTML = shown.map(e => {
    const isIn = e.type === 'deposit';
    const title = isIn ? (e.monthly ? 'دفعة شهرية' : 'دفعة') + (e.member ? ' · ' + e.member : '') : `${e.category} · ${e.member}`;
    return `<li><button type="button" data-id="${esc(e.id)}"><span>${esc(title)}<small>${dateHtml(e.date)}</small>${details(e)}</span><span class="${isIn ? 'in' : 'out'}" dir="auto">${isIn ? '+' : '−'} ${esc(money(e.amount))}</span></button></li>`;
  }).join('') || '<li class="empty">ما في حركات لسا</li>';
}

let tab = 'app';
function show() {
  $('setup').hidden = !!config;
  $('tabs').hidden = $('syncBtn').hidden = !config;
  $('app').hidden = !config || tab !== 'app';
  $('family').hidden = !config || tab !== 'family';
  $('analysis').hidden = !config || tab !== 'analysis';
  for (const b of $('tabs').children) b.toggleAttribute('aria-current', b.dataset.tab === tab);
  if (config) { render(); renderMembers(); renderAnalysis(); }
}

function age(birth) {
  const now = today();
  return Number(now.slice(0, 4)) - Number(birth.slice(0, 4)) - (now.slice(5) < birth.slice(5) ? 1 : 0);
}

function renderMembers() {
  const { members, births = {} } = data.settings;
  $('members').innerHTML = members.map(n => {
    const b = births[n];
    return `<li><button type="button" data-edit="${esc(n)}"><span>${esc(n)}<small>${b ? `تاريخ الميلاد: ${dateHtml(b)} · العمر ${esc(age(b))}` : 'اكبس لتضيف تاريخ الميلاد'}</small></span></button><button type="button" class="danger" data-remove="${esc(n)}">حذف</button></li>`;
  }).join('') || '<li class="empty">ما في أفراد لسا</li>';
}

// ---------- تحليل الصرف ----------
function renderAnalysis() {
  const expenses = live().filter(e => e.type === 'expense'), now = today().slice(0, 7);
  const months = [...new Set([now, ...expenses.map(e => e.date.slice(0, 7))])].sort().reverse();
  const before = $('month').value;
  const chosen = before === 'all' || months.includes(before) ? before : now;
  $('month').innerHTML = '<option value="all">كل الأشهر</option>' + months.map(m => `<option value="${esc(m)}">${esc(dmy(m))}</option>`).join('');
  $('month').value = chosen;

  const sum = list => list.reduce((s, e) => s + e.amount, 0);
  const inPeriod = chosen === 'all' ? expenses : expenses.filter(e => e.date.startsWith(chosen));
  $('monthSummary').innerHTML = `<div><span>${chosen === 'all' ? 'من البداية' : dateHtml(chosen)}</span><b dir="auto">${esc(money(sum(inPeriod)))}</b></div>`;

  const names = [...new Set([...data.settings.members, ...inPeriod.map(e => e.member)])];
  $('monthPeople').innerHTML = names.map(n =>
    `<tr><td>${esc(n)}</td><td>${esc(money(sum(inPeriod.filter(e => e.member === n))))}</td></tr>`
  ).join('') || '<tr><td colspan="2" class="empty">ما في بيانات</td></tr>';

  $('allMonths').innerHTML = months.map(m => `<tr><td>${dateHtml(m)}</td><td>${esc(money(sum(expenses.filter(e => e.date.startsWith(m)))))}</td></tr>`).join('');
}

// ---------- المزامنة مع GitHub ----------
async function api(cfg, path, options = {}) {
  return fetch(`https://api.github.com/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}${path}`, {
    ...options, cache: 'no-store',
    headers: { Authorization: `Bearer ${cfg.token}`, Accept: 'application/vnd.github+json' }
  });
}
const encode = text => btoa(Array.from(new TextEncoder().encode(text), b => String.fromCharCode(b)).join(''));
const decode = b64 => new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\s/g, '')), c => c.charCodeAt(0)));

// كل فرد إله وقت تعديل خاص (people)، والمحذوف بضل معلّم. members و births بينحسبوا منها
function normalize(s) {
  const people = { ...s.people };
  for (const n of s.members) {
    if (!Object.hasOwn(people, n)) people[n] = { birth: s.births?.[n] || '', updated: s.updated };
  }
  const keys = Object.keys(people).sort();
  const members = [...new Set([...s.members, ...keys])].filter(n => !people[n].removed);
  return {
    members,
    births: Object.fromEntries(keys.filter(n => !people[n].removed && people[n].birth).map(n => [n, people[n].birth])),
    monthly: s.monthly, currency: s.currency, updated: s.updated, moneyUpdated: s.moneyUpdated ?? s.updated,
    people: Object.fromEntries(keys.map(n => [n, people[n]]))
  };
}

function mergeSettings(a, b) {
  const x = normalize(a), y = normalize(b);
  const [newer, older] = x.updated >= y.updated ? [x, y] : [y, x];
  const people = { ...older.people };
  for (const [n, p] of Object.entries(newer.people)) {
    if (!Object.hasOwn(people, n) || p.updated >= people[n].updated) people[n] = p;
  }
  const money = x.moneyUpdated >= y.moneyUpdated ? x : y;
  return normalize({
    members: [...new Set([...newer.members, ...older.members])], people,
    monthly: money.monthly, currency: money.currency, updated: newer.updated, moneyUpdated: money.moneyUpdated
  });
}

function setPerson(name, record) {
  const s = normalize(data.settings), now = Date.now();
  data.settings = normalize({ ...s, people: { ...s.people, [name]: { ...record, updated: now } }, updated: now });
}

// الأحدث تعديلاً هو اللي بفوز، والمحذوف بضل معلّم حتى ما يرجع من التلفون الثاني
function merge(a, b) {
  const byId = new Map();
  for (const e of [...a.entries, ...b.entries]) {
    const old = byId.get(e.id);
    if (!old || e.updated > old.updated) byId.set(e.id, e);
  }
  return {
    settings: mergeSettings(a.settings, b.settings),
    entries: [...byId.values()].sort((x, y) => x.id.localeCompare(y.id))
  };
}

async function syncOnce(cfg) {
  const res = await api(cfg, `/contents/${FILE}`);
  if (!res.ok && res.status !== 404) throw new Error(res.status);
  const file = res.ok ? await res.json() : null;
  const remote = file ? JSON.parse(decode(file.content)) : emptyData();
  if (config !== cfg) return true;
  data = merge(data, remote);
  save();
  const text = JSON.stringify(data);
  if (file && text === JSON.stringify(merge(remote, remote))) return true;
  const put = await api(cfg, `/contents/${FILE}`, {
    method: 'PUT',
    body: JSON.stringify({ message: 'update', content: encode(text), sha: file?.sha })
  });
  if (put.status === 409 || put.status === 422) return false; // التلفون الثاني حفظ بنفس اللحظة
  if (!put.ok) throw new Error(put.status);
  return true;
}

let syncing = null, again = false;
function sync() {
  if (!config || config.local) { $('syncBtn').textContent = 'بدون مزامنة'; return Promise.resolve(); }
  if (syncing) { again = true; return syncing; }
  const cfg = config;
  $('syncBtn').textContent = 'جاري المزامنة…';
  syncing = (async () => {
    try {
      let done = false;
      for (let i = 0; i < 3 && !done; i++) done = await syncOnce(cfg);
      if (!done) throw new Error('busy');
      $('syncBtn').textContent = '✓ متزامن';
    } catch (err) {
      $('syncBtn').textContent = err.message === '401' ? '⚠ المفتاح منتهي' : '⚠ مش متزامن';
    }
    syncing = null;
    show();
    if (again) { again = false; sync(); }
  })();
  return syncing;
}

function commit() { save(); show(); sync(); }

// ---------- الإدخال ----------
function openEntry(type, entry) {
  editing = entry || null;
  entryType = entry ? entry.type : type;
  const expense = entryType === 'expense';
  if (!entry && !data.settings.members.length) { tab = 'family'; show(); $('memberError').textContent = 'أول إشي ضيف أفراد العائلة'; return; }
  $('entryTitle').textContent = (entry ? 'تعديل ' : '') + (expense ? 'مصروف' : 'دفعة للصندوق');
  $('categoryLabel').hidden = !expense;
  $('memberText').textContent = expense ? 'اسم الشخص' : 'مين اللي دفع؟';
  monthlyFor = entry?.monthly || null;
  const names = [...new Set([...data.settings.members, ...(entry?.member ? [entry.member] : [])])];
  $('member').innerHTML = (expense ? '' : '<option value="">اختار الاسم</option>') + names.map(n => `<option>${esc(n)}</option>`).join('');
  $('amount').value = entry ? entry.amount / 1000 : '';
  if (entry) $('member').value = entry.member || '';
  const chosen = (entry?.category || '').split(' + ').map(k => OLD_KINDS[k] || k);
  categoryBoxes().forEach(box => { box.checked = chosen.includes(box.value); });
  for (const [, ids] of Object.values(DETAILS)) ids.forEach(id => { $(id).value = entry?.[id] || ''; });
  showDetails();
  $('date').value = entry?.date || today();
  $('note').value = entry?.note || '';
  $('entryError').textContent = '';
  $('deleteBtn').hidden = !entry;
  $('entryDialog').showModal();
}

const categoryBoxes = () => [...document.querySelectorAll('[name=category]')];
const checkedKinds = () => categoryBoxes().filter(b => b.checked).map(b => b.value);
// أسماء الأسباب اللي كانت بالنسخة القديمة
const OLD_KINDS = { 'دكتور': 'زيارة طبيب', 'صيدلية': 'أدوية من الصيدلية', 'دوا': 'أدوية من الصيدلية' };
const DETAILS = { doctorFields: ['زيارة طبيب', ['doctor', 'diagnosis']], hospitalFields: ['دخول مستشفى', ['hospital', 'from', 'to']], otherFields: ['غيره', ['other']] };
function showDetails() {
  for (const [box, [kind]] of Object.entries(DETAILS)) $(box).hidden = entryType !== 'expense' || !checkedKinds().includes(kind);
}
$('categoryLabel').addEventListener('change', showDetails);

function details(e) {
  const stay = e.from ? `من ${dateHtml(e.from)}${e.to ? ' إلى ' + dateHtml(e.to) : ''}` : '';
  const text = (label, value) => value ? esc(label + value) : '';
  return [text('الطبيب: ', e.doctor), text('التشخيص: ', e.diagnosis), text('مستشفى: ', e.hospital), stay, text('غيره: ', e.other), text('', e.note)]
    .filter(Boolean).map(t => `<small>${t}</small>`).join('');
}
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

$('entryForm').addEventListener('submit', ev => {
  ev.preventDefault();
  const amount = toFils($('amount').value);
  if (!(amount > 0)) { $('entryError').textContent = 'اكتب مبلغ صحيح بدون فاصلة آلاف، مثلاً 1000 أو 12.5'; return; }
  if (!$('member').value) { $('entryError').textContent = 'اختار مين اللي دفع'; return; }
  // رقم ثابت لكل شهر ولكل دافع: نفس الدفعة من تلفونين بتنحسب مرة، ودفعة كل شخص بتضل لحالها
  const entry = { id: editing?.id || (monthlyFor ? `m-${monthlyFor}-${$('member').value}` : newId()), type: entryType, amount, date: $('date').value, note: $('note').value.trim(), updated: Date.now() };
  entry.member = $('member').value;
  if (entryType === 'expense') {
    // حركة قديمة بسبب غير الخيارين بتحتفظ بسببها إذا ما اخترت إشي
    const kinds = checkedKinds();
    entry.category = kinds.join(' + ') || editing?.category;
    if (!entry.category) { $('entryError').textContent = 'اختار السبب'; return; }
    for (const [kind, ids] of Object.values(DETAILS)) {
      if (kinds.includes(kind)) ids.forEach(id => { const v = $(id).value.trim(); if (v) entry[id] = v; });
    }
    if (entry.from && entry.to && entry.to < entry.from) { $('entryError').textContent = 'تاريخ الخروج قبل تاريخ الدخول'; return; }
  }
  if (monthlyFor) entry.monthly = monthlyFor;
  data.entries = data.entries.filter(e => e.id !== entry.id).concat(entry);
  $('entryDialog').close();
  commit();
});

$('memberForm').addEventListener('submit', ev => {
  ev.preventDefault();
  const name = $('newMember').value.replace(/[،,]/g, ' ').trim(), birth = $('birth').value;
  if (!name || !birth) { $('memberError').textContent = 'اكتب الاسم وتاريخ الميلاد'; return; }
  if (birth > today()) { $('memberError').textContent = 'تاريخ الميلاد لازم يكون قبل اليوم'; return; }
  // نفس الاسم = تعديل تاريخ ميلاده
  setPerson(name, { birth });
  $('memberForm').reset();
  $('memberError').textContent = '';
  commit();
});

$('members').addEventListener('click', ev => {
  const button = ev.target.closest('button');
  if (!button) return;
  const { edit, remove } = button.dataset, s = data.settings;
  if (edit) {
    $('newMember').value = edit;
    $('birth').value = s.births?.[edit] || '';
    $('birth').focus();
  } else if (confirm(`حذف ${remove} من أفراد العائلة؟ مصاريفه المسجلة بتضل بالسجل.`)) {
    setPerson(remove, { removed: true });
    commit();
  }
});

$('tabs').addEventListener('click', ev => {
  const button = ev.target.closest('button');
  if (button) { tab = button.dataset.tab; show(); }
});

$('deleteBtn').addEventListener('click', () => {
  if (!confirm('متأكد بدك تحذف هاي الحركة؟')) return;
  data.entries = data.entries.map(e => e.id === editing.id ? { ...e, deleted: true, updated: Date.now() } : e);
  $('entryDialog').close();
  commit();
});

$('monthlyBtn').addEventListener('click', () => {
  openEntry('deposit');
  if (!$('entryDialog').open) return;
  monthlyFor = today().slice(0, 7);
  $('amount').value = data.settings.monthly / 1000;
});

function openSettings() {
  const s = data.settings;
  $('monthlyInput').value = s.monthly ? s.monthly / 1000 : '';
  $('currencyInput').value = s.currency;
  $('settingsError').textContent = '';
  $('settingsDialog').showModal();
}

$('settingsForm').addEventListener('submit', ev => {
  ev.preventDefault();
  const monthly = $('monthlyInput').value.trim() ? toFils($('monthlyInput').value) : 0;
  if (Number.isNaN(monthly)) { $('settingsError').textContent = 'المبلغ الشهري مش صحيح. اكتبه بدون فاصلة آلاف'; return; }
  data.settings = { ...data.settings, monthly, currency: $('currencyInput').value.trim() || 'د.أ', updated: Date.now(), moneyUpdated: Date.now() };
  $('settingsDialog').close();
  commit();
});

$('disconnectBtn').addEventListener('click', () => {
  const warning = config.local ? 'رح تنمسح كل البيانات عن هاد التلفون ومش رح ترجع. متأكد؟' : 'رح ينمسح المفتاح والنسخة المحفوظة على هاد التلفون. أكمل؟';
  if (!confirm(warning)) return;
  localStorage.removeItem(CONFIG_KEY);
  localStorage.removeItem(DATA_KEY);
  config = null; data = emptyData(); tab = 'app';
  $('settingsDialog').close();
  show();
});

// ---------- الربط ----------
$('setupForm').addEventListener('submit', async ev => {
  ev.preventDefault();
  const cfg = { owner: $('owner').value.trim(), repo: $('repo').value.trim(), token: $('token').value.trim() };
  const fail = msg => { $('setupError').textContent = msg; };
  if (!cfg.owner || !cfg.repo || !cfg.token) return fail('عبّي الخانات الثلاث');
  fail('جاري الفحص…');
  try {
    const res = await api(cfg, '');
    if (res.status === 401) return fail('المفتاح غلط أو منتهي');
    if (!res.ok) return fail('ما قدرت أوصل للمستودع. تأكد من الاسم ومن صلاحية المفتاح');
    if (!(await res.json()).private) return fail('هاد المستودع عام! لازم يكون Private عشان مصاريفكم ما تنشاف');
  } catch { return fail('ما في إنترنت'); }
  fail('');
  config = cfg;
  localStorage.setItem(CONFIG_KEY, JSON.stringify(cfg));
  $('token').value = '';
  show();
  await sync();
  if (!data.settings.members.length) { tab = 'family'; show(); }
});

$('localBtn').addEventListener('click', () => {
  config = { local: true };
  localStorage.setItem(CONFIG_KEY, JSON.stringify(config));
  tab = 'family'; show(); sync();
});

$('addExpense').addEventListener('click', () => openEntry('expense'));
$('addDeposit').addEventListener('click', () => openEntry('deposit'));
$('settingsBtn').addEventListener('click', openSettings);
$('filter').addEventListener('change', render);
$('month').addEventListener('change', renderAnalysis);
$('syncBtn').addEventListener('click', sync);
$('list').addEventListener('click', ev => {
  const button = ev.target.closest('button[data-id]');
  if (button) openEntry(null, data.entries.find(e => e.id === button.dataset.id));
});
document.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => b.closest('dialog').close()));
document.addEventListener('visibilitychange', () => { if (!document.hidden) sync(); });
window.addEventListener('online', sync);

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
data.settings = normalize(data.settings);
show();
sync();
