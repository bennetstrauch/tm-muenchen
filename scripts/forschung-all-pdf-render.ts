// Run: npx tsx scripts/forschung-all-pdf-render.ts
// Prints the generated HTML files to PDF with Playwright's Chromium. The detailed
// files use collapsible <details>; for the PDF we force every one open so all
// summaries print (open=true also below via addStyleTag isn't enough — <details>
// visibility is driven by the `open` attribute, so we set it on the DOM).
import { chromium } from 'playwright';
import { pathToFileURL } from 'url';
import { resolve } from 'path';

const jobs = [
  { html: 'tmp/forschung-pdf/all-research-en.html', pdf: 'tmp/forschung-pdf/TM-All-Research-2000-2026.pdf', openAll: false },
  { html: 'tmp/forschung-pdf/all-research-de.html', pdf: 'tmp/forschung-pdf/TM-Gesamte-Forschung-2000-2026.pdf', openAll: false },
  { html: 'tmp/forschung-pdf/all-research-detailed-en.html', pdf: 'tmp/forschung-pdf/TM-All-Research-2000-2026-Summaries.pdf', openAll: true },
  { html: 'tmp/forschung-pdf/all-research-detailed-de.html', pdf: 'tmp/forschung-pdf/TM-Gesamte-Forschung-2000-2026-Zusammenfassungen.pdf', openAll: true },
];

async function main() {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  for (const job of jobs) {
    await page.goto(pathToFileURL(resolve(job.html)).href, { waitUntil: 'networkidle' });
    if (job.openAll) {
      await page.evaluate(() => document.querySelectorAll('details').forEach((d) => (d.open = true)));
    }
    await page.pdf({ path: job.pdf, format: 'A4', printBackground: true });
    console.log(`Wrote ${job.pdf}`);
  }
  await browser.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
