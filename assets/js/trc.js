// UAE Tax Residency Certificate check (/tax-residency-certificate-uae/).
// Residency tests: Cabinet Decision No. 85 of 2022, Article 3 (legal person) and Article 4 (natural
// person), with Ministerial Decision No. 27 of 2023, Article 3 (counting days).
// Fees, documents and timings: FTA service card "Issuance of a Tax Residency & Commercial Activity
// Certificate" (page updated 22 October 2026), under Cabinet Decision No. 65 of 2020 as amended.
// Runs in the browser; nothing is sent anywhere. Indicative only: not tax advice.

const form = document.getElementById('trc-form');
const out = document.getElementById('trc-result');

export const FEES = { submission: 50, registrant: 500, individual: 1000, company: 1750, printed: 250 };

const AED = (n) => `AED ${n.toLocaleString('en-US')}`;
const int = (v) => {
  const n = Math.floor(Number(String(v ?? '').replace(/[^0-9]/g, '')));
  return Number.isFinite(n) ? n : 0;
};

function el(tag, attrs = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') n.className = v;
    else n.setAttribute(k, v);
  }
  for (const k of kids) n.append(k);
  return n;
}

// FTA fees: AED 50 to submit, a review fee that depends on who applies, AED 250 per printed copy.
// None of it is refunded if the application is rejected.
export function fees({ who = 'individual', ctTrn = false, copies = 0 }) {
  const review = ctTrn ? FEES.registrant : who === 'company' ? FEES.company : FEES.individual;
  const printed = Math.max(0, copies) * FEES.printed;
  return { submission: FEES.submission, review, printed, total: FEES.submission + review + printed };
}

// Which residency test an individual meets (Cabinet Decision No. 85 of 2022, Article 4).
export function individualTest({ days = 0, status = false, tie = false, home = false }) {
  if (days >= 183) return { ok: true, test: '183' };
  if (days >= 90 && status && tie) return { ok: true, test: '90' };
  if (home) return { ok: true, test: 'home' };
  if (days >= 90) return { ok: false, why: 'ninety' };
  return { ok: false, why: 'short' };
}

// A company: set up under UAE law (not a branch of a foreign company, not offshore) and
// established for at least 12 months before it can apply (Article 3 and the FTA's conditions).
export function companyTest({ kind = 'uae', months12 = true }) {
  if (kind !== 'uae') return { ok: false, why: kind };
  if (!months12) return { ok: false, why: 'young' };
  return { ok: true };
}

const DOCS = {
  '183': ['Emirates ID, or a passport with an entry and exit report from the Federal Authority for Identity and Citizenship or a local government entity'],
  '90': ['Emirates ID and passport with an official entry and exit report',
    'Proof of a job or business in the UAE, or of a permanent place of residence in the UAE'],
  home: ['Emirates ID and passport with an official entry and exit report',
    'Proof of your financial and personal interests in the UAE',
    'Proof that your usual or primary residence is in the UAE',
    'Proof of your source of income, if applicable'],
  treatyIndividual: ['Emirates ID and passport (the passport is always required for a treaty certificate) with an official entry and exit report',
    'Proof of UAE income or salary, if applicable',
    'Any other evidence the tax treaty requires'],
  company: ['Valid trade licence and lease agreement',
    'Certificate of incorporation',
    'Memorandum of association (certified, for a treaty certificate)',
    'Corporate Tax TRN, if you have one',
    "Authorised signatory's Emirates ID and passport, with proof of authorisation",
    'Proof of effective management and control in the UAE, where applicable'],
};

function render() {
  const d = new FormData(form);
  const who = d.get('who') || 'individual';
  const purpose = d.get('purpose') || 'domestic';
  form.querySelector('#trc-person').hidden = who !== 'individual';
  form.querySelector('#trc-company').hidden = who !== 'company';

  const input = {
    who, ctTrn: d.get('ctTrn') === 'yes', copies: Math.min(int(d.get('copies')), 20),
    days: int(d.get('days')), status: d.get('status') === 'on', tie: d.get('tie') === 'on', home: d.get('home') === 'on',
    kind: d.get('kind') || 'uae', months12: d.get('months12') !== 'no',
  };
  const f = fees(input);
  const r = who === 'company' ? companyTest(input) : individualTest(input);
  out.replaceChildren();

  const head = (step, title, ...lines) => {
    out.append(el('p', { class: 'ct-step' }, step), el('h3', { class: 'ct-question' }, title));
    for (const l of lines) out.append(el('p', { class: 'ct-hint' }, l));
  };
  const list = (items) => out.append(el('ul', { class: 'gr-notes' }, ...items.map((t) => el('li', {}, t))));

  if (who === 'company') {
    if (r.ok) head('Eligibility', 'The company can apply.', 'A company set up under UAE law, including in a free zone, is tax resident (Cabinet Decision No. 85 of 2022, Article 3). It can apply once it has existed for 12 months, and for a current period after three months of it.');
    else if (r.why === 'branch') head('Eligibility', 'A branch of a foreign company cannot get one.', 'Branches registered in the UAE by a foreign company are excluded from tax residency (Article 3), and the FTA does not issue them a certificate.');
    else if (r.why === 'offshore') head('Eligibility', 'Offshore companies are not eligible.', 'The FTA does not treat offshore companies as established in the UAE for a Tax Residency Certificate.');
    else head('Eligibility', 'Not yet: the company must be 12 months old.', 'The FTA requires a company to have been incorporated or established for at least 12 months before it applies.');
  } else if (!String(d.get('days') ?? '').trim() && !input.status && !input.tie && !input.home) {
    head('Eligibility', 'Enter your days in the UAE.', 'Count every day or part of a day you were in the UAE in the 12-month period; the days need not be consecutive.');
  } else if (r.ok) {
    const how = { '183': 'You were in the UAE for 183 days or more in the 12-month period.',
      '90': 'You were in the UAE for 90 days or more, hold UAE or GCC nationality or a UAE residence permit, and have a permanent home or a job or business here.',
      home: 'Your usual or primary residence and the centre of your financial and personal interests are in the UAE. Expect to prove it with more documents.' }[r.test];
    head('Eligibility', 'You meet a UAE residency test.', how);
  } else if (r.why === 'ninety') {
    head('Eligibility', 'Not yet under the 90-day test.', 'With 90 to 182 days you also need UAE or GCC nationality or a UAE residence permit, and a permanent home or a job or business in the UAE. Or show that your usual residence and centre of interests are here.');
  } else {
    head('Eligibility', 'Not under the day-count tests.', 'Under 90 days, you qualify only if your usual or primary residence and the centre of your financial and personal interests are in the UAE.');
  }
  if (purpose === 'treaty') {
    list([who === 'company'
      ? 'For a treaty certificate, the residence rules of that tax treaty apply as well. Some treaty countries expect the company to be registered for Corporate Tax.'
      : 'For a treaty certificate, the residence rules of that tax treaty apply. Where the treaty refers to UAE rules, the tests above apply too.']);
  }

  out.append(el('p', { class: 'ct-step' }, 'FTA fees'), el('p', { class: 'gr-total' }, AED(f.total)));
  const rows = [
    ['Submission fee', 'Every application', AED(f.submission)],
    ['Review and decision', input.ctTrn ? 'You have a Corporate Tax TRN' : who === 'company' ? 'Company without a Corporate Tax TRN' : 'Individual without a Corporate Tax TRN', AED(f.review)],
  ];
  if (f.printed) rows.push(['Printed copies', `${input.copies} × AED 250`, AED(f.printed)]);
  out.append(el('dl', { class: 'gr-rows gr-rows--sum' },
    ...rows.map(([t, how, v]) => el('div', {}, el('dt', {}, t, el('small', {}, how)), el('dd', {}, v)))));

  const docs = who === 'company' ? DOCS.company
    : purpose === 'treaty' ? DOCS.treatyIndividual
      : DOCS[r.ok ? r.test : 'home'];
  out.append(el('p', { class: 'ct-step' }, 'Documents to upload'));
  list(docs);
  list([
    'Paid in full before you submit, and not refunded if the application is rejected.',
    'The FTA decides within 10 business days of a complete application; a printed copy follows within 5 business days of paying for it.',
    'The certificate covers one tax period or 12-month period you choose, current or past, never a future one.',
  ]);
  out.append(el('p', { class: 'ct-note' }, 'An estimate only, based on what you entered. It is not tax advice.'));
}

if (form && out) {
  form.addEventListener('input', render);
  form.addEventListener('change', render);
  form.addEventListener('submit', (ev) => { ev.preventDefault(); render(); });
  render();
}
