import { nanoid } from 'nanoid';

// Word lists
// First words
const firstWords = [
  'baker',
  'smith',
  'tailor',
  'hunter',
  'scout',
  'pilot',
  'guard',
  'sage',
  'monk',
  'rider',
  'mason',
  'clerk',
  'agent',
  'chief',
  'guide',
  'herald',
  'warden',
  'ranger',
  'captain',
  'marshal',
  'steward',
  'keeper',
  'seeker',

  'iron',
  'steel',
  'bronze',
  'copper',
  'silver',
  'stone',
  'marble',
  'oak',
  'pine',
  'cedar',
  'ash',
  'elm',
  'birch',
  'coal',
  'flint',
  'slate',

  'amber',
  'cobalt',
  'crimson',
  'azure',
  'ivory',
  'ebony',
  'scarlet',
  'indigo',
  'ochre',
  'russet',
  'tawny',
  'verdigris',
  'umber',

  'storm',
  'frost',
  'mist',
  'dusk',
  'dawn',
  'haze',
  'gale',
  'tide',
  'brook',
  'vale',
  'ridge',
  'glen',
  'moor',
  'fen',
  'dell',
  'crag',

  'wolf',
  'hawk',
  'raven',
  'fox',
  'stag',
  'bear',
  'hare',
  'lynx',
  'crow',
  'owl',
  'swan',
  'heron',
  'falcon',
  'badger',
  'otter',
  'wren',

  'swift',
  'bold',
  'keen',
  'stark',
  'stern',
  'calm',
  'bright',
  'true',
  'grey',
  'pale',
  'dark',
  'wild',
  'lone',
  'old',
  'young',
  'tall',

  'north',
  'south',
  'east',
  'west',
  'highland',
  'lowland',
  'coastal',
  'inland',
  'dohne',
  'thorne',
  'wynne',
  'fane',
  'vane',
  'quill',
  'rune',
  'sigil',
  'glyph',
  'cipher',
  'ward',
  'bane',
  'wight',
  'shade',
  'wraith',
  'specter',
];

const secondWords = [
  'tailor',
  'weaver',
  'spinner',
  'dyer',
  'tanner',
  'cobbler',
  'saddler',
  'cooper',
  'wright',
  'smith',
  'mason',
  'carver',
  'potter',
  'glazier',
  'thatcher',
  'miller',
  'brewer',
  'baker',
  'butcher',
  'chandler',
  'scribe',
  'herald',
  'warden',
  'keeper',
  'knight',
  'guard',
  'ranger',
  'archer',
  'scout',
  'hunter',
  'tracker',
  'stalker',
  'sentinel',
  'watchman',
  'marshal',
  'captain',
  'commander',
  'champion',
  'defender',
  'walker',
  'rider',
  'runner',
  'climber',
  'swimmer',
  'diver',
  'flyer',
  'glider',
  'wanderer',
  'rover',
  'drifter',
  'seeker',
  'finder',
  'caller',
  'singer',
  'dreamer',
  'bearer',
  'bringer',
  'holder',
  'wielder',
  'caster',
  'forger',
  'shaper',
  'crafter',
  'builder',
  'maker',
  'mender',
  'healer',
  'keeper',
  'tender',
  'grower',
  'sower',
  'sage',
  'seer',
  'prophet',
  'oracle',
  'mystic',
  'hermit',
  'pilgrim',
  'traveler',
  'stranger',
  'outsider',
  'exile',
  'vagrant',
  'nomad',
  'ghost',
  'shadow',
  'phantom',
  'hound',
  'falcon',
  'hawk',
  'eagle',
  'raven',
  'wolf',
  'fox',
  'bear',
  'stag',
  'hart',
  'boar',
  'serpent',
  'viper',
  'spider',
  'moth',
  'beetle',
  'storm',
  'thunder',
  'lightning',
  'wind',
  'flame',
  'ember',
  'spark',
  'ash',
  'frost',
  'snow',
  'ice',
  'rain',
  'mist',
  'fog',
  'cloud',
  'sky',
];

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function pickUnique<T>(arr: T[], exclude: T): T {
  let result: T;
  do {
    result = pick(arr);
  } while (result === exclude && arr.length > 1);
  return result;
}

/**
 * Generates a username in <word>-<word> format
 * Examples: dohne-tailor, storm-keeper, iron-smith
 */
export function generateUsername(): string {
  const first = pick(firstWords);
  const second = pickUnique(secondWords, first);
  return `${first}-${second}`;
}

/**
 * Generates a room slug in <word>-<word> format
 * Same format as usernames for consistency
 */
export function generateRoomSlug(): string {
  const first = pick(firstWords);
  const second = pickUnique(secondWords, first);
  return `${first}-${second}`;
}

export function generateUserId(): string {
  return nanoid(12);
}

export function generateRoomId(): string {
  return nanoid(16);
}

export function generateHashSlug(): string {
  const chars = '0123456789abcdef';
  let hash = '';
  for (let i = 0; i < 8; i++) {
    hash += chars[Math.floor(Math.random() * chars.length)];
  }
  return hash;
}

export function isValidSlug(slug: string): boolean {
  return (
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) &&
    slug.length >= 3 &&
    slug.length <= 50
  );
}

export function isValidUUID(id: string): boolean {
  return /^[a-zA-Z0-9_-]{10,}$/.test(id);
}
