// Ek Baar Bolo — UI + voice loop. Speech: browser Web Speech API (hi-IN). Storage: localStorage. No keys.
'use strict';

const KEY = 'ebb-v1';
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const today = () => new Date().toISOString().slice(0, 10);

// ---------- seed: 3 months of history; Ravi's weight is already falling ----------
const v = (date, o) => ({ date, ...o });
const SEED = [
  { id: 1, name: 'Sunita Devi', hi: 'सुनीता देवी', category: 'pregnant', history: [v('2026-09-28', { month: 5, weight: 49, bpSys: 118, bpDia: 76, tablets: 30, tabletType: 'Iron (IFA)' }), v('2026-10-28', { month: 6, weight: 50.5, bpSys: 120, bpDia: 78 })] },
  { id: 2, name: 'Priya Kumari', hi: 'प्रिया कुमारी', category: 'pregnant', history: [v('2026-09-27', { month: 6, weight: 56, bpSys: 132, bpDia: 86 }), v('2026-10-27', { month: 7, weight: 57, bpSys: 136, bpDia: 88 })] },
  { id: 3, name: 'Pooja Devi', hi: 'पूजा देवी', category: 'pregnant', extra: ['puja devi', 'puja'], history: [v('2026-10-25', { month: 4, weight: 48, bpSys: 110, bpDia: 72 })] },
  { id: 4, name: 'Rekha Yadav', hi: 'रेखा यादव', category: 'lactating', history: [v('2026-10-20', { weight: 51, tablets: 30, tabletType: 'Calcium' })] },
  { id: 5, name: 'Ravi Kumar', hi: 'रवि कुमार', category: 'child', ageYears: 2, history: [v('2026-08-29', { weight: 10.1, height: 80 }), v('2026-09-28', { weight: 9.8, height: 80.5 }), v('2026-10-28', { weight: 9.5, height: 81 })] },
  { id: 6, name: 'Pooja Kumari', hi: 'पूजा कुमारी', category: 'child', ageYears: 3, extra: ['puja kumari', 'puja'], history: [v('2026-09-28', { weight: 11.6, height: 88 }), v('2026-10-28', { weight: 11.9, height: 89 })] },
  { id: 7, name: 'Aarav Singh', hi: 'आरव सिंह', category: 'child', ageYears: 1, history: [v('2026-09-28', { weight: 8.4, height: 72 }), v('2026-10-28', { weight: 8.8, height: 73.5 })] },
  { id: 8, name: 'Meera Yadav', hi: 'मीरा यादव', category: 'child', ageYears: 4, history: [v('2026-10-28', { weight: 14.2, height: 99 })] },
];
const withAliases = (p) => {
  const n = p.name.toLowerCase();
  p.aliases = [...new Set([n, n.split(' ')[0], p.hi, p.hi.split(' ')[0], ...(p.extra || [])])];
  p.history.forEach((h, i) => { h.id ??= `${p.id}-${i}`; });
  return p;
};
const CAT = { pregnant: ['गर्भवती', 'Pregnant'], lactating: ['धात्री माँ', 'Lactating'], child: ['बच्चा', 'Child'] };

function load() {
  try { const s = JSON.parse(localStorage.getItem(KEY)); if (Array.isArray(s)) return s.map(withAliases); } catch {}
  return structuredClone(SEED).map(withAliases);
}
function persist() { try { localStorage.setItem(KEY, JSON.stringify(patients)); } catch {} }

let patients = load();
const idle = () => ({ mode: 'idle', patient: null, draft: null, awaiting: null, accepted: new Set(), choices: null, pending: null });
let state = idle();
let lastSaved = null;
let lastFilled = [];
let tab = 'visits';
let handsFree = false; // re-open mic after a spoken question only if the user is speaking, not typing

// ---------- speech out ----------
function speak(hi, en = '', listenAfter = false) {
  $('bot').innerHTML = `<small>🔊 एक बार बोलो</small>${esc(hi)}${en ? `<span class="en">${esc(en)}</span>` : ''}`;
  const again = () => { if (listenAfter && handsFree) listen(); };
  if (!('speechSynthesis' in window)) return again();
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(hi);
  u.lang = 'hi-IN';
  const voice = speechSynthesis.getVoices().find((x) => /hi[-_]IN/i.test(x.lang));
  if (voice) u.voice = voice;
  u.onend = again;
  speechSynthesis.speak(u);
}

// ---------- speech in ----------
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec = null;
const ERR = {
  'no-speech': ['कुछ सुनाई नहीं दिया। दोबारा बोलिए।', 'Heard nothing — try again.'],
  'not-allowed': ['माइक की अनुमति दें।', 'Allow microphone access.'],
  network: ['इंटरनेट नहीं है — नीचे टाइप करें।', 'Speech needs a network here — type below instead.'],
  'audio-capture': ['माइक नहीं मिला।', 'No microphone found.'],
};
function listen() {
  if (!SR) return speak('इस ब्राउज़र में माइक नहीं चलता — नीचे टाइप करें।', 'Voice input needs Chrome or Edge. Type below, or dictate with Wispr Flow.');
  if (rec) { rec.stop(); return; }
  window.speechSynthesis?.cancel();
  rec = new SR();
  rec.lang = 'hi-IN';
  rec.interimResults = true;
  rec.onstart = () => { $('mic').classList.add('on'); $('micLabel').textContent = 'सुन रही हूँ…'; };
  rec.onend = () => { $('mic').classList.remove('on'); $('micLabel').textContent = 'बोलो'; rec = null; };
  rec.onerror = (e) => { const [hi, en] = ERR[e.error] || ['फिर से कोशिश करें।', e.error]; speak(hi, en); };
  rec.onresult = (e) => {
    const r = e.results[e.results.length - 1];
    showHeard(r[0].transcript);
    if (r.isFinal) handle(r[0].transcript, r[0].confidence, true);
  };
  rec.start();
}

const showHeard = (t) => { $('heard').innerHTML = `<small>आपने कहा</small>${esc(t)}`; };

// ---------- conversation ----------
function handle(text, confidence = 1, byVoice = false) {
  handsFree = byVoice;
  if (!byVoice) showHeard(text);
  // Chrome reports 0 when it doesn't know; only distrust real low scores (noise, mumbling).
  if (byVoice && confidence > 0 && confidence < 0.45) {
    return speak('ठीक से सुनाई नहीं दिया। फ़ोन मुँह के पास रखकर दोबारा बोलिए।', 'Too noisy / unclear — hold the phone closer and repeat.', true);
  }
  const { t, f } = EBB.extract(text);
  if (EBB.RX.cancel.test(t)) { state = idle(); render(); return speak('रद्द किया।', 'Cancelled.'); }
  if (state.mode === 'choose') return choose(t);
  if (state.mode === 'confirm') return confirmTurn(t, f);
  if (EBB.RX.risk.test(t)) return answerRisk();

  const hits = EBB.matchPatient(t, patients);
  if (!hits.length) return speak('नाम नहीं मिला। नाम के साथ दोबारा बोलिए।', 'Name not found in your list — say it again with the name.', true);
  if (hits.length > 1) {
    state = { ...idle(), mode: 'choose', choices: hits.slice(0, 2), pending: f };
    render();
    return speak(`दो नाम मिले — पहला ${hits[0].hi}, दूसरा ${hits[1].hi}। कौन सा?`, `Two matches: 1) ${hits[0].name}  2) ${hits[1].name}. Say “pehla” or “doosra”.`, true);
  }
  startDraft(hits[0], f);
}

function choose(t) {
  const [a, b] = state.choices;
  const p = EBB.RX.first.test(t) ? a : EBB.RX.second.test(t) ? b : EBB.matchPatient(t, state.choices)[0];
  if (!p) return speak('पहला या दूसरा बोलिए।', 'Say “pehla” (first) or “doosra” (second).', true);
  startDraft(p, state.pending);
}

function startDraft(p, f) {
  state = { ...idle(), mode: 'confirm', patient: p, draft: EBB.merge({}, f) };
  ask();
}

// Ask for whatever is missing or doubtful; otherwise read the whole entry back.
function ask() {
  const { patient: p, draft: d, accepted } = state;
  const { missing, doubts } = EBB.check(d, p);
  const open = doubts.filter((x) => !accepted.has(x));
  render(missing, open);
  if (missing.length) { state.awaiting = 'missing-weight'; return speak(`${p.hi} — वजन नहीं सुना, कितना था?`, 'Weight not heard — how much?', true); }
  if (open.includes('weight')) { state.awaiting = 'weight'; return speak(`वजन ${d.weight} किलो सुना — क्या यह सही है? हाँ बोलें, या सही वजन बोलें।`, `Heard ${d.weight} kg — unusual. Confirm or say the right weight.`, true); }
  if (open.includes('bp')) { state.awaiting = 'bp'; return speak(`बीपी ${d.bpSys} बाय ${d.bpDia} सुना — क्या यह सही है?`, `Heard BP ${d.bpSys}/${d.bpDia} — unusual. Confirm or repeat.`, true); }
  state.awaiting = null;
  speak(EBB.readBack(p, d), 'Say “haan” to save, or correct one thing, e.g. “nahi, wazan 54”.', true);
}

function confirmTurn(t, f) {
  const changed = Object.keys(f).filter((k) => f[k] != null);
  const bare = t.match(/^\D*(\d+(?:\.\d+)?)\D*$/); // "54" / "54 hai" as the answer to "kitna tha?"
  if (!changed.length && bare && /weight/.test(state.awaiting || '')) { f.weight = parseFloat(bare[1]); changed.push('weight'); }
  if (changed.length) {
    EBB.merge(state.draft, f);
    if (changed.includes('weight')) state.accepted.delete('weight');
    if (changed.includes('bpSys')) state.accepted.delete('bp');
    return ask();
  }
  const yes = EBB.RX.yes.test(t) && !EBB.RX.no.test(t);
  if (yes && (state.awaiting === 'weight' || state.awaiting === 'bp')) { state.accepted.add(state.awaiting); return ask(); }
  if (yes && !state.awaiting) return save();
  if (EBB.RX.no.test(t)) return speak('क्या बदलना है? जैसे — वजन 54 किलो।', 'What should change? e.g. “wazan 54 kilo”.', true);
  ask();
}

function save() {
  const p = state.patient;
  const visit = { id: `${p.id}-${Date.now()}`, date: today(), ...state.draft };
  const found = EBB.risks(p, visit);
  p.history.push(visit);
  persist();
  lastSaved = visit.id;
  lastFilled = registersFor(p, visit);
  tab = lastFilled[1] || lastFilled[0];
  state = idle();
  render();
  const n = lastFilled.length;
  speak(
    `सेव हो गया — ${n} रजिस्टर भरे।` + found.map((r) => ` ध्यान दें: ${r.hi}`).join(''),
    `Saved — ${n} registers filled from one sentence.` + found.map((r) => ` ⚠ ${r.en}`).join(''),
  );
}

function answerRisk() {
  const list = atRisk();
  if (!list.length) return speak('अभी कोई खतरे में नहीं है।', 'Nobody is at risk right now.');
  speak(`${list.length} लोग खतरे में: ` + list.map((x) => x.r.hi).join(' '), list.map((x) => x.r.en).join(' '));
}

// ---------- registers: one visit fans out to every register it belongs to ----------
const REGISTERS = {
  visits: ['गृह भ्रमण', 'Home visits', () => true],
  mothers: ['माँ (ANC/PNC)', 'Mothers', (p) => p.category !== 'child'],
  growth: ['वृद्धि निगरानी', 'Growth monitoring', (p) => p.category === 'child'],
  supplements: ['पूरक पोषण', 'Supplements', (p, h) => h.tablets != null],
};
const registersFor = (p, h) => Object.keys(REGISTERS).filter((k) => REGISTERS[k][2](p, h));

function currentRisks(p) {
  const last = p.history[p.history.length - 1];
  return last ? EBB.risks({ ...p, history: p.history.slice(0, -1) }, last) : [];
}
const atRisk = () => patients.flatMap((p) => currentRisks(p).map((r) => ({ p, r }))).sort((a, b) => (a.r.level === 'red' ? -1 : 1));

function rows(key) {
  const out = [];
  for (const p of patients) {
    p.history.forEach((h, i) => {
      if (!REGISTERS[key][2](p, h)) return;
      const prev = p.history.slice(0, i).reverse().find((x) => x.weight != null);
      out.push({ p, h, prev });
    });
  }
  return out.sort((a, b) => (b.h.date + b.h.id).localeCompare(a.h.date + a.h.id));
}
const bp = (h) => (h.bpSys != null ? `${h.bpSys}/${h.bpDia}` : '—');
const dash = (x, unit = '') => (x != null ? `${x}${unit}` : '—');
function trend(h, prev) {
  if (h.weight == null || !prev) return '—';
  const d = Math.round((h.weight - prev.weight) * 1000);
  return d < 0 ? `<span class="down">▼ ${-d} g</span>` : `<span class="up">▲ ${d} g</span>`;
}
const COLS = {
  visits: [['तारीख', 'Date'], ['नाम', 'Name'], ['श्रेणी', 'Type'], ['वजन', 'Weight']],
  mothers: [['तारीख', 'Date'], ['नाम', 'Name'], ['माह', 'Month'], ['वजन', 'Weight'], ['बीपी', 'BP']],
  growth: [['तारीख', 'Date'], ['नाम', 'Name'], ['उम्र', 'Age'], ['वजन', 'Weight'], ['लंबाई', 'Height'], ['बदलाव', 'Change']],
  supplements: [['तारीख', 'Date'], ['नाम', 'Name'], ['गोली', 'Item'], ['संख्या', 'Qty']],
};
const CELLS = {
  visits: ({ p, h }) => [fmt(h.date), p.hi, CAT[p.category][0], dash(h.weight, ' kg')],
  mothers: ({ p, h }) => [fmt(h.date), p.hi, dash(h.month), dash(h.weight, ' kg'), bp(h)],
  growth: ({ p, h, prev }) => [fmt(h.date), p.hi, `${h.ageYears ?? p.ageYears} साल`, dash(h.weight, ' kg'), dash(h.height, ' cm'), trend(h, prev)],
  supplements: ({ p, h }) => [fmt(h.date), p.hi, h.tabletType, h.tablets],
};
const SAFE = new Set(['growth:5']); // trend cell is our own HTML

// ---------- render ----------
const fmt = (d) => new Date(d + 'T00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
const initial = (p) => [...p.hi][0];
const ICON = { month: '🤰', age: '🎂', weight: '⚖️', height: '📏', bp: '🩺', tablets: '💊' };

function render(missing = [], doubts = []) {
  // slip card: what was understood, field by field
  const d = state.draft;
  if (state.mode === 'confirm') {
    const p = state.patient;
    const cls = (k) => (missing.includes(k) ? 'missing' : doubts.includes(k) ? 'doubt' : '');
    const tile = (k, label, val) => `<div class="tile ${cls(k)}"><span>${ICON[k]} ${label}</span><b>${esc(val)}</b></div>`;
    $('draft').innerHTML = `
      <div class="person"><div class="avatar ${p.category}">${esc(initial(p))}</div>
        <div><h2>${esc(p.hi)}</h2><p>${esc(p.name)} · ${CAT[p.category][0]} <span class="en">${CAT[p.category][1]}</span></p></div></div>
      <div class="tiles">
        ${d.month != null ? tile('month', 'माह', `${d.month} महीने`) : ''}
        ${d.ageYears != null ? tile('age', 'उम्र', `${d.ageYears} साल`) : ''}
        ${tile('weight', 'वजन', d.weight != null ? `${d.weight} kg` : 'बोलिए…')}
        ${d.height != null ? tile('height', 'लंबाई', `${d.height} cm`) : ''}
        ${d.bpSys != null ? tile('bp', 'बीपी', `${d.bpSys}/${d.bpDia}`) : ''}
        ${d.tablets != null ? tile('tablets', d.tabletType === 'Calcium' ? 'कैल्शियम' : 'आयरन', `${d.tablets} गोली`) : ''}
      </div>
      <div class="actions"><button class="btn yes" id="ok">✓ सही है — सेव करें</button><button class="btn ghost" id="cancel">रद्द</button></div>`;
    $('ok').onclick = () => handle('haan');
    $('cancel').onclick = () => handle('radd');
  } else if (state.mode === 'choose') {
    $('draft').innerHTML = `<div class="label">कौन सा? <span class="en">which one?</span></div>${state.choices
      .map((p, i) => `<button class="choice" data-i="${i}"><div class="avatar ${p.category}">${i + 1}</div><div><b>${esc(p.hi)}</b><span class="en">${esc(p.name)} · ${CAT[p.category][1]}</span></div></button>`).join('')}`;
    $('draft').querySelectorAll('button').forEach((b) => (b.onclick = () => handle(b.dataset.i === '0' ? 'pehla' : 'doosra')));
  } else {
    $('draft').innerHTML = '';
  }

  // alerts
  const list = atRisk();
  $('alerts').innerHTML = list.length
    ? list.map(({ r }) => {
        const wa = `https://wa.me/?text=${encodeURIComponent(`[Ek Baar Bolo] ${r.en}`)}`;
        return `<div class="alert ${r.level}"><p>${esc(r.hi)}<span class="en">${esc(r.en)}</span></p><a href="${wa}" target="_blank" rel="noopener">💬 सुपरवाइज़र को भेजें</a></div>`;
      }).join('')
    : '<div class="calm">✓ अभी कोई खतरे में नहीं <span class="en">nobody at risk</span></div>';

  // stats
  const t = today();
  $('sVisits').textContent = patients.reduce((n, p) => n + p.history.filter((h) => h.date === t).length, 0);
  $('sRisk').textContent = new Set(list.map((x) => x.p.id)).size;
  $('sFilled').textContent = patients.reduce((n, p) => n + p.history.filter((h) => h.date === t).reduce((m, h) => m + registersFor(p, h).length, 0), 0);

  // registers
  $('filled').innerHTML = lastFilled.length ? `<span class="badge">1 बार बोला → ${lastFilled.length} जगह भरा</span>` : '';
  $('tabs').innerHTML = Object.entries(REGISTERS).map(([k, [hi]]) =>
    `<button role="tab" data-k="${k}" aria-selected="${k === tab}">${hi}${lastFilled.includes(k) ? '<span class="plus">+1</span>' : ''}</button>`).join('');
  $('tabs').querySelectorAll('button').forEach((b) => (b.onclick = () => { tab = b.dataset.k; render(missing, doubts); }));
  $('register').innerHTML = `<table><thead><tr>${COLS[tab].map(([hi]) => `<th>${hi}</th>`).join('')}</tr></thead><tbody>${rows(tab)
    .map((r) => {
      const isNew = r.h.id === lastSaved;
      const cells = CELLS[tab](r).map((c, i) => `<td>${SAFE.has(`${tab}:${i}`) ? c : esc(c)}${isNew && i === 1 ? '<span class="tag">नया</span>' : ''}</td>`);
      return `<tr class="${isNew ? 'new' : ''}">${cells.join('')}</tr>`;
    })
    .join('')}</tbody></table>`;
}

// ---------- wire up ----------
const SAMPLES = [
  ['🤰', 'सुनीता देवी सात महीने प्रेग्नेंट वजन 52 किलो बीपी 120 बाय 80 आयरन की 15 गोली दी'],
  ['👶', 'Ravi Kumar 2 saal wazan 9.1 kilo height 82 cm'],
  ['🩺', 'Priya 8 mahine wazan 58 kilo BP 145 by 95'],
  ['❓', 'Pooja wazan 12 kilo'],
  ['⚠️', 'Kaun khatre mein hai?'],
];
$('samples').innerHTML = SAMPLES.map(([ic, s], i) => `<button data-i="${i}">${ic} ${esc(s)}</button>`).join('');
$('samples').querySelectorAll('button').forEach((b) => (b.onclick = () => handle(SAMPLES[b.dataset.i][1])));
$('mic').onclick = listen;
$('typed').onsubmit = (e) => {
  e.preventDefault();
  const t = $('typedText').value.trim();
  if (t) { $('typedText').value = ''; handle(t); }
};
$('reset').onclick = () => {
  try { localStorage.removeItem(KEY); } catch {}
  patients = load(); state = idle(); lastSaved = null; lastFilled = []; tab = 'visits';
  $('bot').innerHTML = ''; $('heard').innerHTML = '';
  render();
};
window.speechSynthesis?.getVoices(); // warm up voice list (Chrome loads it async)
render();
