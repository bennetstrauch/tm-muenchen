import { describe, it, expect, vi, beforeEach } from 'vitest';
import { getVeranstaltungen, createVeranstaltung, deleteVeranstaltung, appendEventRegistration } from './veranstaltungen';

// Proxy-based Supabase chain mock.
// Any method returns the chain (unlimited depth). insert/eq are intercepted to
// capture their arguments. Awaiting the chain resolves with `result`.
function makeChain(result: unknown, captured: { lastInsert: unknown; eqCalls: [string, unknown][] }): unknown {
  return new Proxy({} as Record<string, unknown>, {
    get(_, key: string) {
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
    },
  });
}

function mockSupabase(data: unknown) {
  const captured = { lastInsert: null as unknown, eqCalls: [] as [string, unknown][] };
  const client = { from: (_: string) => makeChain({ data, error: null }, captured) };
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
      isPriority: false, auchFuerNichtMeditierende: false,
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
