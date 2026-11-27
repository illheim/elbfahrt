import { describe, it, expect } from 'vitest';
import { findObjectionable } from './content-filter';

describe('content filter (guideline 1.2)', () => {
  it('lets everyday notes through', () => {
    for (const ok of [
      'Ich fahre über Hunden, Abholung am Schulweg möglich.',
      'Bitte pünktlich sein, Kindersitz vorhanden.',
      'Treffpunkt Bushaltestelle Rottorf, Rückfahrt gegen 17 Uhr.',
      'Hund darf mit, Gepäck nur klein.',
      'Abfahrt Schützenplatz, Ankunft Bahnhof Lüneburg',
      'Ich habe noch Platz für zwei Taschen.',
      'Sportplatz Drage, nach dem Training',
      'Fahrt nach Winsen zum Arzt',
    ]) {
      expect(findObjectionable(ok)).toBeNull();
    }
  });
  it('catches insults, slurs and simple disguises', () => {
    expect(findObjectionable('Du Arschloch')).not.toBeNull();
    expect(findObjectionable('Keine Arschlöcher bitte')).not.toBeNull();
    expect(findObjectionable('ihr Drecksäue')).not.toBeNull();
    expect(findObjectionable('ARSCHL0CH!!!')).not.toBeNull();
    expect(findObjectionable('fuuuuck off')).not.toBeNull();
    expect(findObjectionable('Hurensohn')).not.toBeNull();
    expect(findObjectionable('keine Schwuchteln')).not.toBeNull();
  });
  it('empty input is fine', () => {
    expect(findObjectionable('')).toBeNull();
    expect(findObjectionable(null)).toBeNull();
  });
});
