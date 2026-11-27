/**
 * Word filter for text people publish to others (ride and Gesuch notes) —
 * App Store guideline 1.2: "a method for filtering objectionable material
 * from being posted". Deliberately small and conservative: it blocks clear
 * insults, sexual vulgarity and slurs, not everyday words. Together with
 * reporting and blocking it is the first line, not the only one.
 *
 * Matching is per word after normalising case, umlauts, common letter
 * substitutions (4→a, 3→e, 1/!→i, 0→o, 5/$→s) and repeated letters, so
 * "A r s c h l 0 c h" style evasions with separators in between are not
 * caught, but "Arschl0ch" and "ARSCHLOOCH" are. Extend the lists as needed.
 */

// Whole words, or the start of a compound ("arschloch…", "wichser…").
const STEMS = [
  // German insults / vulgarities
  'arschloch', 'arschloech', 'arschgeige', 'wichser', 'wixer', 'fotze', 'hurensohn', 'hure', 'schlampe', 'nutte',
  'missgeburt', 'spast', 'spasti', 'mongo', 'bastard', 'drecksau', 'drecksaeue', 'dreckschwein', 'fick', 'ficken',
  'ficker', 'schwanzlutscher', 'pisser', 'vollidiot', 'scheisskerl',
  // English
  'fuck', 'motherfucker', 'cunt', 'bitch', 'whore', 'slut', 'asshole', 'dickhead',
  // slurs (ethnic, homophobic, ableist)
  'nigger', 'neger', 'kanake', 'zigeuner', 'schwuchtel', 'tunte', 'faggot', 'retard',
  // violence
  'abstechen', 'umbringen', 'vergewaltig',
];

function normalise(text: string): string {
  return text
    .toLowerCase()
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .replace(/[4@]/g, 'a').replace(/3/g, 'e').replace(/[1!|]/g, 'i').replace(/0/g, 'o')
    .replace(/[5$]/g, 's').replace(/7/g, 't')
    .replace(/(.)\1{2,}/g, '$1$1'); // "fuuuuck" → "fuuck"
}

const variants = (stem: string) => {
  const n = normalise(stem);
  // also accept the umlaut-free spelling people type on phones ("scheiss" / "scheis")
  return [n, n.replace(/(.)\1/g, '$1')];
};

const PATTERNS = STEMS.flatMap(variants).map(
  (s) => new RegExp(`(^|[^a-z])${s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i')
);

/** The first objectionable stem found, or null. */
export function findObjectionable(text: string | null | undefined): string | null {
  if (!text) return null;
  const n = normalise(text);
  // collapse doubled letters too, so "fuuck" and "fuck" match the same stem
  const candidates = [n, n.replace(/(.)\1/g, '$1')];
  for (const c of candidates) {
    for (const re of PATTERNS) {
      const m = c.match(re);
      if (m) return m[0].replace(/^[^a-z]/, '');
    }
  }
  return null;
}
