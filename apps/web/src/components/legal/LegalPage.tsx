import Link from "next/link";
import { LEGAL_LAST_UPDATED, type LegalSection } from "../../data/legal/legalContent";

const POLICIES = [
  { id: "privacy", href: "/privacy", label: "Chính sách quyền riêng tư" },
  { id: "terms", href: "/terms", label: "Điều khoản sử dụng" },
  { id: "ai", href: "/ai-policy", label: "Chính sách sử dụng AI" },
] as const;

/**
 * DOC-06 — one layout for every legal page (privacy, terms, AI policy).
 *
 * A server component: there is nothing interactive here, so there is no
 * reason to ship it as client JavaScript. Two near-identical page components
 * would also be two places for the date and the cross-link to drift.
 */
export function LegalPage({
  title,
  intro,
  sections,
  current,
}: {
  title: string;
  intro: string;
  sections: LegalSection[];
  /** Which policy this is; the others are linked at the end. */
  current: (typeof POLICIES)[number]["id"];
}) {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-12">
      <h1 className="text-2xl font-bold text-slate-900">{title}</h1>
      <p className="mt-2 text-sm text-slate-600">{intro}</p>
      {/* A legal notice with no date is one nobody can tell is current. */}
      <p className="mt-1 text-xs text-slate-500">Cập nhật lần cuối: {LEGAL_LAST_UPDATED}</p>

      <div className="mt-10 space-y-8">
        {sections.map((section) => (
          <section key={section.heading}>
            <h2 className="text-base font-semibold text-slate-900">{section.heading}</h2>

            {section.paragraphs?.map((paragraph, index) => (
              <p key={index} className="mt-2 text-sm leading-relaxed text-slate-700">
                {paragraph}
              </p>
            ))}

            {section.bullets ? (
              <ul className="mt-2 space-y-1.5">
                {section.bullets.map((bullet, index) => (
                  <li key={index} className="flex gap-2 text-sm leading-relaxed text-slate-700">
                    <span aria-hidden className="mt-0.5 text-slate-400">
                      •
                    </span>
                    <span>{bullet}</span>
                  </li>
                ))}
              </ul>
            ) : null}
          </section>
        ))}
      </div>

      <div className="mt-12 flex flex-wrap gap-4 border-t border-slate-200 pt-6 text-sm">
        {POLICIES.filter((policy) => policy.id !== current).map((policy) => (
          <Link key={policy.id} href={policy.href} className="font-medium text-cyan-700 hover:underline">
            {policy.label} →
          </Link>
        ))}
        <Link href="/settings#policies" className="text-slate-500 hover:text-slate-900">
          Cài đặt
        </Link>
        <Link href="/" className="text-slate-500 hover:text-slate-900">
          Về trang chủ
        </Link>
      </div>
    </main>
  );
}
