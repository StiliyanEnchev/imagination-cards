(() => {
  const audio = document.querySelector('#background-music');
  const button = document.querySelector('#music-toggle');
  if (!audio || !button) return;

  // Start unmuted on every page entry. A previous mute only applies until reload.
  let muted = false;
  let autoplayBlocked = false;
  audio.autoplay = true;
  audio.loop = true;
  audio.muted = false;

  function updateButton() {
    if (muted) {
      button.textContent = '🔇 Music off';
      button.setAttribute('aria-label', 'Turn background music on');
      button.setAttribute('aria-pressed', 'true');
    } else if (autoplayBlocked) {
      button.textContent = '▶ Play music';
      button.setAttribute('aria-label', 'Play background music');
      button.setAttribute('aria-pressed', 'false');
    } else {
      button.textContent = '🔊 Music on';
      button.setAttribute('aria-label', 'Mute background music');
      button.setAttribute('aria-pressed', 'false');
    }
  }

  async function playMusic() {
    try {
      await audio.play();
      autoplayBlocked = false;
    } catch {
      // Browsers can block autoplay with sound until the player interacts.
      autoplayBlocked = true;
    }
    updateButton();
  }

  button.addEventListener('click', () => {
    if (autoplayBlocked || audio.paused) {
      muted = false;
      audio.muted = false;
      playMusic();
      return;
    }
    muted = !muted;
    audio.muted = muted;
    updateButton();
  });

  audio.addEventListener('play', () => {
    autoplayBlocked = false;
    updateButton();
  });

  // Retry when the visitor first interacts; this satisfies autoplay policies
  // in browsers that reject sound until a user gesture.
  document.addEventListener('pointerdown', (event) => {
    if (event.target.closest('#music-toggle')) return;
    if (autoplayBlocked && !muted) playMusic();
  }, { once: true });
  document.addEventListener('keydown', () => {
    if (autoplayBlocked && !muted) playMusic();
  }, { once: true });

  updateButton();
  playMusic();
})();
