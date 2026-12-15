import PageClient from "@/components/page-client";
import WhyTm from "@/components/why-tm";
import HowItWorks from "@/components/how-it-works";
import WasAndereSagen from "@/components/was-andere-sagen";
import Testimonials from "@/components/testimonials";
import Events from "@/components/events";
import HervorgehobeneVeranstaltung from "@/components/hervorgehobene-veranstaltung";
import InfoabendPreview from "@/components/infoabend-preview";
import WissenschaftSection from "@/components/wissenschaft";
import Teachers from "@/components/teachers";
import AbschlussCta from "@/components/abschluss-cta";
import { getEvents, formatNextDates } from "@/lib/events";
import { getTestimonials } from "@/content";
import { getCurrentTenant } from "@/lib/tenant";
import { getTeachers } from "@/lib/teachers";
import { getLocale } from "next-intl/server";
import type { ThemeKey } from "@/content";

export default async function ThemePage({ theme }: { theme: ThemeKey }) {
  const [tenant, locale] = await Promise.all([getCurrentTenant(), getLocale()]);
  const [events, teachersRaw] = await Promise.all([
    getEvents(tenant.tmw_center_ids),
    tenant.show_teachers ? getTeachers(locale, tenant) : Promise.resolve([]),
  ]);
  const teachers = [...teachersRaw].sort(() => Math.random() - 0.5);
  const nextDates = formatNextDates(events, 2, locale);

  return (
    <main>
      <PageClient
        initialTheme={theme}
        nextDates={nextDates}
        conversionSlot={<><HervorgehobeneVeranstaltung /><InfoabendPreview /><Events events={events} plzAbfrage={tenant.plz_abfrage} trackWithoutConsent={tenant.track_without_consent} /></>}
      />
      <Testimonials testimonials={getTestimonials(theme)} />
      <WhyTm />
      <WasAndereSagen />
      <WissenschaftSection />
      {tenant.show_teachers && <Teachers teachers={teachers} centerName={tenant.center_banner_label ?? `TM Center ${tenant.city}`} />}
      <HowItWorks />
      <AbschlussCta />
    </main>
  );
}
