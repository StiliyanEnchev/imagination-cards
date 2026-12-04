// Replace the inline disclosure with a button that opens the shared rules dialog.
// Use a distinct global name because app.js already declares `app` at top level.
function makeRulesButton(details) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'ghost';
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
  const observer = new MutationObserver(replaceInlineRules);
  observer.observe(howToPlayAppRoot, { childList: true, subtree: true });
  replaceInlineRules();
}
