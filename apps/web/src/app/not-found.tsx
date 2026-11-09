import Link from "next/link";
import type { Metadata } from "next";
import { ProductShell } from "../components/layout/ProductShell";

export const metadata: Metadata = {
  title: "Không tìm thấy trang | IELTS Water",
};

export default function NotFound() {
  return (
    <ProductShell>
      <section className="mx-auto flex max-w-xl flex-col items-center px-6 py-24 text-center">
        <p className="text-sm font-semibold uppercase tracking-widest text-cyan-700">404</p>
        <h1 className="mt-3 text-3xl font-extrabold text-slate-900">Không tìm thấy trang này</h1>
        <p className="mt-3 text-base leading-relaxed text-slate-600">
          Đường dẫn có thể đã bị đổi hoặc bài học không còn tồn tại. Hãy quay lại danh sách để chọn bài khác.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link href="/" className="rounded-lg bg-cyan-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-cyan-800">
            Về trang chủ
          </Link>
          <Link href="/reading" className="rounded-lg border border-slate-300 px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">
            Xem danh sách bài Reading
          </Link>
        </div>
      </section>
    </ProductShell>
  );
}
