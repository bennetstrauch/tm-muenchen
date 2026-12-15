// Run: npx tsx scripts/forschung-all-pdf.ts
//
// One-off: builds a chronological "all research 2000→now" listing from the source
// workbook, in the visual style of the curated TM-Benefits-* PDFs, in both English
// and German. Emits two HTML files under tmp/ that scripts/forschung-all-pdf-render
// then prints to PDF with Playwright. Not part of the site build — a deliverable
// for the München TM teachers.
import { writeFileSync, mkdirSync, readFileSync } from 'fs';
import { loadDoiMap } from './forschung/source';
import { readCorpus } from './forschung/source';
import { parseCitation } from '../src/lib/forschung/parse-citation';
import { studyId } from '../src/lib/forschung/study-id';
import { extractInlineDoi } from '../src/lib/forschung/doi-match';
import { isRctMeta } from './forschung/source';

const XLSX_PATH = 'data/forschung/january-2026-tm-research.xlsx';
const OVERRIDES_PATH = 'data/forschung/doi-overrides.json';
const CACHE_PATH = 'data/forschung/doi-cache.json';
// German study-text overlay (ADR 0013): the same abstracts the site serves,
// already imported into study_translations. We read straight from the committed
// file so the German summaries here are exactly what's in the database.
const DE_TRANSLATIONS_PATH = 'data/forschung/translations/de.json';
const MIN_YEAR = 2000;

type Study = {
  year: number;
  findingEn: string;
  findingDe: string;
  abstractEn: string;
  abstractDe: string;
  citation: string;
  doi: string | null;
  rctBadge: string | null; // 'RCT' | 'Meta' | null
  authorsKey: string;
};

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

// Rebuild a clean, human citation from the parsed parts (the raw cell mashes the
// abstract on; we want just the reference). Falls back to the raw head if parsing
// found no title.
function buildCitation(rawEn: string): string {
  const c = parseCitation(rawEn);
  const parts: string[] = [];
  if (c.authors) parts.push(c.authors.replace(/[.\s]+$/, ''));
  if (c.title) parts.push(c.title);
  const tail = [c.journal, c.year].filter(Boolean).join(' ');
  if (tail) parts.push(tail);
  const out = parts.join('. ').trim();
  if (out) return out.endsWith('.') ? out : out + '.';
  // Unparseable: take the first sentence-ish chunk of the raw cell.
  return rawEn.split(/\.\s+/).slice(0, 2).join('. ').trim();
}

type DeOverlay = Record<string, { abstract?: string; headline?: string }>;

// A handful of source abstracts (and their committed German translations) begin
// with a leaked citation tail — a DOI, an "Epub …" note, and a "PMID: 123" id —
// before the real abstract. Only when the text starts with such a token, cut
// through the trailing PMID; a normal abstract (starts with a word) is untouched.
function cleanAbstract(s: string): string {
  let out = (s || '').trim();
  if (/^(?:https?:\/\/\S+|doi:|10\.\d{4,9}\/|Epub\b)/i.test(out)) {
    const cut = out.replace(/^.*?PMID:?\s*\d+\.?\s*/i, '');
    out = cut && cut !== out
      ? cut.trim()
      : out.replace(/^(?:https?:\/\/\S+|doi:?\s*\S+|10\.\d{4,9}\/\S+)[\s.]*/i, '').trim();
  }
  return out;
}

async function collect(): Promise<Study[]> {
  const overrides = loadDoiMap(OVERRIDES_PATH);
  const cache = loadDoiMap(CACHE_PATH);
  const de = JSON.parse(readFileSync(DE_TRANSLATIONS_PATH, 'utf-8')) as DeOverlay;
  const rows = await readCorpus(XLSX_PATH);

  const studies: Study[] = [];
  for (const row of rows) {
    const c = parseCitation(row.rawEn);
    const year = row.year ?? c.year;
    if (!year || year < MIN_YEAR) continue;

    const id = studyId(c, row.rawEn);
    const inline = extractInlineDoi(row.rawEn);
    const doi = overrides[id] ?? inline ?? cache[id] ?? null;

    const rct = row.rctFlag.trim();
    const rctBadge = isRctMeta(rct)
      ? /meta/i.test(rct)
        ? 'Meta'
        : 'RCT'
      : null;

    const abstractEn = cleanAbstract(c.abstract || '');
    // German summary = the committed study_translations overlay (already in the DB).
    // Falls back to the English abstract only where no translation exists.
    const abstractDe = cleanAbstract(de[id]?.abstract || '') || abstractEn;

    studies.push({
      year,
      findingEn: row.specificResults || row.specialty || row.topic,
      findingDe: row.specificResultsDe || row.specialtyDe || row.specificResults || row.topic,
      abstractEn,
      abstractDe,
      citation: buildCitation(row.rawEn),
      doi,
      rctBadge,
      authorsKey: (c.authors || row.rawEn).toLowerCase(),
    });
  }

  // Newest year first; within a year, alphabetical by first author.
  studies.sort((a, b) => b.year - a.year || a.authorsKey.localeCompare(b.authorsKey));
  return studies;
}

type Lang = 'en' | 'de';

const COPY = {
  en: {
    title: 'Transcendental Meditation: All Research (2000–2026)',
    subtitle:
      'Published scientific studies, newest first · Source: “January 2026 TM &amp; TM-Sidhi Research Spreadsheet”',
    countLine: (n: number) => `${n} studies, sorted by year (newest first).`,
    footer:
      '<strong>In brief:</strong> “RCT” (randomised controlled trial) is the scientific gold standard — participants are assigned to the groups at random, so the result is reliable. “Meta” marks a meta-analysis, which pools the results of many studies. Where a study links out, the citation is clickable.',
    finding: (s: Study) => s.findingEn,
    abstract: (s: Study) => s.abstractEn,
    titleDetailed: 'Transcendental Meditation: All Research (2000–2026) — with summaries',
    subtitleDetailed:
      'Published scientific studies, newest first · Click a study to open its summary · Source: “January 2026 TM &amp; TM-Sidhi Research Spreadsheet”',
    expandAll: 'Expand all',
    collapseAll: 'Collapse all',
    noSummary: 'No summary on record.',
  },
  de: {
    title: 'Transzendentale Meditation: Gesamte Forschung (2000–2026)',
    subtitle:
      'Veröffentlichte wissenschaftliche Studien, neueste zuerst · Quelle: „January 2026 TM &amp; TM-Sidhi Research Spreadsheet“',
    countLine: (n: number) => `${n} Studien, nach Jahr sortiert (neueste zuerst).`,
    footer:
      '<strong>Kurz erklärt:</strong> „RCT“ (randomisierte kontrollierte Studie) ist der wissenschaftliche Goldstandard – die Teilnehmenden werden zufällig auf die Gruppen verteilt, sodass das Ergebnis verlässlich ist. „Meta“ kennzeichnet eine Meta-Analyse, die die Ergebnisse vieler Studien zusammenfasst. Wo eine Studie verlinkt ist, ist die Quellenangabe anklickbar.',
    finding: (s: Study) => s.findingDe,
    abstract: (s: Study) => s.abstractDe,
    titleDetailed: 'Transzendentale Meditation: Gesamte Forschung (2000–2026) — mit Zusammenfassungen',
    subtitleDetailed:
      'Veröffentlichte wissenschaftliche Studien, neueste zuerst · Studie anklicken, um die Zusammenfassung zu öffnen · Quelle: „January 2026 TM &amp; TM-Sidhi Research Spreadsheet“',
    expandAll: 'Alle öffnen',
    collapseAll: 'Alle schließen',
    noSummary: 'Keine Zusammenfassung vorhanden.',
  },
} as const;

function renderHtml(lang: Lang, studies: Study[]): string {
  const t = COPY[lang];
  const byYear = new Map<number, Study[]>();
  for (const s of studies) {
    if (!byYear.has(s.year)) byYear.set(s.year, []);
    byYear.get(s.year)!.push(s);
  }
  const years = [...byYear.keys()].sort((a, b) => b - a);

  const sections = years
    .map((year) => {
      const items = byYear
        .get(year)!
        .map((s) => {
          const badge = s.rctBadge ? `<span class="badge">${s.rctBadge}</span>` : '';
          const finding = escapeHtml(t.finding(s));
          const cite = escapeHtml(s.citation);
          const citeHtml = s.doi
            ? `<a href="${escapeHtml(s.doi)}">${cite}</a>`
            : `<span class="nolink">${cite}</span>`;
          return `      <div class="study">
        <p class="finding">${badge}${finding}</p>
        <p class="cite">■ ${citeHtml}</p>
      </div>`;
        })
        .join('\n');
      return `    <section class="year">
      <h2>${year}</h2>
${items}
    </section>`;
    })
    .join('\n');

  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8" />
<style>
  @page { size: A4; margin: 20mm 18mm; }
  * { box-sizing: border-box; }
  body {
    font-family: Calibri, "Segoe UI", Arial, sans-serif;
    color: #262626;
    font-size: 10.5pt;
    line-height: 1.45;
    margin: 0;
  }
  h1 {
    color: #1F4E79;
    font-size: 20pt;
    margin: 0 0 2pt;
  }
  .subtitle { color: #595959; font-size: 9pt; margin: 0; }
  .count { color: #595959; font-size: 9pt; margin: 2pt 0 0; }
  .rule { border: none; border-top: 1px solid #BFBFBF; margin: 10pt 0 14pt; }
  h2 {
    color: #2E74B5;
    font-size: 13pt;
    margin: 16pt 0 6pt;
    border-bottom: 1px solid #DEEAF1;
    padding-bottom: 2pt;
  }
  section.year { break-inside: avoid-page; }
  .study { margin: 0 0 8pt; break-inside: avoid; }
  .finding { margin: 0; font-weight: 600; color: #1a1a1a; }
  .cite { margin: 1pt 0 0 14pt; font-size: 8.5pt; line-height: 1.35; }
  .cite a { color: #2E74B5; text-decoration: underline; }
  .cite .nolink { color: #595959; }
  .badge {
    display: inline-block;
    font-size: 7.5pt;
    font-weight: 700;
    color: #ffffff;
    background: #2E74B5;
    border-radius: 3px;
    padding: 0 4px;
    margin-right: 6px;
    vertical-align: 1px;
    letter-spacing: 0.3px;
  }
  .footer {
    margin-top: 18pt;
    padding-top: 8pt;
    border-top: 1px solid #BFBFBF;
    color: #595959;
    font-size: 8.5pt;
  }
</style>
</head>
<body>
  <h1>${t.title}</h1>
  <p class="subtitle">${t.subtitle}</p>
  <p class="count">${t.countLine(studies.length)}</p>
  <hr class="rule" />
${sections}
  <p class="footer">${t.footer}</p>
</body>
</html>`;
}

// Detailed variant: each study is a native <details> that opens/closes on click
// to reveal its summary + citation. The same file drives both the interactive
// HTML (collapsed by default) and the PDF (the render step injects `open` so every
// summary prints, and @media print hides the expand/collapse controls).
function renderDetailedHtml(lang: Lang, studies: Study[]): string {
  const t = COPY[lang];
  const byYear = new Map<number, Study[]>();
  for (const s of studies) {
    if (!byYear.has(s.year)) byYear.set(s.year, []);
    byYear.get(s.year)!.push(s);
  }
  const years = [...byYear.keys()].sort((a, b) => b - a);

  const sections = years
    .map((year) => {
      const items = byYear
        .get(year)!
        .map((s) => {
          const badge = s.rctBadge ? `<span class="badge">${s.rctBadge}</span>` : '';
          const finding = escapeHtml(t.finding(s));
          const cite = escapeHtml(s.citation);
          const citeHtml = s.doi
            ? `<a href="${escapeHtml(s.doi)}">${cite}</a>`
            : `<span class="nolink">${cite}</span>`;
          const summaryText = t.abstract(s);
          const abstract = summaryText ? escapeHtml(summaryText) : `<em>${t.noSummary}</em>`;
          return `      <details class="study">
        <summary><span class="tri"></span>${badge}<span class="finding">${finding}</span></summary>
        <div class="body">
          <p class="abstract">${abstract}</p>
          <p class="cite">■ ${citeHtml}</p>
        </div>
      </details>`;
        })
        .join('\n');
      return `    <section class="year">
      <h2>${year}</h2>
${items}
    </section>`;
    })
    .join('\n');

  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8" />
<title>${t.titleDetailed.replace(/&amp;/g, '&')}</title>
<style>
  @page { size: A4; margin: 20mm 18mm; }
  * { box-sizing: border-box; }
  body {
    font-family: Calibri, "Segoe UI", Arial, sans-serif;
    color: #262626;
    font-size: 10.5pt;
    line-height: 1.45;
    margin: 0;
    max-width: 900px;
    padding: 24px 20px;
  }
  h1 { color: #1F4E79; font-size: 20pt; margin: 0 0 2pt; }
  .subtitle { color: #595959; font-size: 9pt; margin: 0; }
  .count { color: #595959; font-size: 9pt; margin: 2pt 0 0; }
  .rule { border: none; border-top: 1px solid #BFBFBF; margin: 10pt 0 14pt; }
  .controls { margin: 0 0 10pt; }
  .controls button {
    font: inherit; font-size: 9pt; cursor: pointer;
    color: #2E74B5; background: #EAF1F8; border: 1px solid #C6DBEF;
    border-radius: 4px; padding: 3px 10px; margin-right: 6px;
  }
  .controls button:hover { background: #DCE9F6; }
  h2 {
    color: #2E74B5; font-size: 13pt; margin: 16pt 0 6pt;
    border-bottom: 1px solid #DEEAF1; padding-bottom: 2pt;
  }
  details.study { margin: 0 0 3pt; break-inside: avoid; }
  summary {
    list-style: none; cursor: pointer; display: flex; align-items: baseline;
    gap: 6px; padding: 4px 6px; border-radius: 4px;
  }
  summary::-webkit-details-marker { display: none; }
  summary:hover { background: #F3F7FB; }
  .tri {
    flex: 0 0 auto; width: 0; height: 0; align-self: center;
    border-left: 5px solid #9AB6D4; border-top: 4px solid transparent;
    border-bottom: 4px solid transparent; transition: transform .12s ease;
  }
  details[open] > summary .tri { transform: rotate(90deg); }
  summary .finding { font-weight: 600; color: #1a1a1a; }
  .body { padding: 2pt 6px 8pt 21px; }
  .abstract { margin: 0 0 4pt; color: #333; text-align: justify; }
  .cite { margin: 0; font-size: 8.5pt; line-height: 1.35; color: #595959; }
  .cite a { color: #2E74B5; text-decoration: underline; }
  .cite .nolink { color: #595959; }
  .badge {
    display: inline-block; font-size: 7.5pt; font-weight: 700; color: #fff;
    background: #2E74B5; border-radius: 3px; padding: 0 4px; letter-spacing: 0.3px;
    align-self: center;
  }
  .footer {
    margin-top: 18pt; padding-top: 8pt; border-top: 1px solid #BFBFBF;
    color: #595959; font-size: 8.5pt;
  }
  @media print {
    body { max-width: none; padding: 0; }
    .controls { display: none; }
    summary { padding: 0; }
    summary:hover { background: none; }
    .tri { display: none; }
    section.year { break-inside: avoid-page; }
  }
</style>
</head>
<body>
  <h1>${t.titleDetailed}</h1>
  <p class="subtitle">${t.subtitleDetailed}</p>
  <p class="count">${t.countLine(studies.length)}</p>
  <hr class="rule" />
  <div class="controls">
    <button type="button" onclick="document.querySelectorAll('details.study').forEach(function(d){d.open=true})">${t.expandAll}</button>
    <button type="button" onclick="document.querySelectorAll('details.study').forEach(function(d){d.open=false})">${t.collapseAll}</button>
  </div>
${sections}
  <p class="footer">${t.footer}</p>
</body>
</html>`;
}

async function main() {
  const studies = await collect();
  mkdirSync('tmp/forschung-pdf', { recursive: true });
  writeFileSync('tmp/forschung-pdf/all-research-en.html', renderHtml('en', studies), 'utf-8');
  writeFileSync('tmp/forschung-pdf/all-research-de.html', renderHtml('de', studies), 'utf-8');
  writeFileSync('tmp/forschung-pdf/all-research-detailed-en.html', renderDetailedHtml('en', studies), 'utf-8');
  writeFileSync('tmp/forschung-pdf/all-research-detailed-de.html', renderDetailedHtml('de', studies), 'utf-8');
  const withDoi = studies.filter((s) => s.doi).length;
  const withAbs = studies.filter((s) => s.abstractEn).length;
  console.log(`Collected ${studies.length} studies (${withDoi} with DOI link, ${withAbs} with summary).`);
  console.log('Wrote concise + detailed HTML (en/de) to tmp/forschung-pdf/');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
