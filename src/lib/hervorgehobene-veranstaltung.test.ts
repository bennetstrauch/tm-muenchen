import { describe, it, expect } from 'vitest';
import { showsOnStartseite, ersetzteVeranstaltung, mitGespeicherterVeranstaltung, anmeldeLink } from './hervorgehobene-veranstaltung';
import type { Veranstaltung } from './veranstaltungen';

function ev(id: string, overrides: Partial<Veranstaltung> = {}): Veranstaltung {
  return {
    id, title: `Event ${id}`, subtitle: '', description: '', longDescription: '',
    date: '2099-12-01', time: '19:00', location: '', isOnline: false, onlineLink: '',
    hosts: '', price: '', targetAudience: '', notes: '', reminder1Hours: 0, reminder2Hours: 0,
    registrationOpen: true, visible: true, isPriority: false,
    auchFuerNichtMeditierende: true, aufStartseite: false,
    ...overrides,
  };
}

const TODAY = '2026-12-15';

describe('showsOnStartseite', () => {
  it('requires both the start-page mark and openness to non-meditators', () => {
    expect(showsOnStartseite(ev('a', { aufStartseite: true }))).toBe(true);
    expect(showsOnStartseite(ev('a', { aufStartseite: true, auchFuerNichtMeditierende: false }))).toBe(false);
    expect(showsOnStartseite(ev('a'))).toBe(false);
  });
});

describe('ersetzteVeranstaltung', () => {
  const current = ev('a', { aufStartseite: true });

  it('names the event currently on the start page that the form would replace', () => {
    expect(ersetzteVeranstaltung([current, ev('b')], ev('b', { aufStartseite: true }), TODAY, 'b')).toBe(current);
  });

  it('is undefined when the form is not shown on the start page', () => {
    expect(ersetzteVeranstaltung([current], ev('b'), TODAY, 'b')).toBeUndefined();
  });

  it('does not report the edited event as replacing itself', () => {
    expect(ersetzteVeranstaltung([current], current, TODAY, 'a')).toBeUndefined();
  });

  it('ignores a marked event whose day is already over', () => {
    const past = ev('a', { aufStartseite: true, date: '2026-12-14' });
    expect(ersetzteVeranstaltung([past], ev('b', { aufStartseite: true }), TODAY)).toBeUndefined();
  });
});

describe('mitGespeicherterVeranstaltung', () => {
  it('unmarks every other event when the saved one is shown on the start page', () => {
    const list = [ev('a', { aufStartseite: true }), ev('b')];
    const saved = ev('b', { aufStartseite: true });

    expect(mitGespeicherterVeranstaltung(list, saved)).toEqual([ev('a'), saved]);
  });

  it('appends a newly created event', () => {
    const saved = ev('c', { aufStartseite: true });
    expect(mitGespeicherterVeranstaltung([ev('a', { aufStartseite: true })], saved)).toEqual([ev('a'), saved]);
  });

  it('leaves other events alone when the saved one is not on the start page', () => {
    const list = [ev('a', { aufStartseite: true }), ev('b')];
    const saved = ev('b', { title: 'neu' });

    expect(mitGespeicherterVeranstaltung(list, saved)).toEqual([list[0], saved]);
  });
});

describe('anmeldeLink', () => {
  const ORIGIN = 'https://www.tm-muenchen.de';

  it('points to the landing page while the event is shown there', () => {
    expect(anmeldeLink(ORIGIN, ev('a', { aufStartseite: true, slug: 'winterfest' }), TODAY))
      .toBe('https://www.tm-muenchen.de/?open=winterfest');
  });

  it('points to /events for any other event', () => {
    expect(anmeldeLink(ORIGIN, ev('a', { slug: 'gruppe' }), TODAY))
      .toBe('https://www.tm-muenchen.de/events?open=gruppe');
  });

  it('points to /events once the start-page event is over', () => {
    expect(anmeldeLink(ORIGIN, ev('a', { aufStartseite: true, slug: 'alt', date: '2026-12-14' }), TODAY))
      .toBe('https://www.tm-muenchen.de/events?open=alt');
  });
});
