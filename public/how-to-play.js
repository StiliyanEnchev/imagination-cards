// Replace the inline disclosure with a gold button that opens the shared rules dialog.
function makeRulesButton(details) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'how-to-play-trigger';
  button.dataset.act = 'rules';
  button.textContent = 'How to play';
  button.setAttribute('aria-haspopup', 'dialog');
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
