import { SiteChrome } from "@/components/site/SiteChrome";
import { copyText } from "@/lib/copy-text";
import type { NativeRouteProps } from "./registry";

import { Sections } from "@/components/site/Sections";

import { uiStringsFor } from "@/lib/ui-strings";

// A policy page: its title, one lead line, then its clauses in the order the owner set.
export function LegalPage({ content, config, language }: LegalProps) {
  const ui = uiStringsFor(language);
  return (
    <SiteChrome config={config}>
      <article className="ss-section ss-lines ss-inner-hero">
        <div className="ss-container">
          <h1 className="inner-title">{content.h1}</h1>
          {content.heroText ? <div className="inner-lead">{copyText(content.heroText, ui)}</div> : null}
        </div>
      </article>
      <Sections sections={content.sections} faq={content.faq ?? []} closingTitle={ui.closingTitle} closingLabel={ui.closingLabel} toolId="profile-scorer" />
    </SiteChrome>
  );
}

export type LegalProps = {
  content: import("@/lib/content").PageContent;
  config: import("@/lib/site-config").SiteConfig;
  language: string;
};
