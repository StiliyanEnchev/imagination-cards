// Improve the prompt editor's blank insertion without disturbing the rest of the app.
document.addEventListener('click', (event) => {
  const button = event.target.closest('[data-act="blank"]');
  if (!button) return;

  // Replace the app's original click handler for this one action.
  event.preventDefault();
  event.stopImmediatePropagation();

  const input = document.querySelector('#inp');
  if (!input) return;
  if (input.value.includes('___')) {
    const toast = document.querySelector('#toast');
    if (toast) {
      toast.textContent = 'One blank is enough.';
      toast.classList.add('show');
      clearTimeout(toast._blankTimeout);
      toast._blankTimeout = setTimeout(() => toast.classList.remove('show'), 2600);
    }
    return;
  }

  const start = input.selectionStart ?? input.value.length;
  const end = input.selectionEnd ?? start;
  const before = input.value.slice(0, start);
  const after = input.value.slice(end);
  const leadingSpace = before && !/\s$/.test(before) ? ' ' : '';
  const trailingSpace = after && !/^\s/.test(after) ? ' ' : '';
  const blank = leadingSpace + '___' + trailingSpace;

  input.value = before + blank + after;
  const caret = start + leadingSpace.length + 3;
  input.focus();
  input.setSelectionRange(caret, caret);
});
