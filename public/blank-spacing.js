// Capture the click before app.js handles it, so its original blank action
// cannot run first and cause this handler to reject the newly inserted blank.
document.addEventListener('click', (event) => {
  const target = event.target instanceof Element ? event.target : event.target.parentElement;
  const button = target && target.closest('[data-act="blank"]');
  if (!button) return;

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
  const prefix = before && !/\s$/.test(before) ? ' ' : '';
  const suffix = after && !/^\s/.test(after) ? ' ' : '';
  const inserted = prefix + '___' + suffix;

  input.setRangeText(inserted, start, end, 'end');
  input.focus();
  const caret = start + prefix.length + 3;
  input.setSelectionRange(caret, caret);
}, true);
