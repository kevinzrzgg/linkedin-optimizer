import type { NativeRouteProps } from "./registry";
import { SiteChrome } from "@/components/site/SiteChrome";
import { copyText } from "@/lib/copy-text";
import { Sections } from "@/components/site/Sections";
import ContactForm from "@/components/site/ContactForm";
import { uiStringsFor } from "@/lib/ui-strings";

export function ContactPage({ content, config, language }: NativeRouteProps) {
  const ui = uiStringsFor(language);
  const [formSection, ...rest] = content.sections;
  return (
    <SiteChrome config={config}>
      <article className="ss-section ss-lines ss-inner-hero">
        <div className="ss-container">
          <h1 className="inner-title">{content.h1}</h1>
          {content.heroText ? <div className="inner-lead">{copyText(content.heroText, ui)}</div> : null}
        </div>
      </article>
      <section className="ss-section ss-lines contact-band">
        <div className="ss-container contact-grid">
          <div className="contact-copy">
            <h2>{formSection?.title ?? ""}</h2>
            {formSection?.body ? <div>{copyText(formSection.body, ui)}</div> : null}
          </div>
          <ContactForm ui={ui} />
        </div>
      </section>
      <Sections sections={rest} faq={content.faq ?? []} closingTitle={ui.closingTitle} closingLabel={ui.closingLabel} toolId="profile-scorer" />
    </SiteChrome>
  );
}
