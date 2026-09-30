import Link from "next/link";

/** The eyebrow + heading block every Speaking page opens with — same as the Listening/Writing list pages. */
export function SpeakingPageHeader({
  eyebrow = "IELTS Water Speaking",
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-8 flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0">
        <p className="text-sm font-black uppercase tracking-[0.22em] text-cyan-700">{eyebrow}</p>
        <h1 className="mt-3 text-3xl font-black tracking-tight text-slate-950 sm:text-4xl md:text-5xl">{title}</h1>
        {description ? <p className="mt-4 max-w-2xl text-lg leading-8 text-slate-600">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </div>
  );
}

export function SpeakingNavLinks() {
  return (
    <>
      <Link
        href="/speaking/progress"
        className="inline-flex rounded-2xl border border-cyan-600 px-4 py-2 text-sm font-black text-cyan-700 hover:bg-cyan-50"
      >
        Tiến độ
      </Link>
      <Link
        href="/speaking/history"
        className="inline-flex rounded-2xl border border-cyan-600 px-4 py-2 text-sm font-black text-cyan-700 hover:bg-cyan-50"
      >
        Lịch sử
      </Link>
    </>
  );
}

export function SpeakingSignInPrompt({ message }: { message: string }) {
  return (
    <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-8 text-center">
      <p className="text-base font-bold text-slate-900">{message}</p>
      <p className="mt-2 text-sm text-slate-600">
        Bản ghi âm, lịch sử và tiến độ Speaking được lưu vào tài khoản của bạn.
      </p>
      <div className="mt-5 flex flex-wrap justify-center gap-3">
        <Link href="/login" className="inline-flex rounded-2xl bg-cyan-600 px-5 py-3 text-sm font-black text-white hover:bg-cyan-700">
          Đăng nhập
        </Link>
        <Link
          href="/register"
          className="inline-flex rounded-2xl border border-cyan-600 px-5 py-3 text-sm font-black text-cyan-700 hover:bg-cyan-50"
        >
          Tạo tài khoản
        </Link>
      </div>
    </div>
  );
}

export function SpeakingPageFrame({ children, narrow = false }: { children: React.ReactNode; narrow?: boolean }) {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-950">
      <section className={`mx-auto ${narrow ? "max-w-4xl" : "max-w-6xl"} px-4 py-10 sm:px-5`}>{children}</section>
    </div>
  );
}
