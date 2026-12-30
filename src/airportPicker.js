import { searchAirports } from './airportSearch.js';

export function initAirportPicker({
  root = document, onSelectionChange, search = searchAirports,
  onAirportActivate = () => {}, colorFor = () => '#2563eb',
}) {
  const input = root.querySelector('#airport-code');
  const options = root.querySelector('#airport-options');
  const pills = root.querySelector('#airport-pills');
  const status = root.querySelector('#airport-status');
  const selected = new Map();
  let suggestions = [];
  let active = -1;

  function message(text, visible = false) {
    status.textContent = text;
    status.classList.toggle('sr-only', !visible);
  }

  function dismiss() {
    suggestions = [];
    active = -1;
    options.replaceChildren();
    options.hidden = true;
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
    message('');
  }

  function setActive(index, scroll = false) {
    options.children[active]?.setAttribute('aria-selected', 'false');
    active = index;
    const option = options.children[active];
    option.setAttribute('aria-selected', 'true');
    input.setAttribute('aria-activedescendant', option.id);
    if (scroll) option.scrollIntoView({ block: 'nearest' });
  }

  function showSuggestions(matches) {
    suggestions = matches;
    for (const airport of matches) {
      const option = root.createElement('li');
      option.id = `airport-match-${airport.code}`;
      option.setAttribute('role', 'option');
      option.setAttribute('aria-selected', 'false');
      const badge = root.createElement('strong');
      badge.textContent = airport.code;
      const description = root.createElement('span');
      description.textContent = [airport.location || airport.city, airport.name].filter(Boolean).join(' — ');
      option.append(badge, description);
      // Retain combobox focus until a mouse or touch-generated click selects the option.
      option.addEventListener('mousedown', (event) => event.preventDefault());
      option.addEventListener('click', () => acceptSuggestion(airport));
      options.append(option);
    }
    options.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    setActive(0);
    message(`${matches.length} airport ${matches.length === 1 ? 'suggestion' : 'suggestions'} shown.`);
  }

  function updateSuggestion() {
    dismiss();
    const query = input.value.trim();
    if ((query.match(/[\p{L}\p{N}]/gu)?.length ?? 0) < 3) return;
    const code = query.toUpperCase();
    if (selected.has(code)) {
      message(`${code} is already selected.`, true);
      return;
    }
    const matches = search(query, new Set(selected.keys()));
    if (matches.length) showSuggestions(matches);
    else message('No matching airports.', true);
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

  function acceptSuggestion(airport) {
    if (!airport || selected.has(airport.code)) return;
    selected.set(airport.code, airport);
    input.value = '';
    dismiss();
    input.focus();
    renderSelection();
    pills.scrollLeft = pills.scrollWidth;
    message(`${airport.code} selected.`);
    onAirportActivate(airport);
  }

  // Some mobile keyboards keep a word in composition until Space is pressed.
  // Search the visible input as it changes, but let the IME handle Enter below.
  input.addEventListener('input', updateSuggestion);
  input.addEventListener('compositionend', updateSuggestion);
  input.addEventListener('focus', updateSuggestion);
  input.addEventListener('blur', dismiss);
  input.addEventListener('keydown', (event) => {
    if (event.isComposing) return;
    if (event.key === 'Enter' && suggestions[active]) {
      event.preventDefault();
      acceptSuggestion(suggestions[active]);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      dismiss();
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      const wasOpen = suggestions.length > 0;
      if (!wasOpen) updateSuggestion();
      if (suggestions.length) {
        event.preventDefault();
        const delta = event.key === 'ArrowDown' ? 1 : -1;
        const next = wasOpen ? (active + delta + suggestions.length) % suggestions.length
          : delta > 0 ? 0 : suggestions.length - 1;
        setActive(next, true);
      }
    }
  });
  root.querySelector('#airport-bar').addEventListener('click', (event) => {
    if (!event.target.closest('button')) input.focus();
  });
}