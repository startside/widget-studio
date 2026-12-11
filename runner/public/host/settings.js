// A widget's settings form: a labelled field per setting its file declares, shown as their `data-when` allows.
// Copied from smallside's public/host/settings.js (December 11, 2026).

import { prefShown } from '@startside/rwa/rwa/1.0/host.js';

let seq = 0;

/** Whether `doc` declares a setting its form shows (a hidden one is the widget's own). */
export const hasSettings = (doc) => !!doc?.preferences?.some((p) => p.type !== 'hidden');

/**
 * The form for `doc`'s settings at `values`; `onChange(name, value)` as a field changes, `onDone()` on Done or Enter (the
 * settings already applied: Done only closes them).
 */
export function settingsForm(doc, values, onChange, onDone) {
  const form = document.createElement('form');
  form.className = 'settings';
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    onDone();
  });
  const current = { ...values };
  const rows = [];

  for (const p of doc.preferences) {
    if (p.type === 'hidden') {
      continue;
    }
    const id = `setting-${++seq}`;
    const row = document.createElement('div');
    row.className = 'setting';
    const label = document.createElement('label');
    label.htmlFor = id;
    label.textContent = p.label || p.name;
    let field;
    if (p.type === 'list') {
      field = document.createElement('select');
      for (const o of p.options) {
        field.append(new Option(o.label || o.value, o.value));
      }
      field.value = current[p.name] ?? '';
    } else {
      field = document.createElement('input');
      field.type = { boolean: 'checkbox', url: 'url', number: 'number', range: 'range', password: 'password' }[p.type] ?? 'text';
      for (const attr of ['min', 'max', 'step']) {
        if (p[attr] != null && !Number.isNaN(p[attr])) {
          field[attr] = String(p[attr]);
        }
      }
      if (p.type === 'boolean') {
        field.checked = current[p.name] === 'true';
      } else {
        field.value = current[p.name] ?? '';
      }
    }
    field.id = id;
    field.name = p.name;
    const valueOf = () => (p.type === 'boolean' ? String(field.checked) : field.value);
    // Text applies as it's left or on Enter, a range as it's moved, the rest as it changes.
    field.addEventListener(p.type === 'range' ? 'input' : 'change', () => {
      current[p.name] = valueOf();
      onChange(p.name, current[p.name]);
      showWhen();
    });
    if (p.type === 'boolean') {
      row.append(field, label);
      row.classList.add('check');
    } else {
      row.append(label, field);
    }
    if (p.hint) {
      const hint = document.createElement('small');
      hint.id = `${id}-hint`;
      hint.textContent = p.hint;
      field.setAttribute('aria-describedby', hint.id);
      row.append(hint);
    }
    rows.push({ p, row });
    form.append(row);
  }
  if (!rows.length) {
    const none = document.createElement('p');
    none.className = 'muted';
    none.textContent = 'This widget has no settings.';
    form.append(none);
  }

  function showWhen() {
    for (const { p, row } of rows) {
      row.hidden = !prefShown(p, current);
    }
  }
  showWhen();
  const ok = Object.assign(document.createElement('button'), { type: 'submit', textContent: 'Done', className: 'done' });
  form.append(ok);
  return form;
}
