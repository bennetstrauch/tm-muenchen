import { getTranslations } from "next-intl/server";
import { getCurrentTenant } from "@/lib/tenant";
import { getHervorgehobeneVeranstaltung } from "@/lib/veranstaltungen";
import MeditierendenEvents from "./meditierenden-events";

export default async function HervorgehobeneVeranstaltung() {
  const tenant = await getCurrentTenant();
  const event = await getHervorgehobeneVeranstaltung(tenant.tenant);
  if (!event) return null;
  const t = await getTranslations("HervorgehobeneVeranstaltung");

  return (
    <section className="bg-white px-5 py-10" aria-label={t("eyebrow")}>
      <div className="max-w-2xl md:max-w-4xl mx-auto">
        <p className="text-center text-[0.65rem] tracking-[0.3em] uppercase text-[#3D5573] mb-6">
          {t("eyebrow")}
        </p>
        <MeditierendenEvents events={[event]} />
      </div>
    </section>
  );
}
