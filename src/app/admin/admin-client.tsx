'use client';

import { useState, useMemo, useRef, Fragment } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import type { Registration } from '@/lib/sheets';
import type { Veranstaltung, EventRegistrationRecord } from '@/lib/veranstaltungen';
import type { Vorlage } from '@/lib/vorlagen';
import type { EmailAction } from '@/lib/email-actions';
import { todayInBerlin } from '@/lib/format';
import { showsOnStartseite, ersetzteVeranstaltung, mitGespeicherterVeranstaltung, anmeldeLink } from '@/lib/hervorgehobene-veranstaltung';
import { generateWhatsAppText, buildWhatsappUrl } from '@/lib/whatsapp';
import InfoRegistrationsTable from './registrations-table';
import AnmeldungenTab from './anmeldungen-tab';
import { buildAnmeldungenView } from '@/lib/anmeldungen-groups';
import EmailActionsTab from './email-tab';
import RescheduleNotifyPanel from './reschedule-notify-panel';
import LehrerTab from './lehrer-tab';
import EinstellungenTab from './einstellungen-tab';
import TexteTab from './texte-tab';
import { INPUT_CLS } from '@/lib/admin-styles';

type Tab = 'info-anmeldungen' | 'veranstaltungen' | 'anmeldungen' | 'vorlagen' | 'emails' | 'lehrer' | 'einstellungen' | 'texte';

type Mode =
  | { view: 'list' }
  | { view: 'new'; initialVorlage?: Vorlage }
  | { view: 'edit'; event: Veranstaltung };

type PendingReschedule =
  | { kind: 'update'; id: string; form: Omit<Veranstaltung, 'id'> }
  | { kind: 'update-vorlage'; id: string; form: Omit<Veranstaltung, 'id'>; vorlageId: string };

type VorlagePhase =
  | { kind: 'none' }
  | { kind: 'just-saved-new'; id: string }
  | { kind: 'just-updated'; id: string }
  | { kind: 'linked-clean'; id: string }
  | { kind: 'linked-dirty'; id: string }

const EMPTY_FORM: Omit<Veranstaltung, 'id'> = {
  title: '',
  subtitle: '',
  description: '',
  longDescription: '',
  date: '',
  time: '',
  location: '',
  isOnline: false,
  onlineLink: '',
  hosts: '',
  price: '',
  targetAudience: '',
  notes: '',
  endTime: '',
  reminder1Hours: 24,
  reminder2Hours: 0,
  reminderSubject1: '',
  reminderBody1: '',
  reminderSubject2: '',
  reminderBody2: '',
  registrationOpen: true,
  visible: true,
  isPriority: false,
  imageUrl: '',
  auchFuerNichtMeditierende: false,
  aufStartseite: false,
  slug: '',
};

const VALID_TABS: Tab[] = ['info-anmeldungen', 'veranstaltungen', 'anmeldungen', 'vorlagen', 'emails', 'lehrer', 'einstellungen', 'texte'];

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="block text-xs font-medium text-gray-500 mb-1">{label}</label>
      {children}
    </div>
  );
}

// ─── ImagePicker ──────────────────────────────────────────────────────────────

function ImagePicker({
  value,
  onChange,
  events,
}: {
  value: string;
  onChange: (url: string) => void;
  events: Veranstaltung[];
}) {
  const [showPanel, setShowPanel] = useState(false);
  const [library, setLibrary] = useState<string[]>([]);
  const [loadingLibrary, setLoadingLibrary] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [deletingUrl, setDeletingUrl] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  async function openPanel() {
    setShowPanel(true);
    setLoadingLibrary(true);
    try {
      const res = await fetch('/api/admin/images');
      const data = await res.json();
      setLibrary(data.urls ?? []);
    } finally {
      setLoadingLibrary(false);
    }
  }

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setUploadError('');
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/admin/images/upload', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      onChange(data.url);
      setLibrary(prev => [data.url, ...prev]);
      setShowPanel(false);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Upload fehlgeschlagen.');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  async function handleConfirmDelete() {
    if (!deletingUrl) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/admin/images?url=${encodeURIComponent(deletingUrl)}`, { method: 'DELETE' });
      if (!res.ok) throw new Error();
      setLibrary(prev => prev.filter(u => u !== deletingUrl));
      if (value === deletingUrl) onChange('');
      setDeletingUrl(null);
    } finally {
      setDeleting(false);
    }
  }

  const affectedByDelete = deletingUrl
    ? events.filter(e => e.imageUrl === deletingUrl).map(e => e.title)
    : null;

  return (
    <div>
      {value ? (
        <div className="flex items-start gap-3">
          <div className="relative w-28 h-18 overflow-hidden rounded border border-gray-200 flex-shrink-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={value} alt="" className="w-full h-full object-cover" />
          </div>
          <div className="flex flex-col gap-1.5 pt-1">
            <button type="button" onClick={openPanel}
              className="text-xs text-[#BCA075] hover:underline text-left">
              Bild ändern
            </button>
            <button type="button" onClick={() => onChange('')}
              className="text-xs text-gray-400 hover:text-red-500 text-left">
              Entfernen
            </button>
          </div>
        </div>
      ) : (
        <button type="button" onClick={openPanel}
          className="text-sm text-[#BCA075] hover:underline flex items-center gap-1">
          + Bild auswählen
        </button>
      )}

      {showPanel && (
        <div className="mt-2 border border-gray-200 rounded-lg p-3 bg-white shadow-sm">
          <p className="text-xs font-medium text-gray-500 mb-2">Hochladen</p>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleUpload}
            disabled={uploading}
            className="text-xs text-gray-600 file:mr-2 file:text-xs file:border-0 file:bg-gray-100 file:px-2 file:py-1 file:rounded file:cursor-pointer"
          />
          {uploading && <p className="text-xs text-gray-400 mt-1">Wird hochgeladen…</p>}
          {uploadError && <p className="text-xs text-red-500 mt-1">{uploadError}</p>}

          {loadingLibrary ? (
            <p className="text-xs text-gray-400 mt-3">Bibliothek wird geladen…</p>
          ) : library.length > 0 ? (
            <>
              <p className="text-xs font-medium text-gray-500 mt-3 mb-2">Bibliothek</p>
              <div className="grid grid-cols-5 gap-1.5 max-h-44 overflow-y-auto">
                {library.map(url => (
                  <div key={url} className="relative group">
                    <button type="button"
                      onClick={() => { onChange(url); setShowPanel(false); }}
                      className={`w-full relative overflow-hidden rounded border-2 aspect-square transition-colors ${value === url ? 'border-[#BCA075]' : 'border-transparent hover:border-gray-300'}`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={url} alt="" className="w-full h-full object-cover" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeletingUrl(url)}
                      className="absolute top-0.5 right-0.5 w-5 h-5 flex items-center justify-center rounded-full bg-white/80 text-gray-400 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-opacity text-xs leading-none"
                      title="Aus Bibliothek löschen"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
              {deletingUrl && (
                <div className="mt-2 text-xs border border-red-100 bg-red-50 rounded p-2">
                  <p className="font-medium text-gray-800">Aus Bibliothek löschen?</p>
                  {affectedByDelete && affectedByDelete.length > 0 && (
                    <p className="mt-0.5 text-amber-700">Verwendet in: {affectedByDelete.join(', ')}</p>
                  )}
                  <div className="flex gap-3 mt-1.5">
                    <button type="button" onClick={handleConfirmDelete} disabled={deleting}
                      className="text-red-500 hover:underline disabled:opacity-50">
                      {deleting ? 'Wird gelöscht…' : 'Ja, löschen'}
                    </button>
                    <button type="button" onClick={() => setDeletingUrl(null)}
                      className="text-gray-400 hover:text-gray-600">
                      Abbrechen
                    </button>
                  </div>
                </div>
              )}
            </>
          ) : null}

          <button type="button" onClick={() => setShowPanel(false)}
            className="mt-3 text-xs text-gray-400 hover:text-gray-600">
            Abbrechen
          </button>
        </div>
      )}
    </div>
  );
}

const TEXTAREA_CLS = `${INPUT_CLS} resize-y min-h-[70px]`;
const CHECK_CLS = 'h-4 w-4 accent-[#BCA075]';

function timeToMinutes(t: string): number {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + (m || 0);
}

function findConflicts(
  date: string,
  time: string,
  allEvents: Veranstaltung[],
  editingId?: string,
): Veranstaltung[] {
  if (!date) return [];
  return allEvents.filter(e => {
    if (e.id === editingId) return false;
    if (e.date !== date) return false;
    if (time && e.time) return Math.abs(timeToMinutes(time) - timeToMinutes(e.time)) < 180;
    return true;
  });
}

// ─── TimeSelect ──────────────────────────────────────────────────────────────

const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
const MINUTES = ['00', '05', '10', '15', '20', '25', '30', '35', '40', '45', '50', '55'];
const SEL_CLS = 'flex-1 border border-gray-200 rounded px-3 py-2 text-sm text-gray-800 focus:outline-none focus:border-[#BCA075] bg-white';

function TimeSelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const parts = value ? value.split(':') : [];
  const hh = parts[0] || '';
  const mm = parts[1] || '';

  function update(newHh: string, newMm: string) {
    onChange(newHh && newMm ? `${newHh}:${newMm}` : '');
  }

  return (
    <div className="flex items-center gap-2">
      <select className={SEL_CLS} value={hh} onChange={e => update(e.target.value, mm || '00')}>
        <option value="">HH</option>
        {HOURS.map(h => <option key={h} value={h}>{h}</option>)}
      </select>
      <span className="text-gray-400 font-medium select-none">:</span>
      <select className={SEL_CLS} value={mm} onChange={e => update(hh, e.target.value)}>
        <option value="">MM</option>
        {MINUTES.map(m => <option key={m} value={m}>{m}</option>)}
      </select>
    </div>
  );
}

// ─── EventFormFields (shared between EventForm and VorlagenTab) ───────────────

function EventFormFields({
  form,
  onChange,
  events,
  showDate,
  titleRequired,
  conflicts,
  startseite,
}: {
  form: Omit<Veranstaltung, 'id'>;
  onChange: <K extends keyof Omit<Veranstaltung, 'id'>>(key: K, value: Omit<Veranstaltung, 'id'>[K]) => void;
  events: Veranstaltung[];
  showDate?: boolean;
  titleRequired?: boolean;
  conflicts?: Veranstaltung[];
  startseite?: { ersetzt?: Veranstaltung };
}) {
  return (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
        <Field label={titleRequired ? 'Titel *' : 'Titel'}>
          <input className={INPUT_CLS} value={form.title} onChange={e => onChange('title', e.target.value)} />
        </Field>
        <Field label="Untertitel">
          <input className={INPUT_CLS} value={form.subtitle} onChange={e => onChange('subtitle', e.target.value)} />
        </Field>
        {showDate && (
          <Field label="Datum * (YYYY-MM-DD)">
            <input type="date" className={INPUT_CLS} value={form.date} onChange={e => onChange('date', e.target.value)} />
          </Field>
        )}
        <Field label="Newsletter-Link-Schlüsselwort (optional)">
          <input
            className={INPUT_CLS}
            value={form.slug ?? ''}
            onChange={e => onChange('slug', e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))}
            />
        </Field>
      </div>

      {conflicts && conflicts.length > 0 && (
        <div className="mb-4 flex gap-2.5 rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <span className="mt-0.5 shrink-0">⚠️</span>
          <div>
            <p className="font-medium mb-1">
              {conflicts.length === 1 ? 'Ein anderer Termin' : `${conflicts.length} andere Termine`} in diesem Zeitraum:
            </p>
            <ul className="list-disc list-inside space-y-0.5 text-amber-700">
              {conflicts.map(c => (
                <li key={c.id}>{c.title}{c.time ? ` · ${c.time} Uhr` : ''}</li>
              ))}
            </ul>
            <p className="mt-1.5 text-amber-600 text-xs">Du kannst trotzdem speichern.</p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
        <Field label="Uhrzeit *">
          <TimeSelect value={form.time} onChange={v => onChange('time', v)} />
        </Field>
        <Field label="Ende ca. (optional)">
          <TimeSelect value={form.endTime ?? ''} onChange={v => onChange('endTime', v || undefined)} />
        </Field>
        <Field label="Ort">
          <input
            className={INPUT_CLS}
            value={form.location}
            onChange={e => onChange('location', e.target.value)}
            list="location-suggestions"
          />
          <datalist id="location-suggestions">
            <option value="Guldeinstr. 47, 80339 München" />
            <option value="Schwabing, Bonner Platz 1, 80803 München" />
          </datalist>
        </Field>
        <Field label="Leiter">
          <input className={INPUT_CLS} value={form.hosts} onChange={e => onChange('hosts', e.target.value)} />
        </Field>
        <Field label="Preis (optional)">
          <input className={INPUT_CLS} value={form.price} onChange={e => onChange('price', e.target.value)} />
        </Field>
        <Field label="Zielgruppe (optional)">
          <input className={INPUT_CLS} value={form.targetAudience} onChange={e => onChange('targetAudience', e.target.value)} />
        </Field>
        <Field label="Erinnerung 1 (Stunden vorher)">
          <input type="number" min="0" className={INPUT_CLS} value={form.reminder1Hours} onChange={e => onChange('reminder1Hours', parseInt(e.target.value) || 24)} />
        </Field>
        <Field label="Erinnerung 2 (Stunden vorher, 0 = keine)">
          <input type="number" min="0" className={INPUT_CLS} value={form.reminder2Hours} onChange={e => onChange('reminder2Hours', parseInt(e.target.value) || 0)} />
        </Field>
      </div>

      {(form.reminder1Hours > 0 || form.reminder2Hours > 0) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
          {form.reminder1Hours > 0 && (
            <>
              <Field label="Betreff Erinnerung 1 (optional)">
                <input className={INPUT_CLS} value={form.reminderSubject1 ?? ''} onChange={e => onChange('reminderSubject1', e.target.value)} placeholder="Erinnerung: Veranstaltung – Datum" />
              </Field>
              <Field label="Text Erinnerung 1 (optional)">
                <textarea className={TEXTAREA_CLS} value={form.reminderBody1 ?? ''} onChange={e => onChange('reminderBody1', e.target.value)} placeholder="Standardtext wird verwendet, wenn leer." />
              </Field>
            </>
          )}
          {form.reminder2Hours > 0 && (
            <>
              <Field label="Betreff Erinnerung 2 (optional)">
                <input className={INPUT_CLS} value={form.reminderSubject2 ?? ''} onChange={e => onChange('reminderSubject2', e.target.value)} placeholder="Erinnerung: Veranstaltung – Datum" />
              </Field>
              <Field label="Text Erinnerung 2 (optional)">
                <textarea className={TEXTAREA_CLS} value={form.reminderBody2 ?? ''} onChange={e => onChange('reminderBody2', e.target.value)} placeholder="Standardtext wird verwendet, wenn leer." />
              </Field>
            </>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
        <Field label="Online-Link (optional)">
          <input className={INPUT_CLS} value={form.onlineLink} onChange={e => onChange('onlineLink', e.target.value)} />
        </Field>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
        <Field label="Kurzbeschreibung">
          <textarea className={TEXTAREA_CLS} value={form.description} onChange={e => onChange('description', e.target.value)} />
        </Field>
        <Field label="Hinweise (optional)">
          <textarea className={TEXTAREA_CLS} value={form.notes} onChange={e => onChange('notes', e.target.value)} />
        </Field>
        <Field label="Ausführliche Beschreibung (optional)">
          <textarea className={TEXTAREA_CLS} value={form.longDescription} onChange={e => onChange('longDescription', e.target.value)} />
        </Field>
      </div>

      <div className="mb-4">
        <Field label="Bild">
          <ImagePicker value={form.imageUrl ?? ''} onChange={url => onChange('imageUrl', url)} events={events} />
        </Field>
      </div>

      <div className="flex flex-wrap gap-6">
        <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
          <input type="checkbox" className={CHECK_CLS} checked={form.isOnline} onChange={e => onChange('isOnline', e.target.checked)} />
          Online
        </label>
        <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
          <input type="checkbox" className={CHECK_CLS} checked={form.registrationOpen} onChange={e => onChange('registrationOpen', e.target.checked)} />
          Anmeldung möglich
        </label>
        <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
          <input type="checkbox" className={CHECK_CLS} checked={form.visible} onChange={e => onChange('visible', e.target.checked)} />
          Sichtbar auf Website
        </label>
        <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
          <input type="checkbox" className={CHECK_CLS} checked={form.isPriority} onChange={e => onChange('isPriority', e.target.checked)} />
          Priorität (oben anzeigen)
        </label>
        <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
          <input type="checkbox" className={CHECK_CLS} checked={form.auchFuerNichtMeditierende} onChange={e => onChange('auchFuerNichtMeditierende', e.target.checked)} />
          Auch für Nicht-Meditierende
        </label>
        {startseite && (
          <label className={`flex items-center gap-2 text-sm text-gray-700 ${form.auchFuerNichtMeditierende ? 'cursor-pointer' : 'opacity-50'}`}>
            <input
              type="checkbox"
              className={CHECK_CLS}
              checked={showsOnStartseite(form)}
              disabled={!form.auchFuerNichtMeditierende}
              onChange={e => onChange('aufStartseite', e.target.checked)}
            />
            Auf Startseite anzeigen
          </label>
        )}
      </div>
      {startseite?.ersetzt && (
        <p className="mt-2 text-xs text-amber-700">Ersetzt: {startseite.ersetzt.title}</p>
      )}
    </>
  );
}

// ─── EventForm ───────────────────────────────────────────────────────────────

function EventForm({
  initial,
  onSave,
  onCancel,
  isSaving,
  allEvents,
  editingId,
  vorlagen,
  onSaveAsVorlage,
  onUpdateVorlage,
  onSaveAndUpdateVorlage,
}: {
  initial: Omit<Veranstaltung, 'id'>;
  onSave: (v: Omit<Veranstaltung, 'id'>) => void;
  onCancel: () => void;
  isSaving: boolean;
  allEvents: Veranstaltung[];
  editingId?: string;
  vorlagen: Vorlage[];
  onSaveAsVorlage: (v: Omit<Vorlage, 'id'>) => Promise<Vorlage>;
  onUpdateVorlage: (id: string, data: Omit<Veranstaltung, 'id'>) => Promise<void>;
  onSaveAndUpdateVorlage?: (form: Omit<Veranstaltung, 'id'>, vorlageId: string) => void;
}) {
  const [form, setFormState] = useState<Omit<Veranstaltung, 'id'>>(initial);
  const [vorlagePhase, setVorlagePhase] = useState<VorlagePhase>(() => {
    if (!initial.vorlageId) return { kind: 'none' };
    const linked = vorlagen.find(v => v.id === initial.vorlageId);
    return linked ? { kind: 'linked-clean', id: initial.vorlageId } : { kind: 'none' };
  });
  const [savingVorlage, setSavingVorlage] = useState(false);
  const [showVorlagenPanel, setShowVorlagenPanel] = useState(false);
  const [expandedVorlageId, setExpandedVorlageId] = useState<string | null>(null);

  function set<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setFormState(prev => ({ ...prev, [key]: value }));
    if (key === 'aufStartseite') return;
    setVorlagePhase(prev => {
      if (prev.kind === 'none') return prev;
      if (prev.kind === 'linked-dirty') return prev;
      return { kind: 'linked-dirty', id: prev.id };
    });
  }

  const conflicts = useMemo(
    () => findConflicts(form.date, form.time, allEvents, editingId),
    [form.date, form.time, allEvents, editingId],
  );

  async function handleSaveAsNewVorlage() {
    setSavingVorlage(true);
    try {
      const saved = await onSaveAsVorlage({ ...form, name: form.title || 'Vorlage' });
      setVorlagePhase({ kind: 'just-saved-new', id: saved.id });
      setFormState(prev => ({ ...prev, vorlageId: saved.id }));
    } finally {
      setSavingVorlage(false);
    }
  }

  async function handleUpdateVorlage() {
    if (vorlagePhase.kind !== 'linked-dirty') return;
    const id = vorlagePhase.id;
    setSavingVorlage(true);
    try {
      await onUpdateVorlage(id, form);
      setVorlagePhase({ kind: 'just-updated', id });
    } finally {
      setSavingVorlage(false);
    }
  }

  function handleLoadVorlage(v: Vorlage) {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { id, name, ...data } = v;
    setFormState({ ...data, date: '', vorlageId: id });
    setVorlagePhase({ kind: 'linked-clean', id });
    setShowVorlagenPanel(false);
    setExpandedVorlageId(null);
  }

  const linkedVorlageId =
    vorlagePhase.kind === 'linked-clean' || vorlagePhase.kind === 'linked-dirty'
      ? vorlagePhase.id
      : null;

  const btnBase = 'px-4 py-2 rounded text-sm font-medium transition-colors disabled:cursor-not-allowed';
  const btnGold = `${btnBase} bg-[#BCA075] text-white hover:bg-[#a88d65] disabled:opacity-40`;
  const btnGreen = `${btnBase} bg-green-600 text-white opacity-90`;
  const btnDisabled = `${btnBase} border border-gray-200 text-gray-400 opacity-60`;

  function renderVorlageButtons() {
    const phase = vorlagePhase;

    if (phase.kind === 'none') {
      return (
        <button
          className={btnGold}
          onClick={handleSaveAsNewVorlage}
          disabled={savingVorlage || !form.title}
        >
          {savingVorlage ? 'Speichern…' : 'Als Vorlage speichern'}
        </button>
      );
    }

    if (phase.kind === 'just-saved-new') {
      return <button className={btnGreen} disabled>Vorlage gespeichert ✓</button>;
    }

    if (phase.kind === 'just-updated') {
      return (
        <>
          <button className={btnDisabled} disabled>Als neue Vorlage speichern</button>
          <button className={btnGreen} disabled>Vorlage aktualisiert ✓</button>
        </>
      );
    }

    if (phase.kind === 'linked-clean') {
      return (
        <>
          <button className={btnDisabled} disabled>Als neue Vorlage speichern</button>
          <button className={btnDisabled} disabled>Vorlage aktualisieren</button>
        </>
      );
    }

    return (
      <>
        <button
          className={btnGold}
          onClick={handleSaveAsNewVorlage}
          disabled={savingVorlage || !form.title}
        >
          {savingVorlage ? 'Speichern…' : 'Als neue Vorlage speichern'}
        </button>
        <button
          className={btnGold}
          onClick={handleUpdateVorlage}
          disabled={savingVorlage}
        >
          {savingVorlage ? 'Aktualisieren…' : 'Vorlage aktualisieren'}
        </button>
      </>
    );
  }

  return (
    <div className="space-y-4">
      {!editingId && vorlagen.length > 0 && (
        <div>
          <button
            onClick={() => setShowVorlagenPanel(p => !p)}
            className="text-sm text-[#BCA075] hover:underline flex items-center gap-1"
          >
            Vorlage verwenden {showVorlagenPanel ? '▲' : '▼'}
          </button>
          {showVorlagenPanel && (
            <div className="mt-2 border border-gray-200 rounded-lg overflow-hidden bg-white divide-y divide-gray-100">
              {vorlagen.map(v => (
                <div key={v.id} className="px-4 py-3">
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-sm font-medium text-gray-800">{v.name}</span>
                    <button
                      onClick={() => handleLoadVorlage(v)}
                      className="shrink-0 px-3 py-1 bg-[#BCA075] text-white text-xs rounded hover:bg-[#a88d65]"
                    >
                      Verwenden
                    </button>
                  </div>
                  <button
                    onClick={() => setExpandedVorlageId(expandedVorlageId === v.id ? null : v.id)}
                    className="text-xs text-gray-400 hover:text-gray-600 mt-1"
                  >
                    {expandedVorlageId === v.id ? 'Details schließen ▲' : 'Mehr Details ▼'}
                  </button>
                  {expandedVorlageId === v.id && (
                    <div className="mt-2 text-xs text-gray-600 space-y-1">
                      {v.hosts && <p><span className="text-gray-400 w-20 inline-block">Leiter:</span>{v.hosts}</p>}
                      {v.location && <p><span className="text-gray-400 w-20 inline-block">Ort:</span>{v.location}</p>}
                      {v.time && <p><span className="text-gray-400 w-20 inline-block">Uhrzeit:</span>{v.time} Uhr</p>}
                      {v.description && <p><span className="text-gray-400 w-20 inline-block">Beschreibung:</span>{v.description}</p>}
                      {v.price && <p><span className="text-gray-400 w-20 inline-block">Preis:</span>{v.price}</p>}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="bg-white rounded-lg border border-gray-200 p-6">
        <EventFormFields
          form={form}
          onChange={set}
          events={allEvents}
          showDate
          titleRequired
          conflicts={conflicts}
          startseite={{ ersetzt: ersetzteVeranstaltung(allEvents, form, todayInBerlin(), editingId) }}
        />

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <button
            onClick={() => onSave(form)}
            disabled={isSaving || !form.title || !form.date}
            className="px-5 py-2 bg-[#BCA075] text-white rounded text-sm font-medium hover:bg-[#a88d65] disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isSaving ? 'Speichern…' : editingId ? 'Speichern' : 'Event hinzufügen'}
          </button>
          {editingId && onSaveAndUpdateVorlage && linkedVorlageId && (
              <button
                onClick={() => onSaveAndUpdateVorlage(form, linkedVorlageId)}
                disabled={isSaving || !form.title || !form.date}
                className="px-5 py-2 bg-[#3D5573] text-white rounded text-sm font-medium hover:bg-[#1A3352] disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isSaving ? 'Speichern…' : 'Speichern + Vorlage aktualisieren'}
              </button>
          )}
          <button
            onClick={onCancel}
            className="px-5 py-2 border border-gray-200 rounded text-sm text-gray-600 hover:bg-gray-50"
          >
            Abbrechen
          </button>
          <span className="text-gray-200 select-none hidden sm:inline">|</span>
          <div className="flex flex-wrap gap-2">
            {renderVorlageButtons()}
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── VorlagenTab ──────────────────────────────────────────────────────────────

function VorlagenTab({
  vorlagen,
  onUpdate,
  onDelete,
  onCreateFromVorlage,
  events,
}: {
  vorlagen: Vorlage[];
  onUpdate: (v: Vorlage) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onCreateFromVorlage: (v: Vorlage) => void;
  events: Veranstaltung[];
}) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<Vorlage | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  function startEdit(v: Vorlage) {
    setEditingId(v.id);
    setEditForm({ ...v });
    setConfirmDelete(null);
  }

  function cancelEdit() {
    setEditingId(null);
    setEditForm(null);
  }

  function setField<K extends keyof Vorlage>(key: K, value: Vorlage[K]) {
    setEditForm(prev => prev ? { ...prev, [key]: value } : null);
  }

  async function handleSave() {
    if (!editForm) return;
    setSaving(true);
    setError('');
    try {
      await onUpdate(editForm);
      setEditingId(null);
      setEditForm(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Fehler');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    setError('');
    try {
      await onDelete(id);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Fehler beim Löschen');
    } finally {
      setConfirmDelete(null);
    }
  }

  if (vorlagen.length === 0) {
    return (
      <p className="text-gray-400 text-sm py-8 text-center">
        Noch keine Vorlagen. Erstelle eine beim Anlegen einer neuen Veranstaltung.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      {error && (
        <p className="text-sm text-red-500 bg-red-50 px-4 py-2 rounded">{error}</p>
      )}
      {vorlagen.map(v => (
        <div key={v.id} className="bg-white rounded-lg border border-gray-200 overflow-hidden">
          {editingId === v.id && editForm ? (
            <div className="p-6 space-y-4">
              <Field label="Vorlagenname">
                <input
                  className={INPUT_CLS}
                  value={editForm.name}
                  onChange={e => setField('name', e.target.value)}
                  placeholder="z.B. Gruppenmeditation Montag"
                />
              </Field>
              <EventFormFields
                form={editForm}
                onChange={(key, value) => setField(key, value as Vorlage[typeof key])}
                events={events}
              />
              <div className="flex gap-3">
                <button
                  onClick={handleSave}
                  disabled={saving || !editForm.name}
                  className="px-5 py-2 bg-[#BCA075] text-white rounded text-sm font-medium hover:bg-[#a88d65] disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {saving ? 'Speichern…' : 'Vorlage speichern'}
                </button>
                <button
                  onClick={cancelEdit}
                  className="px-5 py-2 border border-gray-200 rounded text-sm text-gray-600 hover:bg-gray-50"
                >
                  Abbrechen
                </button>
              </div>
            </div>
          ) : (
            <div className="px-6 py-4 flex items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="font-medium text-gray-800 truncate">{v.name}</p>
                {v.name !== v.title && (
                  <p className="text-xs text-gray-400 mt-0.5 truncate">{v.title}</p>
                )}
                <p className="text-xs text-gray-500 mt-1">
                  {[v.hosts, v.location, v.time ? `${v.time} Uhr` : ''].filter(Boolean).join(' · ')}
                </p>
              </div>
              <div className="shrink-0 flex items-center gap-3 text-xs whitespace-nowrap">
                <button onClick={() => onCreateFromVorlage(v)} className="text-[#BCA075] hover:underline">
                  Event erstellen
                </button>
                <button onClick={() => startEdit(v)} className="text-gray-500 hover:underline">
                  Bearbeiten
                </button>
                {confirmDelete === v.id ? (
                  <>
                    <span className="text-gray-500">Sicher?</span>
                    <button onClick={() => handleDelete(v.id)} className="text-red-500 hover:underline">Ja, löschen</button>
                    <button onClick={() => setConfirmDelete(null)} className="text-gray-400 hover:underline">Abbrechen</button>
                  </>
                ) : (
                  <button onClick={() => setConfirmDelete(v.id)} className="text-gray-400 hover:text-red-500">Löschen</button>
                )}
              </div>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

// ─── EventStatusBadges ───────────────────────────────────────────────────────

function EventStatusBadges({ event }: { event: Veranstaltung }) {
  return (
    <div className="flex flex-wrap gap-1">
      {event.visible
        ? <span className="px-2 py-0.5 rounded-full text-xs bg-green-50 text-green-600">Sichtbar</span>
        : <span className="px-2 py-0.5 rounded-full text-xs bg-gray-100 text-gray-500">Versteckt</span>
      }
      {event.registrationOpen
        ? <span className="px-2 py-0.5 rounded-full text-xs bg-blue-50 text-blue-600">Anm. offen</span>
        : <span className="px-2 py-0.5 rounded-full text-xs bg-gray-100 text-gray-500">Anm. geschl.</span>
      }
    </div>
  );
}

// ─── WaPanel ─────────────────────────────────────────────────────────────────

type WaPanelProps = {
  event: Veranstaltung;
  hostname: string;
  greeting: string;     setGreeting:     (v: string) => void;
  freetext: string;     setFreetext:     (v: string) => void;
  signoff: string;      setSignoff:      (v: string) => void;
  showDesc: boolean;    setShowDesc:     (v: boolean) => void;
  showSignupLink: boolean; setShowSignupLink: (v: boolean) => void;
  marking: boolean;
  emailSending: boolean;
  emailResult: { ok: boolean; msg: string } | null;
  onWhatsappOpen: () => void;
  onEmailSend: () => void;
  onClose: () => void;
};

function WaPanel({
  event, hostname, greeting, setGreeting, freetext, setFreetext,
  signoff, setSignoff, showDesc, setShowDesc, showSignupLink, setShowSignupLink,
  marking, emailSending, emailResult,
  onWhatsappOpen, onEmailSend, onClose,
}: WaPanelProps) {
  const [copied, setCopied] = useState(false);

  const preview = generateWhatsAppText(event, {
    greeting: greeting || undefined,
    description: showDesc ? (event.description || undefined) : undefined,
    freetext: freetext || undefined,
    signoff: signoff || 'Liebe Grüße',
    showSignupLink,
  }, hostname);

  function handleCopy() {
    navigator.clipboard.writeText(preview).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }
  return (
    <div className="bg-green-50 border border-green-200 rounded-lg p-4 mt-2 space-y-3 relative">
      <button
        onClick={onClose}
        className="absolute top-3 right-3 text-gray-400 hover:text-gray-600 transition-colors"
        aria-label="Schließen"
      >
        <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
          <path d="M1 1L13 13M13 1L1 13" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
        </svg>
      </button>
      <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">WhatsApp-Post</p>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-xs text-gray-400 mb-1">Begrüßung (optional)</label>
          <input
            type="text"
            value={greeting}
            onChange={e => setGreeting(e.target.value)}
            placeholder="z. B. Liebe Meditierende,"
            className="w-full text-xs border border-gray-200 rounded px-2.5 py-1.5 focus:outline-none focus:border-green-400"
          />
        </div>
        <div>
          <label className="block text-xs text-gray-400 mb-1">Grußformel</label>
          <input
            type="text"
            value={signoff}
            onChange={e => setSignoff(e.target.value)}
            className="w-full text-xs border border-gray-200 rounded px-2.5 py-1.5 focus:outline-none focus:border-green-400"
          />
        </div>
      </div>

      <div className="flex items-center gap-4 flex-wrap">
        <label className={`flex items-center gap-2 select-none ${event.registrationOpen ? 'cursor-pointer' : 'opacity-40 cursor-not-allowed'}`}>
          <input
            type="checkbox"
            checked={showSignupLink && event.registrationOpen}
            disabled={!event.registrationOpen}
            onChange={e => setShowSignupLink(e.target.checked)}
            className="h-3.5 w-3.5 rounded border-gray-300 accent-green-600 cursor-pointer disabled:cursor-not-allowed"
          />
          <span className="text-xs text-gray-500">Anmeldelink anzeigen</span>
        </label>
        {event.description && (
          <label className="flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showDesc}
              onChange={e => setShowDesc(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-gray-300 accent-green-600 cursor-pointer"
            />
            <span className="text-xs text-gray-500">Kurzbeschreibung einfügen</span>
          </label>
        )}
      </div>

      <div>
        <label className="block text-xs text-gray-400 mb-1">Freitext-Zusatz (optional)</label>
        <input
          type="text"
          value={freetext}
          onChange={e => setFreetext(e.target.value)}
          placeholder="z. B. Bringt gerne Freunde mit!"
          className="w-full text-xs border border-gray-200 rounded px-2.5 py-1.5 focus:outline-none focus:border-green-400"
        />
      </div>

      <div>
        <div className="flex items-center justify-between mb-1">
          <label className="text-xs text-gray-400">Vorschau</label>
          <button
            type="button"
            onClick={handleCopy}
            className="text-xs text-gray-400 hover:text-gray-600 transition-colors"
          >
            {copied ? '✓ Kopiert' : 'Text kopieren'}
          </button>
        </div>
        <pre className="text-xs text-gray-700 bg-white border border-gray-100 rounded p-3 whitespace-pre-wrap leading-relaxed" style={{ fontFamily: '"Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", ui-sans-serif, system-ui, sans-serif' }}>
          {preview}
        </pre>
      </div>

      <div className="flex items-center gap-3 flex-wrap">
        <button
          onClick={onWhatsappOpen}
          disabled={marking}
          className="inline-flex items-center gap-2 px-4 py-2 bg-green-600 text-white text-xs font-medium rounded hover:bg-green-700 disabled:opacity-50 transition-colors"
        >
          <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path d="M8 1C4.134 1 1 4.134 1 8c0 1.26.338 2.442.928 3.458L1 15l3.644-.908A6.965 6.965 0 0 0 8 15c3.866 0 7-3.134 7-7s-3.134-7-7-7z" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
            <path d="M5.5 6.5c.167-.5.667-1.5 1.5-1.5.4 0 .667.333.833.667l.5 1c.083.167.083.333 0 .5L7.5 8c.333.667 1 1.333 1.667 1.667l.833-.833c.167-.167.333-.167.5 0l1 .5c.333.167.667.433.667.833 0 .833-1 1.333-1.5 1.5-1.667.5-4.167-1-5-3.167z" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          WhatsApp öffnen
        </button>

        <button
          onClick={onEmailSend}
          disabled={emailSending}
          className="inline-flex items-center gap-2 px-4 py-2 bg-white border border-gray-200 text-gray-600 text-xs font-medium rounded hover:bg-gray-50 disabled:opacity-50 transition-colors"
        >
          <svg width="13" height="13" viewBox="0 0 16 12" fill="none" aria-hidden="true">
            <rect x="0.75" y="0.75" width="14.5" height="10.5" rx="1.5" stroke="currentColor" strokeWidth="1.2" />
            <path d="M1 1.5L8 7L15 1.5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
          </svg>
          {emailSending ? 'Wird gesendet…' : 'Text als E-Mail senden'}
        </button>

        {emailResult && (
          <span className={`text-xs ${emailResult.ok ? 'text-green-600' : 'text-red-500'}`}>
            {emailResult.msg}
          </span>
        )}

        {event.whatsappPostedAt && (
          <span className="text-xs text-gray-400">
            Gepostet: {new Date(event.whatsappPostedAt).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
          </span>
        )}
      </div>
    </div>
  );
}

// ─── AdminClient ──────────────────────────────────────────────────────────────

export default function AdminClient({
  infoRegistrations,
  initialEvents,
  eventRegistrations,
  initialVorlagen,
  initialEmailActions,
  hostname,
  tokenEventId,
  tokenHeader,
  canEditCopy = false,
}: {
  infoRegistrations: Registration[];
  initialEvents: Veranstaltung[];
  eventRegistrations: EventRegistrationRecord[];
  initialVorlagen: Vorlage[];
  initialEmailActions: EmailAction[];
  hostname: string;
  tokenEventId?: string;
  tokenHeader?: string;
  canEditCopy?: boolean;
}) {
  const searchParams = useSearchParams();
  const router = useRouter();

  const rawTab = searchParams.get('tab');
  const SCOPED_TABS: Tab[] = ['anmeldungen', 'emails'];
  const tab: Tab = tokenEventId
    ? (SCOPED_TABS.includes(rawTab as Tab) ? (rawTab as Tab) : 'anmeldungen')
    : VALID_TABS.includes(rawTab as Tab)
      ? (rawTab as Tab)
      : 'info-anmeldungen';

  function setTab(t: Tab) {
    if (tokenEventId) {
      // Only allow switching between scoped tabs in magic link mode
      if (SCOPED_TABS.includes(t)) {
        const params = new URLSearchParams(searchParams.toString());
        params.set('tab', t);
        router.replace(`?${params.toString()}`, { scroll: false });
      }
      return;
    }
    router.replace(`?tab=${t}`, { scroll: false });
  }

  const [events, setEvents] = useState<Veranstaltung[]>(initialEvents);
  const [vorlagen, setVorlagen] = useState<Vorlage[]>(initialVorlagen);
  const [mode, setMode] = useState<Mode>({ view: 'list' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [pendingReschedule, setPendingReschedule] = useState<PendingReschedule | null>(null);
  const [notifyReschedule, setNotifyReschedule] = useState<{ event: Veranstaltung; oldDate: string; oldTime: string } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [syncResult, setSyncResult] = useState<string | null>(null);

  // WhatsApp post panel
  const [waPanelId, setWaPanelId] = useState<string | null>(null);
  const [waGreeting, setWaGreeting] = useState('');
  const [waFreetext, setWaFreetext] = useState('');
  const [waSignoff, setWaSignoff] = useState('Liebe Grüße');
  const [waMarking, setWaMarking] = useState(false);
  const [waShowDesc, setWaShowDesc] = useState(false);
  const [waShowSignupLink, setWaShowSignupLink] = useState(true);
  const [waEmailSending, setWaEmailSending] = useState(false);
  const [waEmailResult, setWaEmailResult] = useState<{ ok: boolean; msg: string } | null>(null);

  function openWaPanel(event: Veranstaltung) {
    setWaPanelId(prev => prev === event.id ? null : event.id);
    setWaGreeting('');
    setWaFreetext('');
    setWaSignoff('Liebe Grüße');
    setWaShowDesc(false);
    setWaShowSignupLink(event.registrationOpen);
    setWaEmailResult(null);
  }

  async function handleWaEmail(event: Veranstaltung) {
    const text = buildWaText(event);
    setWaEmailSending(true);
    setWaEmailResult(null);
    try {
      const res = await fetch('/api/admin/whatsapp-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          eventId: event.id,
          eventTitle: event.title,
          hosts: event.hosts,
          text,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Fehler beim Senden.');
      setWaEmailResult({ ok: true, msg: `Gesendet an: ${(data.sentTo as string[]).join(', ')}` });
      setEvents(prev => prev.map(e => e.id === event.id
        ? { ...e, whatsappPostedAt: new Date().toISOString() }
        : e
      ));
    } catch (err) {
      setWaEmailResult({ ok: false, msg: err instanceof Error ? err.message : 'Fehler beim Senden.' });
    } finally {
      setWaEmailSending(false);
    }
  }

  function buildWaText(event: Veranstaltung) {
    return generateWhatsAppText(event, {
      greeting: waGreeting || undefined,
      description: waShowDesc ? (event.description || undefined) : undefined,
      freetext: waFreetext || undefined,
      signoff: waSignoff || 'Liebe Grüße',
      showSignupLink: waShowSignupLink,
    }, hostname);
  }

  async function handleWhatsappOpen(event: Veranstaltung) {
    const text = buildWaText(event);
    window.open(buildWhatsappUrl(text), '_blank');
    setWaMarking(true);
    try {
      await fetch(`/api/admin/events/${event.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ whatsappPostedAt: new Date().toISOString() }),
      });
      setEvents(prev => prev.map(e => e.id === event.id
        ? { ...e, whatsappPostedAt: new Date().toISOString() }
        : e
      ));
    } finally {
      setWaMarking(false);
    }
  }

  function handleCopyLink(event: Veranstaltung) {
    const url = anmeldeLink(window.location.origin, event, todayInBerlin());
    navigator.clipboard.writeText(url);
    setCopiedId(event.id);
    setTimeout(() => setCopiedId(null), 2000);
  }

  async function handleTmwSync() {
    setSyncing(true);
    setSyncResult(null);
    try {
      const res = await fetch('/api/admin/tmw-sync', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      const { created, updated, deleted, skipped, errors } = data;
      const parts = [
        created.length && `${created.length} neu`,
        updated.length && `${updated.length} aktualisiert`,
        deleted.length && `${deleted.length} gelöscht`,
        skipped.length && `${skipped.length} übersprungen`,
        errors.length && `${errors.length} Fehler`,
      ].filter(Boolean);
      setSyncResult(parts.join(' · ') || 'Nichts zu tun');
    } catch (e) {
      setSyncResult(`Fehler: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setSyncing(false);
    }
  }

  const today = new Date().toISOString().slice(0, 10);

  const upcomingEvents = useMemo(
    () => [...events]
      .filter(e => e.date >= today)
      .sort((a, b) => {
        if (a.isPriority !== b.isPriority) return a.isPriority ? -1 : 1;
        return a.date.localeCompare(b.date);
      }),
    [events, today]
  );

  const pastEvents = useMemo(
    () => [...events]
      .filter(e => e.date < today)
      .sort((a, b) => b.date.localeCompare(a.date)),
    [events, today]
  );

  const [showPast, setShowPast] = useState(false);

  const anmeldungenView = useMemo(
    () => buildAnmeldungenView(eventRegistrations, events, today),
    [eventRegistrations, events, today]
  );

  const registrationCountByEvent = useMemo(
    () => eventRegistrations.reduce((acc, r) => {
      if (r.eventId) acc.set(r.eventId, (acc.get(r.eventId) ?? 0) + 1);
      return acc;
    }, new Map<string, number>()),
    [eventRegistrations]
  );

  function deleteConfirmLabel(eventId: string, short = false) {
    const n = registrationCountByEvent.get(eventId) ?? 0;
    if (n === 0) return 'Sicher?';
    return short ? `${n} Anmeldungen. Trotzdem?` : `${n} Anmeldungen. Trotzdem löschen?`;
  }

  async function handleCreate(form: Omit<Veranstaltung, 'id'>) {
    setSaving(true);
    setError('');
    try {
      const res = await fetch('/api/admin/events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      if (!res.ok) throw new Error((await res.json()).error);
      const created: Veranstaltung = await res.json();
      setEvents(prev => mitGespeicherterVeranstaltung(prev, created));
      setMode({ view: 'list' });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Fehler');
    } finally {
      setSaving(false);
    }
  }

  // A Verschiebung is a date-or-time change to an event that already has
  // Anmeldungen — it must be confirmed and the Angemeldeten informed (see
  // CONTEXT.md → Verschiebung). Both save buttons route through this guard.
  function isVerschiebung(id: string, form: Omit<Veranstaltung, 'id'>): boolean {
    const orig = events.find(e => e.id === id);
    if (!orig) return false;
    const scheduleChanged = form.date !== orig.date || form.time !== orig.time;
    const hasSignups = eventRegistrations.some(r => r.eventId === id);
    return scheduleChanged && hasSignups;
  }

  async function commitEventUpdate(id: string, form: Omit<Veranstaltung, 'id'>): Promise<Veranstaltung> {
    const updated = { ...form, id };
    const res = await fetch(`/api/admin/events/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updated),
    });
    if (!res.ok) throw new Error((await res.json()).error);
    setEvents(prev => mitGespeicherterVeranstaltung(prev, updated));
    return updated;
  }

  async function handleUpdate(form: Omit<Veranstaltung, 'id'>) {
    if (mode.view !== 'edit') return;
    const id = mode.event.id;
    if (isVerschiebung(id, form)) {
      setPendingReschedule({ kind: 'update', id, form });
      return;
    }
    setSaving(true);
    setError('');
    try {
      await commitEventUpdate(id, form);
      setMode({ view: 'list' });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Fehler');
    } finally {
      setSaving(false);
    }
  }

  async function confirmReschedule() {
    if (!pendingReschedule) return;
    const p = pendingReschedule;
    // Capture the pre-update date/time before commitEventUpdate mutates events.
    const orig = events.find(e => e.id === p.id);
    const oldDate = orig?.date ?? '';
    const oldTime = orig?.time ?? '';
    setSaving(true);
    setError('');
    try {
      const updated = await commitEventUpdate(p.id, p.form);
      if (p.kind === 'update-vorlage') {
        await handleUpdateVorlageData(p.vorlageId, p.form);
      }
      setPendingReschedule(null);
      setMode({ view: 'list' });
      setNotifyReschedule({ event: updated, oldDate, oldTime });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Fehler');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    try {
      const res = await fetch(`/api/admin/events/${id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error((await res.json()).error);
      setEvents(prev => prev.filter(e => e.id !== id));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Fehler beim Löschen');
    } finally {
      setConfirmDelete(null);
    }
  }

  function handleCreateFromVorlage(v: Vorlage) {
    setTab('veranstaltungen');
    setMode({ view: 'new', initialVorlage: v });
  }

  async function handleSaveAsVorlage(v: Omit<Vorlage, 'id'>): Promise<Vorlage> {
    const res = await fetch('/api/admin/vorlagen', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(v),
    });
    if (!res.ok) throw new Error((await res.json()).error);
    const saved: Vorlage = await res.json();
    setVorlagen(prev => [...prev, saved]);
    if (mode.view === 'edit') {
      const updated = { ...mode.event, vorlageId: saved.id };
      const linkRes = await fetch(`/api/admin/events/${mode.event.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updated),
      });
      if (!linkRes.ok) throw new Error((await linkRes.json()).error);
      setEvents(prev => prev.map(e => e.id === mode.event.id ? updated : e));
    }
    return saved;
  }

  async function handleUpdateVorlageData(id: string, data: Omit<Veranstaltung, 'id'>): Promise<void> {
    const existing = vorlagen.find(v => v.id === id);
    if (!existing) return;
    const updated: Vorlage = { ...data, id, name: existing.name };
    const res = await fetch(`/api/admin/vorlagen/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updated),
    });
    if (!res.ok) throw new Error((await res.json()).error);
    setVorlagen(prev => prev.map(v => v.id === id ? updated : v));
  }

  async function handleUpdateVorlageFull(v: Vorlage): Promise<void> {
    const res = await fetch(`/api/admin/vorlagen/${v.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(v),
    });
    if (!res.ok) throw new Error((await res.json()).error);
    setVorlagen(prev => prev.map(vv => vv.id === v.id ? v : vv));
  }

  async function handleSaveAndUpdateVorlage(form: Omit<Veranstaltung, 'id'>, vorlageId: string) {
    if (mode.view !== 'edit') return;
    const id = mode.event.id;
    if (isVerschiebung(id, form)) {
      setPendingReschedule({ kind: 'update-vorlage', id, form, vorlageId });
      return;
    }
    setSaving(true);
    setError('');
    try {
      await commitEventUpdate(id, form);
      await handleUpdateVorlageData(vorlageId, form);
      setMode({ view: 'list' });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Fehler');
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteVorlage(id: string): Promise<void> {
    const res = await fetch(`/api/admin/vorlagen/${id}`, { method: 'DELETE' });
    if (!res.ok) throw new Error((await res.json()).error);
    setVorlagen(prev => prev.filter(v => v.id !== id));
  }

  const TAB_CLS = (active: boolean) =>
    `px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
      active
        ? 'border-[#BCA075] text-[#BCA075]'
        : 'border-transparent text-gray-400 hover:text-gray-600'
    }`;

  return (
    <>
      <div className="flex gap-0 border-b border-gray-200 mb-6">
        {!tokenEventId && (
          <>
            <button className={TAB_CLS(tab === 'info-anmeldungen')} onClick={() => setTab('info-anmeldungen')}>
              <span className="sm:hidden">Info-Anm. ({infoRegistrations.length})</span>
              <span className="hidden sm:inline">Info-Anmeldungen ({infoRegistrations.length})</span>
            </button>
            <button className={TAB_CLS(tab === 'veranstaltungen')} onClick={() => setTab('veranstaltungen')}>
              <span className="sm:hidden">Events ({upcomingEvents.length})</span>
              <span className="hidden sm:inline">Veranstaltungen ({upcomingEvents.length})</span>
            </button>
          </>
        )}
        <button className={TAB_CLS(tab === 'anmeldungen')} onClick={() => setTab('anmeldungen')}>
          <span className="sm:hidden">Anm. ({anmeldungenView.upcomingSignupCount})</span>
          <span className="hidden sm:inline">Anmeldungen ({anmeldungenView.upcomingSignupCount})</span>
        </button>
        <button className={TAB_CLS(tab === 'emails')} onClick={() => setTab('emails')}>
          E-Mails
        </button>
        {!tokenEventId && (
          <>
            <button className={TAB_CLS(tab === 'vorlagen')} onClick={() => setTab('vorlagen')}>
              Vorlagen ({vorlagen.length})
            </button>
            <button className={TAB_CLS(tab === 'lehrer')} onClick={() => setTab('lehrer')}>
              Lehrer
            </button>
            <button className={TAB_CLS(tab === 'einstellungen')} onClick={() => setTab('einstellungen')}>
              Einstellungen
            </button>
            {canEditCopy && (
              <button className={TAB_CLS(tab === 'texte')} onClick={() => setTab('texte')}>
                Texte
              </button>
            )}
          </>
        )}
      </div>

      {error && (
        <p className="mb-4 text-sm text-red-500 bg-red-50 px-4 py-2 rounded">{error}</p>
      )}

      {tab === 'info-anmeldungen' && (
        <div className="bg-white rounded-lg shadow-sm border border-gray-200">
          <div className="px-6 py-4 border-b border-gray-100">
            <h2 className="font-medium text-gray-700">Infoabend-Anmeldungen</h2>
          </div>
          {infoRegistrations.length === 0 ? (
            <p className="p-6 text-gray-400 text-sm">Noch keine Anmeldungen.</p>
          ) : (
            <InfoRegistrationsTable registrations={infoRegistrations} />
          )}
        </div>
      )}

      {tab === 'veranstaltungen' && (
        <>
          {mode.view === 'list' && (
            <>
              <div className="mb-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <button
                    onClick={handleTmwSync}
                    disabled={syncing}
                    className="px-4 py-2 border border-gray-200 rounded text-sm font-medium text-gray-600 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {syncing ? 'Synchronisiere…' : 'TMW sync'}
                  </button>
                  {syncResult && (
                    <span className="text-xs text-gray-400">{syncResult}</span>
                  )}
                </div>
                <button
                  onClick={() => setMode({ view: 'new' })}
                  className="px-4 py-2 bg-[#BCA075] text-white rounded text-sm font-medium hover:bg-[#a88d65]"
                >
                  + Neue Veranstaltung
                </button>
              </div>

              {upcomingEvents.length === 0 && pastEvents.length === 0 ? (
                <p className="text-gray-400 text-sm py-8 text-center">
                  Noch keine Veranstaltungen. Erstelle die erste!
                </p>
              ) : (
                <>
                  {/* Mobile cards */}
                  <div className="sm:hidden space-y-2">
                    {upcomingEvents.length === 0 && (
                      <p className="text-gray-400 text-sm py-4 text-center">
                        Keine kommenden Veranstaltungen.{pastEvents.length > 0 ? ' Vergangene Veranstaltungen siehe unten.' : ''}
                      </p>
                    )}
                    {upcomingEvents.map(event => (
                      <div key={event.id} className={`bg-white rounded-lg border border-gray-200 px-4 py-3 ${!event.visible ? 'opacity-50' : ''}`}>
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-medium text-gray-800 text-sm truncate">{event.title}</p>
                            {event.subtitle && (
                              <p className="text-xs text-gray-400 mt-0.5 truncate">{event.subtitle}</p>
                            )}
                            <p className="text-xs text-gray-500 mt-1">
                              {event.date}{event.time ? ` · ${event.time} Uhr` : ''}
                            </p>
                          </div>
                          <div className="shrink-0">
                            <EventStatusBadges event={event} />
                          </div>
                        </div>
                        <div className="mt-2 pt-2 border-t border-gray-100 flex items-center gap-4 text-xs">
                          <button
                            onClick={() => handleCopyLink(event)}
                            className="text-gray-400 hover:text-[#BCA075] transition-colors"
                          >
                            {copiedId === event.id ? '✓ Kopiert' : 'Link'}
                          </button>
                          <button
                            onClick={() => openWaPanel(event)}
                            className={`transition-colors ${waPanelId === event.id ? 'text-green-600 font-medium' : 'text-gray-400 hover:text-green-600'}`}
                          >
                            WhatsApp
                          </button>
                          <button
                            onClick={() => setMode({ view: 'edit', event })}
                            className="text-[#BCA075] hover:underline"
                          >
                            Bearbeiten
                          </button>
                          {confirmDelete === event.id ? (
                            <>
                              <span className="text-gray-500">{deleteConfirmLabel(event.id, true)}</span>
                              <button onClick={() => handleDelete(event.id)} className="text-red-500 hover:underline">Ja</button>
                              <button onClick={() => setConfirmDelete(null)} className="text-gray-400 hover:underline">Nein</button>
                            </>
                          ) : (
                            <button onClick={() => setConfirmDelete(event.id)} className="text-gray-400 hover:text-red-500 ml-auto">
                              Löschen
                            </button>
                          )}
                        </div>
                        {waPanelId === event.id && (
                          <WaPanel
                            event={event}
                            hostname={hostname}
                            greeting={waGreeting} setGreeting={setWaGreeting}
                            freetext={waFreetext} setFreetext={setWaFreetext}
                            signoff={waSignoff}   setSignoff={setWaSignoff}
                            showDesc={waShowDesc} setShowDesc={setWaShowDesc}
                            showSignupLink={waShowSignupLink} setShowSignupLink={setWaShowSignupLink}
                            marking={waMarking}
                            emailSending={waEmailSending}
                            emailResult={waEmailResult}
                            onWhatsappOpen={() => handleWhatsappOpen(event)}
                            onEmailSend={() => handleWaEmail(event)}
                            onClose={() => setWaPanelId(null)}
                          />
                        )}
                      </div>
                    ))}
                    {/* Mobile — past events */}
                    {pastEvents.length > 0 && (
                      <div className="mt-4">
                        <button
                          onClick={() => setShowPast(p => !p)}
                          className="text-sm text-gray-400 hover:text-gray-600 flex items-center gap-1"
                        >
                          Vergangene Veranstaltungen ({pastEvents.length}) {showPast ? '▲' : '▼'}
                        </button>
                        {showPast && (
                          <div className="mt-2 space-y-2">
                            {pastEvents.map(event => (
                              <div key={event.id} className="bg-white rounded-lg border border-gray-200 px-4 py-3 opacity-60">
                                <div className="flex items-start justify-between gap-2">
                                  <div className="min-w-0">
                                    <p className="font-medium text-gray-800 text-sm truncate">{event.title}</p>
                                    {event.subtitle && (
                                      <p className="text-xs text-gray-400 mt-0.5 truncate">{event.subtitle}</p>
                                    )}
                                    <p className="text-xs text-gray-500 mt-1">
                                      {event.date}{event.time ? ` · ${event.time} Uhr` : ''}
                                    </p>
                                  </div>
                                  <div className="shrink-0">
                                    <EventStatusBadges event={event} />
                                  </div>
                                </div>
                                <div className="mt-2 pt-2 border-t border-gray-100 flex items-center gap-4 text-xs">
                                  <button
                                    onClick={() => setMode({ view: 'edit', event })}
                                    className="text-[#BCA075] hover:underline"
                                  >
                                    Bearbeiten
                                  </button>
                                  {confirmDelete === event.id ? (
                                    <>
                                      <span className="text-gray-500">{deleteConfirmLabel(event.id, true)}</span>
                                      <button onClick={() => handleDelete(event.id)} className="text-red-500 hover:underline">Ja</button>
                                      <button onClick={() => setConfirmDelete(null)} className="text-gray-400 hover:underline">Nein</button>
                                    </>
                                  ) : (
                                    <button onClick={() => setConfirmDelete(event.id)} className="text-gray-400 hover:text-red-500 ml-auto">
                                      Löschen
                                    </button>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Desktop table */}
                  <div className="hidden sm:block bg-white rounded-lg border border-gray-200 overflow-hidden">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="text-left text-gray-400 text-xs uppercase tracking-wider border-b border-gray-100">
                          <th className="px-6 py-3">Titel</th>
                          <th className="px-6 py-3">Datum</th>
                          <th className="px-6 py-3">Status</th>
                          <th className="px-6 py-3"></th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-50">
                        {upcomingEvents.length === 0 && (
                          <tr>
                            <td colSpan={4} className="px-6 py-6 text-gray-400 text-sm text-center">
                              Keine kommenden Veranstaltungen.{pastEvents.length > 0 ? ' Vergangene Veranstaltungen siehe unten.' : ''}
                            </td>
                          </tr>
                        )}
                        {upcomingEvents.map(event => (
                          <Fragment key={event.id}>
                          <tr className={`hover:bg-gray-50 ${!event.visible ? 'opacity-50' : ''}`}>
                            <td className="px-6 py-4">
                              <p className="font-medium text-gray-800">{event.title}</p>
                              {event.subtitle && (
                                <p className="text-xs text-gray-400 mt-0.5">{event.subtitle}</p>
                              )}
                            </td>
                            <td className="px-6 py-4 text-gray-600 whitespace-nowrap">
                              {event.date}{event.time ? ` · ${event.time} Uhr` : ''}
                            </td>
                            <td className="px-6 py-4">
                              <EventStatusBadges event={event} />
                            </td>
                            <td className="px-6 py-4 text-right whitespace-nowrap">
                              <button
                                onClick={() => handleCopyLink(event)}
                                className="text-xs text-gray-400 hover:text-[#BCA075] mr-4 transition-colors"
                                title="Newsletter-Link kopieren"
                              >
                                {copiedId === event.id ? '✓ Kopiert' : 'Link kopieren'}
                              </button>
                              <button
                                onClick={() => openWaPanel(event)}
                                className={`text-xs mr-4 transition-colors ${waPanelId === event.id ? 'text-green-600 font-medium' : 'text-gray-400 hover:text-green-600'}`}
                              >
                                WhatsApp
                              </button>
                              <button
                                onClick={() => setMode({ view: 'edit', event })}
                                className="text-xs text-[#BCA075] hover:underline mr-4"
                              >
                                Bearbeiten
                              </button>
                              {confirmDelete === event.id ? (
                                <>
                                  <span className="text-xs text-gray-500 mr-2">{deleteConfirmLabel(event.id)}</span>
                                  <button
                                    onClick={() => handleDelete(event.id)}
                                    className="text-xs text-red-500 hover:underline mr-2"
                                  >
                                    Ja, löschen
                                  </button>
                                  <button
                                    onClick={() => setConfirmDelete(null)}
                                    className="text-xs text-gray-400 hover:underline"
                                  >
                                    Abbrechen
                                  </button>
                                </>
                              ) : (
                                <button
                                  onClick={() => setConfirmDelete(event.id)}
                                  className="text-xs text-gray-400 hover:text-red-500"
                                >
                                  Löschen
                                </button>
                              )}
                            </td>
                          </tr>
                          {waPanelId === event.id && (
                            <tr key={`${event.id}-wa`}>
                              <td colSpan={4} className="px-6 pb-4">
                                <WaPanel
                                  event={event}
                                  hostname={hostname}
                                  greeting={waGreeting} setGreeting={setWaGreeting}
                                  freetext={waFreetext} setFreetext={setWaFreetext}
                                  signoff={waSignoff}   setSignoff={setWaSignoff}
                                  showDesc={waShowDesc} setShowDesc={setWaShowDesc}
                            showSignupLink={waShowSignupLink} setShowSignupLink={setWaShowSignupLink}
                                  marking={waMarking}
                                  emailSending={waEmailSending}
                                  emailResult={waEmailResult}
                                  onWhatsappOpen={() => handleWhatsappOpen(event)}
                                  onEmailSend={() => handleWaEmail(event)}
                                  onClose={() => setWaPanelId(null)}
                                />
                              </td>
                            </tr>
                          )}
                          </Fragment>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Desktop — past events */}
                  {pastEvents.length > 0 && (
                    <div className="hidden sm:block mt-4">
                      <button
                        onClick={() => setShowPast(p => !p)}
                        className="text-sm text-gray-400 hover:text-gray-600 flex items-center gap-1"
                      >
                        Vergangene Veranstaltungen ({pastEvents.length}) {showPast ? '▲' : '▼'}
                      </button>
                      {showPast && (
                        <div className="mt-2 bg-white rounded-lg border border-gray-200 overflow-hidden">
                          <table className="w-full text-sm">
                            <tbody className="divide-y divide-gray-50">
                              {pastEvents.map(event => (
                                <Fragment key={event.id}>
                                <tr className="hover:bg-gray-50 opacity-60">
                                  <td className="px-6 py-4">
                                    <p className="font-medium text-gray-800">{event.title}</p>
                                    {event.subtitle && (
                                      <p className="text-xs text-gray-400 mt-0.5">{event.subtitle}</p>
                                    )}
                                  </td>
                                  <td className="px-6 py-4 text-gray-600 whitespace-nowrap">
                                    {event.date}{event.time ? ` · ${event.time} Uhr` : ''}
                                  </td>
                                  <td className="px-6 py-4">
                                    <EventStatusBadges event={event} />
                                  </td>
                                  <td className="px-6 py-4 text-right whitespace-nowrap">
                                    <button
                                      onClick={() => setMode({ view: 'edit', event })}
                                      className="text-xs text-[#BCA075] hover:underline mr-4"
                                    >
                                      Bearbeiten
                                    </button>
                                    {confirmDelete === event.id ? (
                                      <>
                                        <span className="text-xs text-gray-500 mr-2">{deleteConfirmLabel(event.id)}</span>
                                        <button
                                          onClick={() => handleDelete(event.id)}
                                          className="text-xs text-red-500 hover:underline mr-2"
                                        >
                                          Ja, löschen
                                        </button>
                                        <button
                                          onClick={() => setConfirmDelete(null)}
                                          className="text-xs text-gray-400 hover:underline"
                                        >
                                          Abbrechen
                                        </button>
                                      </>
                                    ) : (
                                      <button
                                        onClick={() => setConfirmDelete(event.id)}
                                        className="text-xs text-gray-400 hover:text-red-500"
                                      >
                                        Löschen
                                      </button>
                                    )}
                                  </td>
                                </tr>
                                </Fragment>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}
            </>
          )}

          {mode.view === 'new' && (
            <>
              <h2 className="text-lg font-medium text-gray-700 mb-4">Neue Veranstaltung</h2>
              <EventForm
                initial={mode.initialVorlage
                  ? (({ id, name, ...data }) => ({ ...data, date: '', vorlageId: id }))(mode.initialVorlage)
                  : EMPTY_FORM}
                onSave={handleCreate}
                onCancel={() => setMode({ view: 'list' })}
                isSaving={saving}
                allEvents={events}
                vorlagen={vorlagen}
                onSaveAsVorlage={handleSaveAsVorlage}
                onUpdateVorlage={handleUpdateVorlageData}
              />
            </>
          )}

          {mode.view === 'edit' && (
            <>
              <h2 className="text-lg font-medium text-gray-700 mb-4">Veranstaltung bearbeiten</h2>
              <EventForm
                initial={mode.event}
                onSave={handleUpdate}
                onCancel={() => setMode({ view: 'list' })}
                isSaving={saving}
                allEvents={events}
                editingId={mode.event.id}
                vorlagen={vorlagen}
                onSaveAsVorlage={handleSaveAsVorlage}
                onUpdateVorlage={handleUpdateVorlageData}
                onSaveAndUpdateVorlage={handleSaveAndUpdateVorlage}
              />
            </>
          )}
        </>
      )}

      {tab === 'anmeldungen' && (
        <div className="bg-white rounded-lg shadow-sm border border-gray-200">
          <div className="px-6 py-4 border-b border-gray-100">
            <h2 className="font-medium text-gray-700">Anmeldungen für Veranstaltungen</h2>
          </div>
          <AnmeldungenTab view={anmeldungenView} lockedEventId={tokenEventId} />
        </div>
      )}

      {tab === 'emails' && (
        <EmailActionsTab
          initialActions={initialEmailActions}
          events={events}
          lockedEventId={tokenEventId}
          tokenHeader={tokenHeader}
          registrationsByEvent={Object.fromEntries(
            events.map(e => [e.id, eventRegistrations.filter(r => r.eventId === e.id).length])
          )}
        />
      )}

      {tab === 'vorlagen' && (
        <VorlagenTab
          vorlagen={vorlagen}
          onUpdate={handleUpdateVorlageFull}
          onDelete={handleDeleteVorlage}
          onCreateFromVorlage={handleCreateFromVorlage}
          events={events}
        />
      )}

      {tab === 'lehrer' && <LehrerTab />}
      {tab === 'einstellungen' && <EinstellungenTab />}
      {tab === 'texte' && canEditCopy && <TexteTab />}

      {pendingReschedule && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-6 space-y-4">
            <h3 className="font-medium text-gray-800">Veranstaltung verschieben?</h3>
            <p className="text-sm text-gray-600">
              Diese Veranstaltung hat bereits Anmeldungen. Wenn du Datum oder Uhrzeit änderst,
              sollten die Angemeldeten informiert werden.
            </p>
            {error && <p className="text-sm text-red-500 bg-red-50 px-3 py-2 rounded">{error}</p>}
            <div className="flex justify-end gap-2">
              <button
                onClick={() => { setPendingReschedule(null); setError(''); }}
                className="px-4 py-2 border border-gray-200 rounded text-sm text-gray-600 hover:bg-gray-50"
              >
                Abbrechen
              </button>
              <button
                onClick={confirmReschedule}
                disabled={saving}
                className="px-4 py-2 bg-[#BCA075] text-white rounded text-sm font-medium hover:bg-[#a88d65] disabled:opacity-40"
              >
                {saving ? 'Wird verschoben…' : 'Trotzdem verschieben'}
              </button>
            </div>
          </div>
        </div>
      )}

      {notifyReschedule && (
        <RescheduleNotifyPanel
          event={notifyReschedule.event}
          oldDate={notifyReschedule.oldDate}
          oldTime={notifyReschedule.oldTime}
          recipients={eventRegistrations
            .filter(r => r.eventId === notifyReschedule.event.id)
            .map(r => ({ name: r.name, email: r.email }))}
          events={events}
          onClose={() => setNotifyReschedule(null)}
        />
      )}
    </>
  );
}
