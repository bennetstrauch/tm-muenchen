# ADR 0015 — Funnel-Videos: Cloudflare R2 + WebVTT-Untertitel als Player-Overlay

## Status
Accepted

## Kontext
Der Funnel (`/neugierig`) zeigt zum Start ca. 6 Minuten eigenes Video (8 Clips, Hochformat). Später kommen Erfahrungsvideos, Videos für weitere Punkte und mehrere Sprachen dazu. Die Videos starten stumm (Instagram-In-App-Browser), deshalb sind Untertitel Pflicht. Das Team will den Untertitel-Stil später global ändern können, ohne aufwendig neu zu rendern.

Budget: Ziel 0–5 €/Monat, harte Grenze ~20 €.

## Entscheidungen

### 1. Hosting auf Cloudflare R2 statt Vercel/Supabase
Die Videos liegen als 720p-H.264-MP4 (faststart, ca. 3–5 MB/Min.) in einem R2-Bucket mit öffentlicher Domain. Bei R2 kostet ausgehender Datenverkehr nichts, bis 10 GB Speicher ist es kostenlos.

### 2. Untertitel als WebVTT, vom eigenen Player als HTML-Overlay gerendert
Pro Video und Sprache gibt es eine `.vtt`-Datei. Der Player legt den aktiven Text als HTML über das Video; der Stil kommt aus einer zentralen CSS-Stelle. Weitere Sprachen sind nur zusätzliche `.vtt`-Dateien. Eingebrannt wird nur für Exporte, die direkt auf Instagram gepostet werden, per Skript aus denselben VTT-Dateien.

## Optionen abgewogen

| Frage | Gewählt | Verworfen |
|---|---|---|
| Hosting | R2 (0 € Egress) | Vercel `public/` (sprengt die Bandbreite des Free-Tiers), Supabase Storage (kleines Egress-Kontingent), Bunny Stream (~1 €/Monat, adaptives Streaming; bleibt die Ausweichlösung, falls die Ladezeiten im In-App-Browser schlecht sind) |
| Untertitel | VTT-Overlay | Eingebrannt (jede Stiländerung = alle Videos neu rendern, jede Sprache = eigene Videodateien) |

## Konsequenzen
- Ein eigener, kleiner Player ist nötig (Overlay, Fortschrittsbalken, Ton-Knopf, Überspringen). Native `<track>`-Darstellung reicht für das Styling nicht.
- Video-URLs zeigen auf eine externe Domain. Die CSP bzw. `next.config` muss sie erlauben.
- Wechsel zu Bunny Stream bleibt möglich: Nur die Video-URL-Quelle ändert sich, VTT und Player bleiben.
