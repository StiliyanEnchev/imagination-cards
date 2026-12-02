// Capture the click before app.js handles it, so the original handler cannot
// block insertion or leave a manually typed blank without the required spaces.
document.addEventListener('click', (event) => {
  const target = event.target instanceof Element ? event.target : event.target.parentElement;
  const button = target && target.closest('[data-act="blank"]');
  if (!button) return;

  event.preventDefault();
  event.stopImmediatePropagation();

  const input = document.querySelector('#inp');
  if (!input) return;

  const matches = [...input.value.matchAll(/___/g)];
  if (matches.length > 1) {
    const toast = document.querySelector('#toast');
    if (toast) {
      toast.textContent = 'One blank is enough.';
      toast.classList.add('show');
      clearTimeout(toast._blankTimeout);
      toast._blankTimeout = setTimeout(() => toast.classList.remove('show'), 2600);
    }
    return;
  }

  let nextValue;
  let blankIndex;
  if (matches.length === 1) {
    // Repair an existing blank too: normalize whitespace on both sides to one
    // space, including when only one side was missing a space.
    blankIndex = matches[0].index;
    const before = input.value.slice(0, blankIndex).replace(/\s+$/, '');
    const after = input.value.slice(blankIndex + 3).replace(/^\s+/, '');
    nextValue = before + ' ___ ' + after;
    blankIndex = before.length + 1;
  } else {
    const start = input.selectionStart ?? input.value.length;
    const end = input.selectionEnd ?? start;
    const before = input.value.slice(0, start).replace(/\s+$/, '');
    const after = input.value.slice(end).replace(/^\s+/, '');
    nextValue = before + ' ___ ' + after;
    blankIndex = before.length + 1;
  }

  input.value = nextValue;
  input.focus();
  const caret = blankIndex + 3;
  input.setSelectionRange(caret, caret);
});
