import { copyText } from "@/lib/copy-text";
import Link from "next/link";
import { Faq, Section } from "@/components/Layout";
import type { PageSection } from "@/lib/content";


type Sec = PageSection & { band?: boolean };
type Row = NonNullable<Sec["table"]>["rows"][number];

/** A page's approved sections in their array order; each id may pick a composition. */
export function Sections({ sections, faq, faqTitle, closingTitle, closingLabel, toolId }: {
  sections: Sec[];
  faq?: { question: string; answer: string }[];
  faqTitle?: string;
  closingTitle: string;
  closingLabel: string;
  toolId: string;
}) {
  return (
    <>
      {sections.map((s) => <PageSectionView key={s.id} s={s} />)}
      {faq?.length ? (
        <Section id="faq" title={faqTitle ?? "Questions"} className="ss-faq-section">
          <Faq items={faq.map((f, i) => ({ key: String(i), question: f.question, answer: copyText(f.answer) }))} />
        </Section>
      ) : null}
      <Section id="closing" title={closingTitle} className="ss-closing-section">
        <Link className="ss-primary ss-closing-link" href={`#${toolId}`}>{closingLabel}</Link>
      </Section>
    </>
  );
}

export function PageSectionView({ s }: { s: Sec }) {
  const items = s.items ?? [];
  const table = s.table;
  return (
    <Section id={s.id} title={s.title} lead={s.body ? <span>{s.body}</span> : undefined} className={`ss-section ss-section-${s.id}`}>
      {s.steps?.length ? <ol className="ss-steps">{s.steps.map((st, i) => <li key={i}><h3>{st.title}</h3><div>{copyText(st.body)}</div></li>)}</ol> : null}
      {items.length ? (
        <ul className="ss-item-list">
          {items.map((it, i) => (
            <li key={it.title ?? i}>
              {it.title ? <h3>{it.title}</h3> : null}
              {it.body ? <div>{copyText(it.body)}</div> : null}
            </li>
          ))}
        </ul>
      ) : null}
      {table?.rows?.length ? (
        <div className="ss-scroll">
          {table.lastCheckedAt ? <p className="ss-table-date"><time dateTime={table.lastCheckedAt}>{table.lastCheckedAt}</time></p> : null}
          <table className="ss-table">
            {table.caption ? <caption>{table.caption}</caption> : null}
            <thead><tr>{table.columns.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
            <tbody>{table.rows.map((r: Row, i: number) => <tr key={i}>{r.cells.map((c: string, j: number) => (j === 0 ? <th scope="row" key={j}>{c}</th> : <td key={j}>{c}</td>))}</tr>)}</tbody>
          </table>
        </div>
      ) : null}
      {s.image?.src ? (
        <figure className="ss-figure">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={s.image.src} alt={s.image.alt} loading="lazy" width="960" height="640" />
          {s.image.caption ? <figcaption>{s.image.caption}</figcaption> : null}
        </figure>
      ) : null}
    </Section>
  );
}
