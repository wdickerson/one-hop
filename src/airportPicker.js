import { findAirport } from './airports.js';

export function initAirportPicker({
  root = document, onSelectionChange, lookup = findAirport,
  onAirportActivate = () => {}, colorFor = () => '#2563eb',
}) {
  const input = root.querySelector('#airport-code');
  const options = root.querySelector('#airport-options');
  const pills = root.querySelector('#airport-pills');
  const status = root.querySelector('#airport-status');
  const selected = new Map();
  let suggestion;

  function message(text, visible = false) {
    status.textContent = text;
    status.classList.toggle('sr-only', !visible);
  }

  function dismiss() {
    suggestion = undefined;
    options.replaceChildren();
    options.hidden = true;
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
    message('');
  }

  function showSuggestion(airport) {
    suggestion = airport;
    const option = root.createElement('li');
    option.id = 'airport-match';
    option.setAttribute('role', 'option');
    option.setAttribute('aria-selected', 'true');
    const badge = root.createElement('strong');
    badge.textContent = airport.code;
    const description = root.createElement('span');
    description.textContent = [airport.city, airport.name].filter(Boolean).join(' — ');
    option.append(badge, description);
    // Retain combobox focus until a mouse or touch-generated click selects the option.
    option.addEventListener('mousedown', (event) => event.preventDefault());
    option.addEventListener('click', acceptSuggestion);
    options.append(option);
    options.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    input.setAttribute('aria-activedescendant', option.id);
    message('');
  }

  function updateSuggestion() {
    dismiss();
    const code = input.value.trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(code)) {
      if (code.length === 3) message('Enter a three-letter airport code.', true);
      return;
    }
    if (selected.has(code)) {
      message(`${code} is already selected.`, true);
      return;
    }
    const airport = lookup(code);
    if (airport) showSuggestion(airport);
    else message(`Airport not supported: ${code}.`, true);
  }

  function renderSelection() {
    pills.replaceChildren();
    for (const airport of selected.values()) {
      const { code } = airport;
      const item = root.createElement('li');
      item.style.setProperty('--origin-color', colorFor(code));
      const activate = root.createElement('button');
      activate.type = 'button';
      activate.className = 'airport-activate';
      activate.dataset.code = code;
      activate.textContent = code;
      activate.title = `${airport.name} — click to load routes`;
      activate.setAttribute('aria-label', `Load routes from ${code}`);
      activate.addEventListener('click', () => onAirportActivate(airport));
      const remove = root.createElement('button');
      remove.type = 'button';
      remove.className = 'airport-remove';
      remove.setAttribute('aria-label', `Remove ${code}${airport.city ? `, ${airport.city}` : ''}`);
      const cross = root.createElement('span');
      cross.setAttribute('aria-hidden', 'true');
      cross.textContent = '×';
      remove.append(cross);
      remove.addEventListener('click', () => {
        selected.delete(code);
        renderSelection();
        input.focus();
        if (!input.value) message(`${code} removed.`);
      });
      item.append(activate, remove);
      pills.append(item);
    }
    onSelectionChange([...selected.values()]);
  }

  function acceptSuggestion() {
    if (!suggestion) return;
    const airport = suggestion;
    selected.set(airport.code, airport);
    input.value = '';
    dismiss();
    input.focus();
    renderSelection();
    pills.scrollLeft = pills.scrollWidth;
    message(`${airport.code} selected.`);
    onAirportActivate(airport);
  }

  input.addEventListener('input', (event) => event.isComposing ? dismiss() : updateSuggestion());
  input.addEventListener('compositionend', updateSuggestion);
  input.addEventListener('focus', updateSuggestion);
  input.addEventListener('blur', dismiss);
  input.addEventListener('keydown', (event) => {
    if (event.isComposing) return;
    if (event.key === 'Enter' && suggestion) {
      event.preventDefault();
      acceptSuggestion();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      dismiss();
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (!suggestion) updateSuggestion();
      event.preventDefault();
    }
  });
  root.querySelector('#airport-bar').addEventListener('click', (event) => {
    if (!event.target.closest('button')) input.focus();
  });
}