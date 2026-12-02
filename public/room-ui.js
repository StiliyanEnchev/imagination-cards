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

// Keep names stable for a room for the lifetime of this page, even as players join.
const namesByCode = new Map();
function updateRoomHeader() {
  const roomLabel = document.querySelector('header.top .code');
  if (!roomLabel) return;

  const roomCode = roomLabel.dataset.roomCode || roomLabel.textContent.trim();
  roomLabel.dataset.roomCode = roomCode;
  if (!namesByCode.has(roomCode)) {
    let hash = 0;
    for (const char of roomCode) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
    const initialPlayerCount = document.querySelectorAll('.players li:not(.off)').length;
    namesByCode.set(roomCode, `${animals[hash % animals.length]}brain${initialPlayerCount}`);
  }
  const roomName = namesByCode.get(roomCode);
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
