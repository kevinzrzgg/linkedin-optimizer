import { SiteChrome } from "@/components/site/SiteChrome";
import { Sections } from "@/components/site/Sections";
import { ScorerTool } from "@/components/site/ScorerTool";
import type { SiteConfig } from "@/lib/site-config";
import type { PageContent } from "@/lib/content";
import { uiStringsFor } from "@/lib/ui-strings";

export function HomePage({ config, content }: { config: SiteConfig; content: PageContent }) {
  const ui = uiStringsFor(config.language);
  return (
    <SiteChrome config={config}>
      <div className="home-hero">
        <h1 className="home-title">{content.h1}</h1>
        <ScorerTool ui={ui} />
      </div>
      <Sections
        sections={content.sections}
        faq={content.faq}
        closingTitle={ui.run}
        closingLabel={ui.run}
        toolId="profile-scorer"
      />
    </SiteChrome>
  );
}
export default HomePage;
