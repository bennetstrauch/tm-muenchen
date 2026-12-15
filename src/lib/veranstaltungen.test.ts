import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { getVeranstaltungen, getHervorgehobeneVeranstaltung, createVeranstaltung, updateVeranstaltung, deleteVeranstaltung, appendEventRegistration } from './veranstaltungen';
import type { Veranstaltung } from './veranstaltungen';

// Proxy-based Supabase chain mock.
// Any method returns the chain (unlimited depth). insert/eq are intercepted to
// capture their arguments. Awaiting the chain resolves with `result`.
type Captured = { lastInsert: unknown; eqCalls: [string, unknown][]; calls: [string, ...unknown[]][] };

function makeChain(result: unknown, captured: Captured): unknown {
  return new Proxy({} as Record<string, unknown>, {
    get(_, key: string) {
      if (key !== 'then') {
        const inner = innerGet(key);
        return (...args: unknown[]) => {
          captured.calls.push([key, ...args]);
          return (inner as (...a: unknown[]) => unknown)(...args);
        };
      }
      return innerGet(key);
    },
  });

  function innerGet(key: string): unknown {
    {
      if (key === 'then') return (fn: (v: unknown) => unknown) => Promise.resolve(result).then(fn);
      if (key === 'single') return () => Promise.resolve(result);
      if (key === 'insert') return (data: unknown) => {
        captured.lastInsert = data;
        return makeChain({ data: { id: 'test-uuid', ...(data as object) }, error: null }, captured);
      };
      if (key === 'eq') return (col: string, val: unknown) => {
        captured.eqCalls.push([col, val]);
        return makeChain(result, captured);
      };
      return (..._args: unknown[]) => makeChain(result, captured);
    }
  }
}

function mockSupabase(data: unknown) {
  const captured: Captured = { lastInsert: null, eqCalls: [], calls: [] };
  const client = {
    from: (table: string) => {
      captured.calls.push(['from', table]);
      return makeChain({ data, error: null }, captured);
    },
  };
  return { client, captured };
}

vi.mock('./supabase', () => ({ getSupabase: vi.fn() }));
import { getSupabase } from './supabase';

const DB_ROW = {
  id: 'uuid-1',
  tenant: 'muenchen',
  title: 'Infoabend',
  subtitle: 'sub',
  description: 'desc',
  long_description: 'long',
  date: '2099-12-01',
  time: '19:00',
  location: 'München',
  is_online: false,
  online_link: '',
  hosts: 'Anna',
  price: 'kostenlos',
  target_audience: 'alle',
  notes: '',
  reminder1_hours: 24,
  reminder2_hours: 0,
  registration_open: true,
  visible: true,
  is_priority: false,
  image_url: null,
  auch_fuer_nicht_meditierende: false,
  slug: null,
  vorlage_id: null,
  end_time: null,
  reminder_subject1: null,
  reminder_body1: null,
  reminder_subject2: null,
  reminder_body2: null,
  whatsapp_posted_at: null,
  auf_startseite: false,
};

describe('getVeranstaltungen', () => {
  beforeEach(() => vi.clearAllMocks());

  it('maps snake_case DB row to camelCase Veranstaltung', async () => {
    const { client } = mockSupabase([DB_ROW]);
    vi.mocked(getSupabase).mockReturnValue(client as unknown as ReturnType<typeof getSupabase>);

    const result = await getVeranstaltungen('muenchen');

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      id: 'uuid-1',
      title: 'Infoabend',
      longDescription: 'long',
      isOnline: false,
      registrationOpen: true,
      reminder1Hours: 24,
      auchFuerNichtMeditierende: false,
    });
  });
});

describe('getVeranstaltungen — end of the event day', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ toFake: ['Date'] });
  });
  afterEach(() => vi.useRealTimers());

  it('compares against the Berlin date, not the UTC date', async () => {
    vi.setSystemTime(new Date('2026-12-15T23:30:00Z')); // already 16 Dec in Berlin
    const { client, captured } = mockSupabase([]);
    vi.mocked(getSupabase).mockReturnValue(client as unknown as ReturnType<typeof getSupabase>);

    await getVeranstaltungen('muenchen');

    expect(captured.calls).toContainEqual(['gte', 'date', '2026-12-16']);
  });
});

describe('getHervorgehobeneVeranstaltung', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-15T10:00:00Z'));
  });
  afterEach(() => vi.useRealTimers());

  it('asks for the soonest visible, not-yet-over start-page event open to non-meditators', async () => {
    const { client, captured } = mockSupabase([{ ...DB_ROW, auf_startseite: true, auch_fuer_nicht_meditierende: true }]);
    vi.mocked(getSupabase).mockReturnValue(client as unknown as ReturnType<typeof getSupabase>);

    const event = await getHervorgehobeneVeranstaltung('muenchen');

    expect(event).toMatchObject({ id: 'uuid-1', aufStartseite: true });
    expect(captured.calls).toEqual(expect.arrayContaining([
      ['from', 'veranstaltungen'],
      ['eq', 'tenant', 'muenchen'],
      ['eq', 'auf_startseite', true],
      ['eq', 'auch_fuer_nicht_meditierende', true],
      ['eq', 'visible', true],
      ['gte', 'date', '2026-12-15'],
      ['order', 'date', { ascending: true }],
      ['limit', 1],
    ]));
  });

  it('returns null when no event is shown on the start page', async () => {
    const { client } = mockSupabase([]);
    vi.mocked(getSupabase).mockReturnValue(client as unknown as ReturnType<typeof getSupabase>);

    expect(await getHervorgehobeneVeranstaltung('muenchen')).toBeNull();
  });
});

const NEW_EVENT: Omit<Veranstaltung, 'id'> = {
  title: 'Konzert', subtitle: '', description: '', longDescription: '',
  date: '2099-12-01', time: '19:00', location: 'München', isOnline: false,
  onlineLink: '', hosts: '', price: '', targetAudience: '', notes: '',
  reminder1Hours: 0, reminder2Hours: 0, registrationOpen: true, visible: true,
  isPriority: false, auchFuerNichtMeditierende: true, aufStartseite: true,
};

describe('Hervorgehobene Veranstaltung — at most one per tenant', () => {
  beforeEach(() => vi.clearAllMocks());

  it('clears the previous start-page event before creating a new one', async () => {
    const { client, captured } = mockSupabase(null);
    vi.mocked(getSupabase).mockReturnValue(client as unknown as ReturnType<typeof getSupabase>);

    await createVeranstaltung(NEW_EVENT, 'muenchen');

    const clearAt = captured.calls.findIndex(c => c[0] === 'update' && (c[1] as Record<string, unknown>).auf_startseite === false);
    const insertAt = captured.calls.findIndex(c => c[0] === 'insert');
    expect(clearAt).toBeGreaterThan(-1);
    expect(clearAt).toBeLessThan(insertAt);
    expect(captured.eqCalls).toContainEqual(['tenant', 'muenchen']);
    expect((captured.lastInsert as Record<string, unknown>).auf_startseite).toBe(true);
  });

  it('clears every other event of the tenant, not the one being saved', async () => {
    const { client, captured } = mockSupabase(null);
    vi.mocked(getSupabase).mockReturnValue(client as unknown as ReturnType<typeof getSupabase>);

    await updateVeranstaltung({ ...NEW_EVENT, id: 'ev-b' }, 'muenchen');

    expect(captured.calls).toContainEqual(['update', { auf_startseite: false }]);
    expect(captured.calls).toContainEqual(['neq', 'id', 'ev-b']);
  });

  it('touches no other event when the event is not shown on the start page', async () => {
    const { client, captured } = mockSupabase(null);
    vi.mocked(getSupabase).mockReturnValue(client as unknown as ReturnType<typeof getSupabase>);

    await updateVeranstaltung({ ...NEW_EVENT, id: 'ev-b', aufStartseite: false }, 'muenchen');

    expect(captured.calls).not.toContainEqual(['update', { auf_startseite: false }]);
  });

  it('never stores the start-page flag for an event that is not open to non-meditators', async () => {
    const { client, captured } = mockSupabase(null);
    vi.mocked(getSupabase).mockReturnValue(client as unknown as ReturnType<typeof getSupabase>);

    await createVeranstaltung({ ...NEW_EVENT, auchFuerNichtMeditierende: false }, 'muenchen');

    expect((captured.lastInsert as Record<string, unknown>).auf_startseite).toBe(false);
    expect(captured.calls).not.toContainEqual(['update', { auf_startseite: false }]);
  });
});

describe('createVeranstaltung', () => {
  beforeEach(() => vi.clearAllMocks());

  it('inserts with the correct tenant slug', async () => {
    const { client, captured } = mockSupabase(null);
    vi.mocked(getSupabase).mockReturnValue(client as unknown as ReturnType<typeof getSupabase>);

    await createVeranstaltung({
      title: 'Infoabend', subtitle: '', description: '', longDescription: '',
      date: '2099-12-01', time: '19:00', location: 'München', isOnline: false,
      onlineLink: '', hosts: '', price: '', targetAudience: '', notes: '',
      reminder1Hours: 24, reminder2Hours: 0, registrationOpen: true, visible: true,
      isPriority: false, auchFuerNichtMeditierende: false, aufStartseite: false,
    }, 'muenchen');

    expect((captured.lastInsert as Record<string, unknown>).tenant).toBe('muenchen');
  });
});

// Mock where the insert result (data/error) is configurable, and the inserted
// payload is captured for assertions.
function mockInsert(insertResult: { data: unknown; error: unknown }) {
  const captured = { lastInsert: null as unknown };
  const chain = {
    insert: (data: unknown) => {
      captured.lastInsert = data;
      return { select: () => ({ single: () => Promise.resolve(insertResult) }) };
    },
  };
  const client = { from: (_: string) => chain };
  return { client, captured };
}

describe('appendEventRegistration', () => {
  beforeEach(() => vi.clearAllMocks());

  const REG = {
    eventId: 'e1', eventTitle: 'Infoabend', eventDate: '2099-12-01',
    name: 'Bob', email: 'Bob@Example.com', phone: '', tmLehrer: '', datumErlernen: '',
  };

  it('reports the registration as newly inserted, with its id, on success', async () => {
    const { client } = mockInsert({ data: { id: 'reg-1' }, error: null });
    vi.mocked(getSupabase).mockReturnValue(client as unknown as ReturnType<typeof getSupabase>);

    const result = await appendEventRegistration(REG, 'muenchen');

    expect(result).toEqual({ inserted: true, id: 'reg-1' });
  });

  it('treats a unique-violation (23505) as an existing registration, not an error', async () => {
    const { client } = mockInsert({ data: null, error: { code: '23505', message: 'duplicate key' } });
    vi.mocked(getSupabase).mockReturnValue(client as unknown as ReturnType<typeof getSupabase>);

    const result = await appendEventRegistration(REG, 'muenchen');

    expect(result).toEqual({ inserted: false });
  });

  it('rethrows non-unique-violation database errors', async () => {
    const { client } = mockInsert({ data: null, error: { code: '42P01', message: 'no such table' } });
    vi.mocked(getSupabase).mockReturnValue(client as unknown as ReturnType<typeof getSupabase>);

    await expect(appendEventRegistration(REG, 'muenchen')).rejects.toMatchObject({ code: '42P01' });
  });

  it('normalizes the email to trimmed lowercase before storing', async () => {
    const { client, captured } = mockInsert({ data: { id: 'reg-1' }, error: null });
    vi.mocked(getSupabase).mockReturnValue(client as unknown as ReturnType<typeof getSupabase>);

    await appendEventRegistration({ ...REG, email: '  Bob@Example.COM ' }, 'muenchen');

    expect((captured.lastInsert as Record<string, unknown>).email).toBe('bob@example.com');
  });
});

describe('deleteVeranstaltung', () => {
  beforeEach(() => vi.clearAllMocks());

  it('scopes the delete to both id and tenant', async () => {
    const { client, captured } = mockSupabase(null);
    vi.mocked(getSupabase).mockReturnValue(client as unknown as ReturnType<typeof getSupabase>);

    await deleteVeranstaltung('uuid-1', 'muenchen');

    expect(captured.eqCalls).toContainEqual(['id', 'uuid-1']);
    expect(captured.eqCalls).toContainEqual(['tenant', 'muenchen']);
  });
});
