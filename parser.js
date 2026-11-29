// Ek Baar Bolo — pure speech-text logic. No DOM, no keys. Runs in the browser (window.EBB) and in node (tests).
(function (root) {
  'use strict';

  const DEV = '०१२३४५६७८९';
  // ponytail: number words 1–20 + tens only; Chrome hi-IN usually returns digits. Add words if a demo misses one.
  const WORDS = {
    ek: 1, 'एक': 1, do: 2, 'दो': 2, teen: 3, 'तीन': 3, char: 4, chaar: 4, 'चार': 4,
    paanch: 5, panch: 5, 'पांच': 5, 'पाँच': 5, chhe: 6, chhah: 6, 'छह': 6, 'छः': 6,
    saat: 7, 'सात': 7, aath: 8, 'आठ': 8, nau: 9, 'नौ': 9, das: 10, 'दस': 10,
    gyarah: 11, 'ग्यारह': 11, barah: 12, 'बारह': 12, terah: 13, 'तेरह': 13, chaudah: 14, 'चौदह': 14,
    pandrah: 15, 'पंद्रह': 15, solah: 16, 'सोलह': 16, satrah: 17, 'सत्रह': 17, atharah: 18, 'अठारह': 18,
    unnis: 19, 'उन्नीस': 19, bees: 20, 'बीस': 20, tees: 30, 'तीस': 30, chalis: 40, 'चालीस': 40,
    pachas: 50, 'पचास': 50, saath: 60, 'साठ': 60, sattar: 70, 'सत्तर': 70, assi: 80, 'अस्सी': 80, sau: 100, 'सौ': 100,
  };
  const NUM = '(\\d+(?:\\.\\d+)?)';

  const RX = {
    bp: /(\d{2,3})\s*(?:by|bai|bay|over|\/|बाय|बटा|पर)\s*(\d{2,3})/,
    weightUnit: new RegExp(NUM + '\\s*(?:kilo|kilogram|kgs?|किलो|किलोग्राम|केजी)'),
    weightKey: new RegExp('(?:wazan|vazan|vajan|weight|वजन|वज़न|भार)\\D{0,10}?' + NUM),
    heightUnit: new RegExp(NUM + '\\s*(?:cm|centimeters?|centimetres?|सेंटीमीटर|सेमी)'),
    heightKey: new RegExp('(?:height|lambai|lambaai|लंबाई|लम्बाई|ऊंचाई|हाइट)\\D{0,10}?' + NUM),
    month: /(\d{1,2})\s*(?:mahine|mahina|maheene|months?|महीने|महीना|माह)/,
    years: new RegExp(NUM + '\\s*(?:saal|sal|years?|varsh|साल|वर्ष)'),
    tablets: /(\d{1,3})\s*(?:goli|goliyan|goliya|tablets?|गोली|गोलियां|गोलियाँ|टैबलेट|टेबलेट)/,
    calcium: /calcium|कैल्शियम|कैल्सियम/,
    yes: /(^|\s)(haan|han|ha|haa|हां|हाँ|हा|जी|sahi|सही|yes|ok|okay|theek|thik|ठीक)(\s|$)/,
    no: /(^|\s)(nahi|nahin|nai|नहीं|नही|no|galat|गलत)(\s|$)/,
    cancel: /cancel|radd|रद्द|chhodo|छोड़ो|छोडो/,
    risk: /khatre|khatra|खतरे|खतरा|risk/,
    first: /pehla|pahla|पहला|पहली|first|(^|\s)1(\s|$)/,
    second: /doosra|dusra|दूसरा|दूसरी|second|(^|\s)2(\s|$)/,
  };

  function normalize(text) {
    let t = String(text).toLowerCase().replace(/[०-९]/g, (d) => DEV.indexOf(d));
    t = t.replace(/[,।!?;:"]/g, ' ');
    t = t.split(/\s+/).map((w) => (Object.prototype.hasOwnProperty.call(WORDS, w) ? String(WORDS[w]) : w)).join(' ');
    t = t.replace(/(\d+)\s*(?:point|पॉइंट|पॉईंट|दशमलव)\s*(\d+)/g, '$1.$2');
    return t.replace(/\s+/g, ' ').trim();
  }

  const num = (m) => (m ? parseFloat(m[1]) : null);

  // Spoken sentence -> structured fields. Missing fields are null.
  function extract(text) {
    const t = normalize(text);
    const bp = t.match(RX.bp);
    const rest = bp ? t.replace(bp[0], ' ') : t; // so "120 by 80" never reads as weight/height
    const tab = rest.match(RX.tablets);
    return {
      t,
      f: {
        weight: num(rest.match(RX.weightUnit)) ?? num(rest.match(RX.weightKey)),
        height: num(rest.match(RX.heightUnit)) ?? num(rest.match(RX.heightKey)),
        bpSys: bp ? +bp[1] : null,
        bpDia: bp ? +bp[2] : null,
        month: num(rest.match(RX.month)),
        ageYears: num(rest.match(RX.years)),
        tablets: tab ? +tab[1] : null,
        tabletType: tab ? (RX.calcium.test(t) ? 'Calcium' : 'Iron (IFA)') : null,
      },
    };
  }

  // Longest alias wins ("pooja devi" beats "pooja"); ties = ambiguous, caller asks which one.
  function matchPatient(t, patients) {
    let best = 0;
    let hits = [];
    for (const p of patients) {
      const score = Math.max(0, ...p.aliases.filter((a) => t.includes(a)).map((a) => a.length));
      if (score > best) { best = score; hits = [p]; } else if (score && score === best) hits.push(p);
    }
    return hits;
  }

  const lastWeight = (p) => {
    const w = p.history.map((h) => h.weight).filter((x) => x != null);
    return w.length ? w[w.length - 1] : null;
  };

  // Missing = must ask. Doubts = implausible, never saved silently.
  function check(f, p) {
    const child = p.category === 'child';
    const missing = f.weight == null ? ['weight'] : [];
    const doubts = [];
    if (f.weight != null) {
      const last = lastWeight(p);
      if (child ? f.weight < 2 || f.weight > 30 : f.weight < 30 || f.weight > 120) doubts.push('weight');
      else if (last != null && Math.abs(f.weight - last) > (child ? 2 : 8)) doubts.push('weight');
    }
    if (f.bpSys != null && (f.bpSys > 220 || f.bpSys < 70 || f.bpDia < 40 || f.bpDia >= f.bpSys)) doubts.push('bp');
    return { missing, doubts };
  }

  // Health risks of a new visit f against p's earlier history.
  function risks(p, f) {
    const out = [];
    if (p.category === 'child' && f.weight != null) {
      const w = [...p.history.map((h) => h.weight).filter((x) => x != null), f.weight];
      let drops = 0;
      for (let i = w.length - 1; i > 0 && w[i] < w[i - 1]; i--) drops++;
      if (drops) {
        const g = Math.round((w[w.length - 2] - f.weight) * 1000);
        const streak = drops >= 2;
        out.push({
          level: streak ? 'red' : 'yellow',
          hi: `${p.hi} का वजन ${g} ग्राम कम हुआ है` + (streak ? `, लगातार ${drops} बार गिरा है। कुपोषण का खतरा।` : '।'),
          en: `${p.name}: weight down ${g} g` + (streak ? `, falling ${drops} visits in a row — malnutrition risk.` : ' since last visit.'),
        });
      }
    }
    if (p.category === 'pregnant' && f.bpSys != null && (f.bpSys >= 140 || f.bpDia >= 90)) {
      out.push({
        level: 'red',
        hi: `${p.hi} का बीपी ${f.bpSys} बाय ${f.bpDia} है। गर्भावस्था में हाई बीपी — तुरंत पीएचसी भेजें।`,
        en: `${p.name}: BP ${f.bpSys}/${f.bpDia} — high BP in pregnancy, refer to PHC now.`,
      });
    }
    return out;
  }

  function readBack(p, f) {
    const parts = [p.hi];
    if (f.month != null) parts.push(`${f.month} महीने`);
    if (f.ageYears != null) parts.push(`${f.ageYears} साल`);
    if (f.weight != null) parts.push(`वजन ${f.weight} किलो`);
    if (f.height != null) parts.push(`लंबाई ${f.height} सेंटीमीटर`);
    if (f.bpSys != null) parts.push(`बीपी ${f.bpSys} बाय ${f.bpDia}`);
    if (f.tablets != null) parts.push(`${f.tablets} ${f.tabletType === 'Calcium' ? 'कैल्शियम' : 'आयरन'} गोली`);
    return parts.join(', ') + '। सही है?';
  }

  // Corrections overwrite only the fields that were spoken.
  function merge(draft, f) {
    for (const k of Object.keys(f)) if (f[k] != null) draft[k] = f[k];
    return draft;
  }

  const api = { normalize, extract, matchPatient, check, risks, readBack, merge, lastWeight, RX };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.EBB = api;
})(this);
