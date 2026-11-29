// node test.js — checks the speech parser and risk rules.
const assert = require('assert');
const E = require('./parser.js');

const P = (id, name, hi, category, weights, extra = []) => ({
  id, name, hi, category,
  aliases: [name.toLowerCase(), name.toLowerCase().split(' ')[0], hi, hi.split(' ')[0], ...extra],
  history: weights.map((weight) => ({ weight })),
});
const sunita = P(1, 'Sunita Devi', 'सुनीता देवी', 'pregnant', [49, 50.5]);
const priya = P(2, 'Priya Kumari', 'प्रिया कुमारी', 'pregnant', [56, 57]);
const ravi = P(5, 'Ravi Kumar', 'रवि कुमार', 'child', [10.1, 9.8, 9.5]);
const poojaD = P(3, 'Pooja Devi', 'पूजा देवी', 'pregnant', [48], ['puja']);
const poojaK = P(6, 'Pooja Kumari', 'पूजा कुमारी', 'child', [11], ['puja']);
const all = [sunita, priya, ravi, poojaD, poojaK];

// Devanagari (what Chrome hi-IN returns), number words, BP, tablets
let { t, f } = E.extract('सुनीता देवी सात महीने प्रेग्नेंट वजन 52 किलो बीपी 120 बाय 80 आयरन की 15 गोली दी');
assert.deepStrictEqual([f.month, f.weight, f.bpSys, f.bpDia, f.tablets, f.tabletType], [7, 52, 120, 80, 15, 'Iron (IFA)']);
assert.deepStrictEqual(E.matchPatient(t, all), [sunita]);

// Hinglish, decimals, height, years
({ t, f } = E.extract('Ravi Kumar 2 saal wazan 9 point 1 kilo height 82 cm'));
assert.deepStrictEqual([f.ageYears, f.weight, f.height], [2, 9.1, 82]);
assert.deepStrictEqual(E.matchPatient(t, all), [ravi]);

// Devanagari digits + "120/80" + calcium
({ f } = E.extract('प्रिया वजन ५८ किलो बीपी 145/95 कैल्शियम 30 गोली'));
assert.deepStrictEqual([f.weight, f.bpSys, f.bpDia, f.tabletType, f.tablets], [58, 145, 95, 'Calcium', 30]);

// Ambiguous name -> both; full name -> one
assert.strictEqual(E.matchPatient(E.normalize('pooja wazan 12 kilo'), all).length, 2);
assert.deepStrictEqual(E.matchPatient(E.normalize('पूजा कुमारी वजन 12 किलो'), all), [poojaK]);

// Correction only touches spoken fields
const draft = { weight: 52, bpSys: 120, bpDia: 80 };
E.merge(draft, E.extract('nahi, wazan 54').f);
assert.deepStrictEqual(draft, { weight: 54, bpSys: 120, bpDia: 80 });

// Missing + implausible values are caught, never saved silently
assert.deepStrictEqual(E.check({ weight: null }, sunita).missing, ['weight']);
assert.deepStrictEqual(E.check({ weight: 25 }, sunita).doubts, ['weight']);
assert.deepStrictEqual(E.check({ weight: 14 }, ravi).doubts, ['weight']); // +4.5 kg in a month
assert.deepStrictEqual(E.check({ weight: 52, bpSys: 80, bpDia: 120 }, sunita).doubts, ['bp']);

// Risks: 3rd straight weight drop = red; single drop = yellow; high BP in pregnancy = red
let r = E.risks(ravi, { weight: 9.1 });
assert.strictEqual(r[0].level, 'red');
assert.ok(r[0].hi.includes('400 ग्राम') && r[0].hi.includes('लगातार 3 बार'), r[0].hi);
assert.strictEqual(E.risks(poojaK, { weight: 10.8 })[0].level, 'yellow');
assert.strictEqual(E.risks(ravi, { weight: 9.7 }).length, 0);
assert.strictEqual(E.risks(priya, { weight: 58, bpSys: 145, bpDia: 95 })[0].level, 'red');
assert.strictEqual(E.risks(sunita, { weight: 52, bpSys: 120, bpDia: 80 }).length, 0);

// Voice yes/no
assert.ok(E.RX.yes.test(E.normalize('हाँ।')) && E.RX.yes.test(E.normalize('haan sahi hai')));
assert.ok(E.RX.no.test(E.normalize('नहीं, वजन 54')));

console.log('all parser checks passed');
