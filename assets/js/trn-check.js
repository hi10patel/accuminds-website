// UAE TRN format check (/trn-verification-uae/).
// Format per PINT AE rule IBR-132-AE: 15 digits, starting with 1 and ending with 03.
// The TIN is the TRN's first 10 digits (MoF UAE Electronic Invoicing Guidelines v2.0, Highlights).
// Runs in the browser; nothing is sent anywhere. It checks the format only: whether a TRN
// is registered can only be confirmed with the FTA's own TRN/TIN verification.

const form = document.getElementById('trn-form');
const out = document.getElementById('trn-result');
const FTA = 'https://tax.gov.ae/en/default.aspx';

function el(tag, attrs = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') n.className = v;
    else n.setAttribute(k, v);
  }
  for (const k of kids) n.append(k);
  return n;
}

const ftaLink = () => el('a', { class: 'u-link', href: FTA, target: '_blank', rel: 'noopener' }, 'TRN/TIN verification on tax.gov.ae');

// Drop a leading "TRN" or "TIN" label and the spaces, dashes and dots people type or copy in.
export function clean(raw) {
  return String(raw ?? '').trim().replace(/^(trn|tin)\s*(no\.?|number)?\s*[:#-]?\s*/i, '').replace(/[\s.\-–]/g, '');
}

export function check(raw) {
  const n = clean(raw);
  if (!n) return { kind: 'empty' };
  if (/\D/.test(n)) return { kind: 'chars', n };
  if (n.length === 10) return { kind: 'tin', n };
  if (n.length !== 15) return { kind: 'length', n };
  const starts = n[0] === '1';
  const ends = n.endsWith('03');
  return { kind: starts && ends ? 'ok' : 'pattern', n, starts, ends };
}

function render() {
  const r = check(new FormData(form).get('trn'));
  out.replaceChildren();
  const head = (title, ...lines) => {
    out.append(el('p', { class: 'ct-step' }, 'Format check'), el('h3', { class: 'ct-question' }, title));
    for (const l of lines) out.append(el('p', { class: 'ct-hint' }, ...[].concat(l)));
  };

  if (r.kind === 'empty') {
    head('Enter a TRN to check its format.', 'Copy it from the invoice or the supplier’s VAT registration certificate.');
    return;
  }
  if (r.kind === 'chars') {
    head('A TRN has digits only.', `Remove the letters or symbols: “${r.n.replace(/\d/g, '')}”.`);
    return;
  }
  if (r.kind === 'tin') {
    head('This looks like a 10-digit TIN, not a TRN.',
      'A TIN is the first 10 digits of a TRN.',
      ['The FTA’s verification accepts a TIN too: choose TIN instead of TRN on the ', ftaLink(), '.'],
      'If you need the supplier’s VAT number for a tax invoice, ask for the 15-digit TRN.');
    return;
  }
  if (r.kind === 'length') {
    head(`This has ${r.n.length} digits; a TRN has 15.`, 'Check for a missing or extra digit against the invoice or the VAT registration certificate.');
    return;
  }

  out.append(
    el('p', { class: 'ct-step' }, 'Format check'),
    el('h3', { class: 'ct-question' }, r.kind === 'ok' ? 'The format is right.' : 'This is not the format of a UAE VAT TRN.'),
    el('p', { class: 'gr-total trn-num' }, r.n),
  );
  const mark = (pass) => (pass ? '✓ Yes' : '✗ No');
  const rows = [['15 digits', '✓ Yes'], ['Starts with 1', mark(r.starts)], ['Ends with 03', mark(r.ends)]];
  if (r.kind === 'ok') rows.push(['TIN (first 10 digits)', r.n.slice(0, 10)]);
  out.append(el('dl', { class: 'gr-rows' }, ...rows.map(([t, v]) => el('div', {}, el('dt', {}, t), el('dd', {}, v)))));

  if (r.kind === 'ok') {
    out.append(el('p', { class: 'ct-hint' }, 'The format does not show that the TRN is registered. Confirm it on the ', ftaLink(), ', and check that the name matches the invoice.'));
    const btn = el('button', { class: 'btn btn-gold btn-sm', type: 'button' }, 'Copy number');
    const status = el('span', { class: 'ct-hint', 'aria-live': 'polite' });
    btn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(r.n);
        status.textContent = ' Copied. Paste it into the FTA verification.';
      } catch {
        status.textContent = ' Select the number above and copy it.';
      }
    });
    out.append(el('p', { class: 'gr-embed__row trn-copy' }, btn, status));
  } else {
    out.append(el('p', { class: 'ct-hint' }, 'A UAE VAT TRN starts with 1 and ends with 03 (PINT AE rule IBR-132-AE). Check the number against the supplier’s VAT registration certificate before you rely on the invoice.'));
  }
  out.append(el('p', { class: 'ct-note' }, 'Format check only. It does not look anything up, and nothing you enter is sent.'));
}

if (form && out) {
  form.addEventListener('input', render);
  form.addEventListener('submit', (ev) => { ev.preventDefault(); render(); });
  render();
}

// ---- Bulk check: a whole supplier list at once ----------------------------------------------
// Paste one supplier per line, straight from Excel or an email. A line can hold a name and a
// number ("ABC Trading LLC <tab> 100123456700003"), or several numbers separated by commas.

const MAX_ROWS = 500;
const LABEL = /^(trn|tin)\s*(no\.?|number)?\s*[:#-]?\s*/i;
const digits = (s) => s.replace(/\D/g, '').length;

export function parseList(text) {
  const items = [];
  for (const raw of String(text ?? '').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const nums = [];
    const labels = [];
    for (const part of line.split(/[\t;,|]+/).map((p) => p.trim()).filter(Boolean)) {
      const c = clean(part);
      // A part that is all number (spaces and dashes allowed), or one word mixing digits and
      // letters (a typo such as a letter O for a zero).
      if (/^\d+$/.test(c) || (/\d{6,}/.test(c) && !/\s/.test(part.replace(LABEL, '')))) { nums.push(part); continue; }
      // A name and a number in the same cell: take the longest run of digits as the number.
      // A word mixing digits and letters counts too, so a typo inside a name line is still caught.
      const runs = part.match(/\d[\d\s.\-–]*\d/g) || [];
      const mixed = part.split(/\s+/).filter((w) => /[a-z]/i.test(w) && digits(w) >= 6);
      const best = [...runs, ...mixed].sort((a, b) => digits(b) - digits(a))[0];
      if (best && digits(best) >= 6) {
        nums.push(best);
        const rest = part.replace(best, ' ').replace(/\b(trn|tin)\b\s*(no\.?|number)?\s*[:#-]?/gi, ' ').replace(/\s+/g, ' ').trim();
        if (rest) labels.push(rest);
      } else {
        labels.push(part);
      }
    }
    const label = labels.join(' · ');
    if (!nums.length) items.push({ label, r: { kind: 'none' } });
    for (const n of nums) items.push({ label, r: check(n) });
  }
  return items;
}

// One short verdict per row, for the table and the copied results.
export function verdict(r) {
  switch (r.kind) {
    case 'ok': return { ok: true, text: 'Right format' };
    case 'tin': return { ok: null, text: '10-digit TIN, not a TRN' };
    case 'length': return { ok: false, text: `${r.n.length} digits, not 15` };
    case 'chars': return { ok: false, text: 'Has letters or symbols' };
    case 'none': return { ok: false, text: 'No number found' };
    default: {
      const why = [!r.starts && 'start with 1', !r.ends && 'end with 03'].filter(Boolean).join(' and ');
      return { ok: false, text: `Does not ${why}` };
    }
  }
}

export function checkList(text) {
  const all = parseList(text);
  const rows = all.slice(0, MAX_ROWS);
  const seen = new Map();
  rows.forEach((row, i) => {
    row.v = verdict(row.r);
    if (row.r.n && /^\d+$/.test(row.r.n)) {
      if (seen.has(row.r.n)) row.dup = seen.get(row.r.n) + 1;
      else seen.set(row.r.n, i);
    }
  });
  return { rows, cut: all.length - rows.length };
}

const bulkForm = document.getElementById('trn-bulk-form');
const bulkOut = document.getElementById('trn-bulk-result');

function table(rows) {
  const named = rows.some((r) => r.label);
  const head = ['#', ...(named ? ['Name'] : []), 'Number', 'Result'];
  const tr = (cells, tag = 'td') => el('tr', {}, ...cells.map((c) => (c instanceof Node ? c : el(tag, {}, c))));
  const body = rows.map((row, i) => {
    const cls = row.v.ok === true ? 'trn-ok' : row.v.ok === null ? 'trn-tin' : 'trn-bad';
    const mark = row.v.ok === true ? '✓ ' : row.v.ok === null ? '• ' : '✗ ';
    const res = el('td', { class: cls }, mark + row.v.text);
    if (row.dup) res.append(el('span', { class: 'trn-dup' }, ` (same as row ${row.dup})`));
    return tr([String(i + 1), ...(named ? [row.label || '–'] : []), el('td', { class: 'trn-cell-num' }, row.r.n || '–'), res]);
  });
  return el('div', { class: 'trn-table-wrap', tabindex: '0', role: 'region', 'aria-label': 'Results by row' },
    el('table', { class: 'trn-table' }, el('thead', {}, tr(head, 'th')), el('tbody', {}, ...body)));
}

// Tab-separated, so it pastes into Excel as columns.
export function toTSV(rows) {
  const lines = [['Row', 'Name', 'Number', 'Result', 'TIN (first 10 digits)'].join('\t')];
  rows.forEach((row, i) => {
    const res = row.v.text + (row.dup ? ` (same as row ${row.dup})` : '');
    const tin = row.r.kind === 'ok' ? row.r.n.slice(0, 10) : '';
    // A leading apostrophe keeps Excel from turning a 15-digit number into 1.00123E+14.
    const num = row.r.n ? `'${row.r.n}` : '';
    lines.push([i + 1, row.label, num, res, tin ? `'${tin}` : ''].map((c) => String(c).replace(/[\t\r\n]+/g, ' ')).join('\t'));
  });
  return lines.join('\r\n');
}

function renderBulk() {
  const { rows, cut } = checkList(new FormData(bulkForm).get('list'));
  bulkOut.replaceChildren();
  const step = el('p', { class: 'ct-step' }, 'List check');
  if (!rows.length) {
    bulkOut.append(step, el('h3', { class: 'ct-question' }, 'Paste your supplier list to check it.'),
      el('p', { class: 'ct-hint' }, 'One supplier per line. Copy the name and TRN columns straight from Excel, or paste numbers only.'));
    return;
  }
  const good = rows.filter((r) => r.v.ok === true).length;
  const dups = rows.filter((r) => r.dup).length;
  const fix = rows.length - good;
  bulkOut.append(step, el('h3', { class: 'ct-question' }, `${good} of ${rows.length} ${rows.length === 1 ? 'number is' : 'numbers are'} in the right format.`));
  const sum = [['Right format', String(good)], ['To check with the supplier', String(fix)]];
  if (dups) sum.push(['Repeated in the list', String(dups)]);
  bulkOut.append(el('dl', { class: 'gr-rows gr-rows--sum' }, ...sum.map(([t, v]) => el('div', {}, el('dt', {}, t), el('dd', {}, v)))));
  if (cut) bulkOut.append(el('p', { class: 'sv-warn' }, `Only the first ${MAX_ROWS} rows are checked. Split the list and check the other ${cut} separately.`));
  bulkOut.append(table(rows));

  const status = el('span', { class: 'ct-hint', 'aria-live': 'polite' });
  const copy = el('button', { class: 'btn btn-gold btn-sm', type: 'button' }, 'Copy results for Excel');
  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(toTSV(rows));
      status.textContent = ' Copied. Paste into Excel or Google Sheets.';
    } catch {
      status.textContent = ' Copying is blocked in this browser. Use Download CSV instead.';
    }
  });
  const dl = el('button', { class: 'btn btn-ghost-light btn-sm', type: 'button' }, 'Download CSV');
  dl.addEventListener('click', () => {
    const csv = toTSV(rows).split('\r\n').map((l) => l.split('\t').map((c) => `"${c.replace(/"/g, '""')}"`).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' }));
    const a = el('a', { href: url, download: 'trn-format-check.csv' });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  bulkOut.append(el('p', { class: 'gr-embed__row trn-copy' }, copy, dl, status));
  bulkOut.append(el('p', { class: 'ct-hint' }, 'A right format does not show that a TRN is registered. Confirm each one on the ', ftaLink(), ' and check the name matches the invoice.'));
  bulkOut.append(el('p', { class: 'ct-note' }, 'Format check only. It runs in your browser: nothing you paste is sent or stored.'));
}

if (bulkForm && bulkOut) {
  let t;
  bulkForm.addEventListener('input', () => { clearTimeout(t); t = setTimeout(renderBulk, 250); });
  bulkForm.addEventListener('submit', (ev) => { ev.preventDefault(); renderBulk(); });
  renderBulk();
}
