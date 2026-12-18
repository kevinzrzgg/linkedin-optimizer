"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Fragment, type ReactNode } from "react";
import { Footer, Header } from "@/components/Layout";
import type { SiteConfig } from "@/lib/site-config";
import { uiStringsFor } from "@/lib/ui-strings";

type LinkLike = { label: string; href: string };

function samePage(pathname: string, href: string): boolean {
  const p = pathname.replace(/\/+$/, "") || "/";
  const h = href.replace(/\/+$/, "") || "/";
  return p === h;
}

function SiteLink({ href, label, pathname }: LinkLike & { pathname: string }) {
  const current = samePage(pathname, href);
  return (
    <Link href={href} aria-current={current ? "page" : undefined} className="ss-chrome-link" data-current={current || undefined}>
      {label}
    </Link>
  );
}

/** The brand mark from the config, the nav as one row, and nothing else: a free tool has no account and no cart. */
export function SiteHeader({ config, currentPath }: { config: SiteConfig; currentPath?: string }) {
  const ui = uiStringsFor(config.language);
  const pathname = currentPath ?? usePathname() ?? "/";
  const links: LinkLike[] = config.nav.filter((l) => l.label !== "Contact");
  const contact = config.nav.find((l) => l.href === "/contact/") ?? { label: "Contact", href: "/contact/" };
  return (
    <Header
      className="site-header"
      menuLabel={ui.menuLabel}
      brand={
        <Link href="/" className="ss-brand" aria-label={config.brandName}>
          {config.brandLogo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={config.brandLogo} alt="" width="28" height="28" className="ss-brand-mark" />
          ) : null}
          <span>{config.brandName}</span>
        </Link>
      }
      links={
        <>
          {links.map((l) => (
            <SiteLink key={l.href} {...l} pathname={pathname} />
          ))}
          <SiteLink {...contact} pathname={pathname} />
        </>
      }
    />
  );
}

export function SiteFooter({ config }: { config: SiteConfig }) {
  const ui = uiStringsFor(config.language);
  const groups = config.footerGroups ?? [];
  return (
    <Footer
      className="site-footer"
      smallprint={
        <>
          <p>{config.footerNote}</p>
          <p>{ui.footerNote}</p>
        </>
      }
    >
      {groups.map((g) => (
        <div className="ss-footer-group" key={g.title}>
          <h2>{g.title}</h2>
          <ul>
            {g.links.map((l) => (
              <li key={l.href}>
                <Link href={l.href}>{l.label}</Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </Footer>
  );
}

/** Every page's shell: skip link, header, the page, footer. */
export function SiteChrome({ config, children }: { config: SiteConfig; children: ReactNode }) {
  const ui = uiStringsFor(config.language);
  return (
    <Fragment>
      <a className="ss-skip" href="#main">{ui.skip}</a>
      <SiteHeader config={config} />
      <main id="main">{children}</main>
      <SiteFooter config={config} />
      
    </Fragment>
  );
}

function listOrParagraph(block: string): ReactNode {
  const ordered = /^\d+\.\s/.test(block);
  const Tag = ordered ? "ol" : "ul";
  const lines = block.split("\n").filter((l) => /^\s*(-|\d+\.)\s/.test(l));
  if (!lines.length) return <p>{inline(block)}</p>;
  return (
    <Tag>
      {lines.map((l, i) => (
        <li key={i}>{inline(l.replace(/^\s*(-|\d+\.)\s/, ""))}</li>
      ))}
    </Tag>
  );
}

function inline(text: string): ReactNode {
  const parts = text.split(/(\[[^\]]+\]\([^)]+\)|\*\*[^*]+\*\*)/g);
  return parts.map((part, i) => {
    const link = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if (link) {
      return link[2].startsWith("/") ? (
        <Link key={i} href={link[2]}>{link[1]}</Link>
      ) : (
        <a key={i} href={link[2]} rel="noopener noreferrer">{link[1]}</a>
      );
    }
    const bold = part.match(/^\*\*([^*]+)\*\*$/);
    return bold ? <strong key={i}>{bold[1]}</strong> : part;
  });
}
