import type { ComponentType } from "react";
import type { Route, SiteConfig } from "../../lib/site-config";
import type { PageContent } from "../../lib/content";
import { HomePage } from "./HomePage";
import { PricingPage } from "./PricingPage";
import { ContactPage } from "./ContactPage";
import { PrivacyPage, TermsPage, RefundPage, CookiesPage } from "./LegalPages";

export type NativeRouteProps = {
  route: Route;
  content: PageContent;
  config: SiteConfig;
  language?: string;
};

export const nativeRoutes: Record<string, ComponentType<NativeRouteProps>> = {
  "/": HomePage,
  "/pricing/": PricingPage,
  "/contact/": ContactPage,
  "/privacy/": PrivacyPage,
  "/terms/": TermsPage,
  "/refund/": RefundPage,
  "/cookies/": CookiesPage,
};
