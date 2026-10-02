"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getExaminerScript, type ExaminerScript } from "../../../lib/api/speakingClient";
import { useAccount } from "../../auth/AccountProvider";
import { ProductShell } from "../../layout/ProductShell";
import { SpeakingPageFrame, SpeakingPageHeader, SpeakingSignInPrompt } from "../SpeakingPageHeader";
import { ExaminerRoom } from "./ExaminerRoom";

type LoadState = { kind: "loading" } | { kind: "error" } | { kind: "ready"; script: ExaminerScript };

/** AI-05 — one mock test taken with the AI examiner. Signed-in learners only. */
export function ExaminerPage({ slug }: { slug: string }) {
  const { state: account } = useAccount();

  return (
    <ProductShell>
      <SpeakingPageFrame narrow>
        <Link href="/speaking/examiner" className="text-sm font-bold text-cyan-700 hover:underline">
          ← Chọn đề khác
        </Link>
        {account.status === "loading" ? <p className="mt-4 text-sm text-slate-500">Đang tải…</p> : null}
        {account.status === "signed-out" ? (
          <div className="mt-4">
            <SpeakingSignInPrompt message="Đăng nhập để thi Speaking với giám khảo AI và lưu bản ghi của bạn." />
          </div>
        ) : null}
        {account.status === "signed-in" ? <Loaded slug={slug} /> : null}
      </SpeakingPageFrame>
    </ProductShell>
  );
}

function Loaded({ slug }: { slug: string }) {
  const [state, setState] = useState<LoadState>({ kind: "loading" });

  useEffect(() => {
    let cancelled = false;
    void getExaminerScript(slug).then((result) => {
      if (!cancelled) setState(result.ok ? { kind: "ready", script: result.data } : { kind: "error" });
    });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  if (state.kind === "loading") return <p className="mt-4 text-sm text-slate-500">Đang chuẩn bị đề thi…</p>;
  if (state.kind === "error") return <p className="mt-4 text-sm text-rose-700">Không tìm thấy đề thi này.</p>;

  return (
    <>
      <div className="mt-4">
        <SpeakingPageHeader eyebrow="IELTS Speaking · Giám khảo AI" title={state.script.test.title} />
      </div>
      <ExaminerRoom script={state.script} />
    </>
  );
}
