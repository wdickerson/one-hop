export const months = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export function initMonthPicker(select, { now = () => new Date() } = {}) {
  const document = select.ownerDocument;
  select.replaceChildren(...months.map((label, index) => {
    const option = document.createElement('option');
    option.value = String(index + 1);
    option.textContent = label;
    return option;
  }));

  // Month arithmetic only: setMonth() on a month-end date can skip a month.
  let selected = (now().getMonth() + 3) % 12 + 1;
  select.value = String(selected);
  select.required = true;
  const read = () => {
    const value = Number(select.value);
    if (Number.isInteger(value) && value >= 1 && value <= 12) selected = value;
    else select.value = String(selected);
    return selected;
  };
  select.addEventListener('change', read);
  return read;
}