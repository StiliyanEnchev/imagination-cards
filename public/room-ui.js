const animals = [
  'ant', 'badger', 'bat', 'bear', 'beaver', 'bee', 'bison', 'boar', 'bull', 'camel',
  'cat', 'cheetah', 'chicken', 'cow', 'crab', 'crane', 'crow', 'deer', 'dog', 'dolphin',
  'donkey', 'dove', 'dragon', 'duck', 'eagle', 'eel', 'elephant', 'falcon', 'ferret', 'finch',
  'fish', 'fox', 'frog', 'gecko', 'gerbil', 'goat', 'goose', 'gopher', 'hawk', 'hedgehog',
  'hippo', 'horse', 'hyena', 'ibis', 'iguana', 'jaguar', 'koala', 'lemur', 'lion', 'llama',
  'lobster', 'lynx', 'mole', 'monkey', 'moose', 'mouse', 'mule', 'newt', 'otter', 'owl',
  'ox', 'panda', 'parrot', 'peacock', 'pelican', 'penguin', 'pig', 'pigeon', 'pony', 'poodle',
  'puffin', 'rabbit', 'raccoon', 'ram', 'rat', 'raven', 'rhino', 'robin', 'rooster', 'seal',
  'shark', 'sheep', 'skunk', 'sloth', 'snake', 'sparrow', 'squid', 'swan', 'tiger', 'toad',
  'trout', 'turkey', 'turtle', 'viper', 'walrus', 'weasel', 'whale', 'wolf', 'wombat', 'yak', 'zebra'
];

function updateRoomHeader() {
  const roomLabel = document.querySelector('header.top .code');
  if (!roomLabel) return;

  // Keep the underlying invite code stable, while the displayed name reflects
  // the current room size on every client's room view.
  const roomCode = roomLabel.dataset.roomCode || roomLabel.textContent.trim();
  roomLabel.dataset.roomCode = roomCode;
  let hash = 0;
  for (const char of roomCode) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  const playerCount = document.querySelectorAll('.players li').length;
  const roomName = `${animals[hash % animals.length]}brain${playerCount}`;
  if (roomLabel.textContent !== roomName) roomLabel.textContent = roomName;
  roomLabel.title = 'Room name. Share the invite link to let friends join.';
  roomLabel.setAttribute('aria-label', `Room ${roomName}`);

  const round = document.querySelector('header.top .meta');
  if (round) {
    round.classList.add('round-badge');
    const displayText = round.textContent.trim().replace(/,\s*first to\s*/i, ' · First to ');
    if (round.textContent !== displayText) round.textContent = displayText;
    round.hidden = !displayText;
  }
}

const appRoot = document.querySelector('#app');
if (appRoot) {
  new MutationObserver(updateRoomHeader).observe(appRoot, { childList: true, subtree: true });
  updateRoomHeader();
}
