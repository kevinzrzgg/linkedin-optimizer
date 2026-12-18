import { SiteChrome } from "@/components/site/SiteChrome";
import { copyText } from "@/lib/copy-text";
import type { NativeRouteProps } from "./registry";

import { Sections } from "@/components/site/Sections";
import { Plans, PlanCard } from "@/components/Layout";
import { uiStringsFor } from "@/lib/ui-strings";

// Plans are read from the approved copy: the price is whatever the card's own words state.
const PERIOD: Record<string, string> = { Pro: "/mo", "10 Rewrites": "once" };

export function PricingPage({ content, config, language }: NativeRouteProps) {
  const ui = uiStringsFor(language);
  const plansSection = content.sections.find((s) => s.id === "plans");
  const rest = content.sections.filter((s) => s.id !== "plans");
  // Monthly cards: the yearly price is stated on the Pro card's terms.
  const items = (plansSection?.items ?? []).filter((i) => i.title !== "Pro (yearly)");
  return (
    <SiteChrome config={config}>
      <article className="ss-section ss-lines ss-inner-hero">
        <div className="ss-container">
          <h1 className="inner-title">{content.h1}</h1>
          {content.heroText ? <div className="inner-lead">{copyText(content.heroText, ui)}</div> : null}
        </div>
      </article>
      {plansSection ? (
        <section className="ss-section ss-lines" id="plans">
          <div className="ss-container">
            <h2>{plansSection.title}</h2>
            <div className="section-lead">{copyText(plansSection.body, ui)}</div>
            <Plans>
              {items.map((item) => {
                const price = /\$[\d.]+/.exec(item.body)?.[0] ?? "";
                const rest = item.body.replace(/^\$[\d.]+\.\s*/, "");
                const features = rest.split(/(?<=\.)\s+/).filter(Boolean);
                const name = item.title;
                const paid = name !== "Free";
                return (
                  <PlanCard
                    key={name}
                    name={name}
                    price={price}
                    period={PERIOD[name] ?? ""}
                    terms={features.shift()}
                    features={features}
                    action={paid ? <span className="plan-soon">{ui.comingSoon}</span> : <a className="ss-btn ss-btn-primary" href="/#profile-scorer">{content.ctas?.[0]?.label ?? ui.closingLabel}</a>}
                    featured={name === "Pro"}
                  >
                    {null}
                  </PlanCard>
                );
              })}
            </Plans>
          </div>
        </section>
      ) : null}
      <Sections sections={rest} faq={content.faq ?? []} closingTitle={ui.closingTitle} closingLabel={ui.closingLabel} toolId="profile-scorer" />
    </SiteChrome>
  );
}
