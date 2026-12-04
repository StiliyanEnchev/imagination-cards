// Replace the inline disclosure with a centered ghost-style button that opens the shared rules dialog.
function makeRulesButton(details) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'ghost';
  button.dataset.act = 'rules';
  button.textContent = 'How to play';
  button.setAttribute('aria-haspopup', 'dialog');
  button.style.display = 'block';
  button.style.width = 'auto';
  button.style.margin = '18px auto';
  details.replaceWith(button);
}

function replaceInlineRules() {
  document.querySelectorAll('#app details.how-to-play').forEach(makeRulesButton);
}

const howToPlayAppRoot = document.querySelector('#app');
if (howToPlayAppRoot) {
  const howToPlayObserver = new MutationObserver(replaceInlineRules);
  howToPlayObserver.observe(howToPlayAppRoot, { childList: true, subtree: true });
  replaceInlineRules();
}
