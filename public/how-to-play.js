// Convert the inline instructions into a button that opens the shared rules dialog.
// The app re-renders its contents, so observe the app root and replace each new
// How to play disclosure as it appears.
const howToPlayObserver = new MutationObserver(() => {
  document.querySelectorAll('#app details.how-to-play').forEach((details) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'how-to-play-trigger';
    button.dataset.act = 'rules';
    button.textContent = '📖 How to play';
    button.setAttribute('aria-haspopup', 'dialog');
    details.replaceWith(button);
  });
});

const app = document.querySelector('#app');
if (app) {
  howToPlayObserver.observe(app, { childList: true, subtree: true });
  document.querySelectorAll('#app details.how-to-play').forEach((details) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'how-to-play-trigger';
    button.dataset.act = 'rules';
    button.textContent = '📖 How to play';
    button.setAttribute('aria-haspopup', 'dialog');
    details.replaceWith(button);
  });
}
