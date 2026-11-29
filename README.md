# एक बार बोलो — Ek Baar Bolo

**Say a home visit once, in Hindi. Every anganwadi register fills itself, and health risks are flagged at the doorstep.**

Theme: **Healthcare access**

## The problem
India's ~23 lakh anganwadi and ASHA workers copy the same visit data into many paper registers and then retype it into
English-heavy government apps. A child slowly losing weight is often noticed only weeks later, when monthly reports are compiled.

## The core flow (works end to end)
1. Tap the mic and speak naturally: *"सुनीता देवी सात महीने प्रेग्नेंट वजन 52 किलो बीपी 120 बाय 80 आयरन की 15 गोली दी"*
2. The app extracts name, month, weight, BP and tablets, then matches the beneficiary.
3. It **reads the entry back in Hindi**. Say **"हाँ"** to save, or correct one field by voice: *"नहीं, वजन 54"*.
4. One sentence fills **every register it belongs to** (home visits, mothers, growth, supplements): "1 बार बोला → 3 जगह भरा".
5. It compares the entry with earlier visits and **warns aloud**, for example: *"रवि कुमार का वजन 400 ग्राम कम हुआ है, लगातार 3 बार गिरा है। कुपोषण का खतरा।"* A one-tap WhatsApp message alerts the supervisor.
6. Ask *"कौन खतरे में है?"* and it reads out who is at risk.

## When things go wrong
| Situation | What it does |
|---|---|
| Noise / unclear speech (low recognition confidence) | "फ़ोन मुँह के पास रखकर दोबारा बोलिए" |
| A required field is missing | Asks only for that field: "वजन नहीं सुना, कितना था?" (a bare "58" is enough) |
| Implausible value (adult 12 kg, child +4 kg in a month, BP 80/120) | Never saved silently: "वजन 12 किलो सुना — क्या यह सही है?" |
| Two people match the name ("पूजा") | "पहला पूजा देवी, दूसरा पूजा कुमारी — कौन सा?" Answer "पहला" or "दूसरा" |
| Hinglish, Devanagari, Hindi number words, "9 point 1", "120/80" | All normalised by `parser.js` |
| No mic or unsupported browser | Type or dictate with **Wispr Flow** into the text box. The same flow runs. |

## Run it (no keys, no install)
```bash
python -m http.server 8765    # or any static server
# open http://localhost:8765 in Chrome or Edge (Web Speech API, hi-IN)
node test.js                  # parser + risk-rule checks
```
Speech recognition and text-to-speech come from the browser. Data is stored in `localStorage`. There is no backend and there are no API keys.
The demo sentences under the mic let you try the full flow without speaking.

## Files
- `parser.js`: speech text → fields, name matching, plausibility checks, risk rules, Hindi read-back (pure, tested)
- `app.js`: voice loop (listen → extract → confirm/correct → save → alert), registers, seed data
- `index.html`: mobile-first UI
- `test.js`: `node test.js`

## Known limits
- Chrome's speech recognition needs a network connection. Offline capture with an on-device model (Whisper/AI4Bharat) is the next step.
- Names are matched against the worker's own beneficiary list; new beneficiaries can't be registered by voice yet.
- Registers are local mocks shaped like the paper registers. Syncing to Poshan Tracker needs a government API.
