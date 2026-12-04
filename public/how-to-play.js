// Replace the inline disclosure with a button that uses the same shared rules dialog
// and the same ghost-button styling as the Rules control in the room header.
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

const app = document.querySelector('#app');
if (app) {
  const observer = new MutationObserver(replaceInlineRules);
  observer.observe(app, { childList: true, subtree: true });
  replaceInlineRules();
}
