# Funnel structure (grilling complete, 5 rounds)

Graphic: `funnel-pfade.html` (artifact https://claude.ai/artifact/VDa7ag6dPg1j7x6stWYiwV).

Based on slide 2 of `AdFunnelFromInsta.pptx`. Terms are defined in the repo-root `CONTEXT.md` (section "Funnel"), videos in `VIDEOS.md`, screens in `SCREENS.md`.

**Single source of truth:** all funnel *text* (planning, decisions, scripts, glossary) lives here in `docs/funnel/` and in `CONTEXT.md`. Only *media* stays in OneDrive `TM-Lehrer/ad/Funnel/`: `Videos/` (raw MOV + transcripts), `Cuts/`, `Screens/`, `AdFunnelFromInsta.pptx`. Never keep a second copy of these docs in OneDrive.

```
                    ┌─────────────────────────────────────────────┐
  Ad / link ──────▶ │ THEMEN-MENÜ  "Neugierig? Worüber möchtest   │
  (any source)      │  du gerne mehr wissen?"                     │
                    └──┬───────────┬──────────────┬───────────┬───┘
                       │           │              │           │
     ┌─────────────────┘           │              │           └──────────────┐
     ▼                             ▼              ▼                          ▼
 UNTERSCHIED                 LEBEN VERBESSERN   EINZIGARTIG               WOHER
 V1 "TM ist einzigartig…"    V5 "Ruhevolle      V6 "8 Punkte"             V8 / V8b
     │                          Wachheit"           │                     "Woher kommt TM?"
     ▼                             │                ▼                          │
 MEDITIERT-FRAGE                   ▼            PUNKTE-MENÜ (8)                ▼
  ├ Noch nie ──▶ V2 ─▶ V3      EFFEKTE-FRAGE     ├ Persönlich unterrichtet ▶ V7   ? Folgefrage
  ├ Schon mal ─┐                (multiple         ├ Ruhevolle Wachheit ─────▶ V5   "Warum freundlich
  └ Klar, oft ─┴▶ V4             choice)          └ 6 more points ────────▶ ?      gegenüber allen
     │                             │                    │                        Kulturen &
     ▼                             ▼                    ▼                        Religionen?"
     ?                             ?                    ?                          ?
     └──────────────┬──────────────┴────────────────────┴──────────────────────────┘
                    ▼
        ANMELDUNG Info-Vortrag  /  individuelle Anfrage
        (small: "mehr erfahren" → Webseite)
        On every screen: "← Andere Frage ansehen" back to the Themen-Menü
```

## Decided
- Start = Themen-Menü with 4 Themen (no Einstiegsfrage before it).
- The Meditiert-Frage belongs to the Pfad "Unterschied" and is not the funnel's entry point.
- Goal = Anmeldung for the Infogespräch plus the option of an individuelle Anfrage (as in the current form), with a small link to the website.
- Own build on the tm-muenchen domain, used as the entry point for all channels (Instagram, Facebook, other).
- Design: cream background + navy cards as the starting style. The design must be easy to swap out later (styles separate from content).
- Figures: "seit über 70 Jahren" (Maharishi was already teaching in India before 1958), 12 million people.
- Unterschied: V2+V3 or V4 → continue to the **Effekte-Frage**.
- Effekte-Frage → **Ergebnisseite** (Erfahrungs-Teaser, optional Erfahrungsvideo, optional study). For the MVP: placeholder with 1–2 sentences.
- Punkte-Menü: 6 points without video get text placeholders.
- Woher: V8 → Offenheits-Frage as an expandable text answer (placeholder).
- Abschluss-Seiten (list screens) at the end of every Pfad, with Anmeldung + "Andere Frage ansehen".
- A **Content-folgt-Marker** at every current end of a Pfad.
- Question screens with a **Tier-Hintergrund** (elephant, cartoon style, not kitschy).
- Videos autoplay muted with a clear sound button. Subtitles always; their style must be changeable globally. Multilingual later.
- CTA wording: **Infogespräch** ("Direkt zum kostenlosen Infogespräch →").
- Unterschied: after V3/V4 comes the **Zwischenseite "Kein Konzentrieren."**, then "Weiter" to the Effekte-Frage (trial run, we'll see how it works).
- Ergebnisseite with several effects: **one section per selected effect, in the order they were clicked**, visually separated. MVP: 1–2 placeholder sentences per effect.
- "Andere Frage ansehen" → Themen-Menü: Themen already visited are **greyed out but still clickable** (the video plays again).
- Videos have a **progress bar** in the style of the orange progress bar from the screens (fills from left to right).
- Route: **`/neugierig`** (alternative `/interaktiv`). The hidden "Interaktive Tour starten" button on `/entdecken` will link to it later.
- Baum des Lebens: separate in the MVP, Content-folgt-Marker on the Pfad "Leben verbessern", can be shown later.
- Subtitles: **WebVTT, shown as an overlay by the player**, style via CSS globally, other languages = more files. Burned in only for direct Instagram exports.
- Video hosting: **Cloudflare R2**, 720p MP4.
- Tracking: Pfad + answers saved with the Anmeldung in Supabase (non-fatal), anonymous step events for drop-off analysis, Meta consent-gated as before.
- Anmeldung: the existing components (Terminliste, form, Individueller Info-Termin) as the funnel's last page.
- Texts in `messages/de.json` (Texte tab + auto-translation). Video assignment in code.
- Video progress bar: a separate thin bar on the video's top edge, possibly in a complementary colour. The funnel progress bar stays as it is.
- Visited Themen only stay greyed out during the current visit (sessionStorage).
- Themen-Menü on return: headline "Was möchtest du als Nächstes wissen?" + a clear button to the Infogespräch.
- Long Ergebnisseite: all selected effects, kept short + the existing **StickyCta**.
- **Skip video:** a clear arrow on the video. Anyone who skips gets a **Kurzfassung** (most important points, in the screen design) and then the Folgefrage.
- Effekte-Frage: wording from the screen (Weniger Stress & Angst, Besserer Schlaf, Energie & Gesundheit, Fokus & Kreativität, Persönliches Wachstum, Harmonische Beziehungen, Mehr Lebensfreude, Bewusstseinserweiterung, Weltfrieden).
- Placeholder sentences for the Ergebnisseite: taken from the tm-muenchen theme pages where possible (+ "Mehr dazu" link), otherwise own drafts. **Every placeholder is visibly marked "noch zu überarbeiten".**
- Each step has its own URL (`/neugierig/woher`, `/neugierig/unterschied/noch-nie` …).
- Elephant: placeholder illustration for the MVP (e.g. Pixabay, licence allows commercial use without credit). Later drawn in the same style as the Baum des Lebens.
- Funnel is the same for all centers. Only city, dates and form recipient vary per center.

- Kurzfassung = summary of exactly that video (in its own words). Abschluss-Seite = benefit of the whole Thema. Shorten duplicates in the Kurzfassung.
- **All** videos can be skipped, each with its own Kurzfassung (one shared pattern).
- Content-folgt-Marker and the "noch zu überarbeiten" marking are only visible in preview mode (`?tm-preview`). Visitors see the placeholder texts without any marking.
- V8 keeps "75 Jahre" for now and will be fixed later.

## Phases
1. **MVP** (build and test internally): 4 Pfade with the existing 8 videos, Kurzfassungen, Folgefragen, Zwischenseite, Ergebnisseite with placeholders, Abschluss-Seiten, Anmeldung + Individueller Info-Termin, German subtitles (WebVTT), R2, tracking, visited Themen, elephant placeholder, URL per step.
2. **Alpha** (requirement before the **ad launch**): make the placeholder pages professional, **Testimonials/Erfahrungs-Teaser, Erfahrungsvideos, studies** on the Ergebnisseite, review the routing again. **Before publishing, check the "Ideas" list below** (decide which to pick up).
3. Videos for the remaining points (6 points in the Punkte-Menü, Offenheits-Frage), check whether they're worth it.
4. More languages (subtitles + texts).
5. Later: Baum des Lebens, national version (incl. blog posts), re-record V8.

## Code structure (requirement for the spec)
The funnel is its own module, not spread across the codebase:
- All funnel code under `src/funnel/` (components, Pfad/step config, video assignment, pure logic + its tests), following the Forschung module (ADR 0012).
- Route files under `src/app/…/neugierig/` stay thin: they only render from `src/funnel/`.
- Texts in `messages/de.json` under their own `funnel` namespace.
- Shared parts (Anmeldung form, StickyCta, Kampagnen-Tracking, Meta Pixel) are reused through their existing abstractions, never copied into `src/funnel/`.
Exact folder split is settled in `/to-spec` and `/pre-impl`.

## Ideas (not planned, check before publishing)
- **Cross-links to "Einzigartig" / "Woher":** the "Einzigartig" topic is especially important. When someone finishes a Pfad (e.g. after the Effekte-Frage / Ergebnisseite), offer a targeted next step such as "Was macht TM einzigartig?" or "Woher kommt TM?" instead of only "Andere Frage ansehen". Not part of the MVP and not planned yet.

## Side note
A new website is being built at national level. The funnel might later run nationally too, and then e.g. show a matching blog post on the Ergebnisseite.

