import type { NativeRouteProps } from "./registry";
import { LegalPage } from "./LegalPage";

type Lang = NativeRouteProps & { language?: string };

const pick = (p: Lang) => ({ content: p.content, config: p.config, language: p.language ?? p.config.language });

export function PrivacyPage(p: Lang) { return <LegalPage {...pick(p)} />; }
export function TermsPage(p: Lang) { return <LegalPage {...pick(p)} />; }
export function RefundPage(p: Lang) { return <LegalPage {...pick(p)} />; }
export function CookiesPage(p: Lang) { return <LegalPage {...pick(p)} />; }
