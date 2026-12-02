(() => {
  const audio = document.querySelector('#background-music');
  const button = document.querySelector('#music-toggle');
  if (!audio || !button) return;

  const preferenceKey = 'imc_music_muted';
  let muted = localStorage.getItem(preferenceKey) === 'true';
  let autoplayBlocked = false;
  audio.muted = muted;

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
      // Browsers often require a user gesture before playing audio.
      autoplayBlocked = true;
    }
    updateButton();
  }

  button.addEventListener('click', () => {
    if (!muted && audio.paused) {
      // The first click also starts playback if the browser blocked autoplay.
      playMusic();
      return;
    }
    muted = !muted;
    audio.muted = muted;
    localStorage.setItem(preferenceKey, String(muted));
    if (!muted) playMusic();
    updateButton();
  });

  audio.addEventListener('play', () => {
    autoplayBlocked = false;
    updateButton();
  });

  updateButton();
  if (!muted) playMusic();
})();
