import type { Veranstaltung } from './veranstaltungen';
import { eventSlug } from './format';

type Markierbar = Pick<Veranstaltung, 'aufStartseite' | 'auchFuerNichtMeditierende'>;

export function showsOnStartseite(v: Markierbar): boolean {
  return v.aufStartseite && v.auchFuerNichtMeditierende;
}

export function ersetzteVeranstaltung(
  events: Veranstaltung[],
  form: Markierbar,
  today: string,
  editingId?: string,
): Veranstaltung | undefined {
  if (!showsOnStartseite(form)) return undefined;
  return events.find(e => e.id !== editingId && showsOnStartseite(e) && e.date >= today);
}

export function mitGespeicherterVeranstaltung(events: Veranstaltung[], saved: Veranstaltung): Veranstaltung[] {
  const list = events.some(e => e.id === saved.id)
    ? events.map(e => (e.id === saved.id ? saved : e))
    : [...events, saved];
  if (!showsOnStartseite(saved)) return list;
  return list.map(e => (e.id !== saved.id && e.aufStartseite ? { ...e, aufStartseite: false } : e));
}

export function anmeldeLink(origin: string, event: Veranstaltung, today: string): string {
  const aufStartseite = showsOnStartseite(event) && event.visible && event.date >= today;
  return `${origin}${aufStartseite ? '/' : '/events'}?open=${eventSlug(event)}`;
}
