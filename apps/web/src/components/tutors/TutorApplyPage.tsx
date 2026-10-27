"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ProductShell } from "../layout/ProductShell";
import { useAccount } from "../auth/AccountProvider";
import {
  deleteDocument,
  DOCUMENT_LABELS,
  contactInfoText,
  getMyApplication,
  openOwnDocument,
  SKILL_LABELS,
  startIdentity,
  STATUS_LABELS,
  submitApplication,
  updateMyApplication,
  uploadDocument,
  type DocumentKind,
  type MyApplication,
  type Skill,
  type TutorStatus,
} from "../../lib/api/tutorsClient";
import { TutorPhotoStep } from "./TutorPhotoStep";
import styles from "./Tutors.module.css";

const SKILLS = Object.keys(SKILL_LABELS) as Skill[];
const BANDS = ["5.0", "5.5", "6.0", "6.5", "7.0", "7.5", "8.0", "8.5", "9.0"];
const EDITABLE: TutorStatus[] = ["DRAFT", "CHANGES_REQUESTED", "REJECTED"];

const MISSING_LABELS: Record<string, string> = {
  photo: "Ảnh đại diện rõ mặt",
  headline: "Tiêu đề hồ sơ (ít nhất 10 ký tự)",
  bio: "Phần giới thiệu (ít nhất 80 ký tự)",
  specialties: "Ít nhất một kỹ năng bạn dạy",
  ieltsOverall: "Band IELTS overall của bạn",
  ieltsResult: "Tệp kết quả IELTS (TRF)",
  identity: "Xác minh danh tính",
};

const STATUS_TONE: Record<TutorStatus, string> = {
  DRAFT: styles.statusDraft,
  SUBMITTED: styles.statusSubmitted,
  CHANGES_REQUESTED: styles.statusChanges,
  APPROVED: styles.statusApproved,
  REJECTED: styles.statusRejected,
  SUSPENDED: styles.statusRejected,
};

type Form = { headline: string; bio: string; specialties: Skill[]; ieltsOverall: string; teachingYears: string; hourlyRateVnd: string; languages: string };

function formOf(application: MyApplication): Form {
  const profile = application.profile;
  return {
    headline: profile?.headline ?? "",
    bio: profile?.bio ?? "",
    specialties: profile?.specialties ?? [],
    ieltsOverall: profile?.ieltsOverall !== null && profile?.ieltsOverall !== undefined ? profile.ieltsOverall.toFixed(1) : "",
    teachingYears: String(profile?.teachingYears ?? 0),
    hourlyRateVnd: profile?.hourlyRateVnd ? String(profile.hourlyRateVnd) : "",
    languages: profile?.languages.join(", ") || "Tiếng Việt, English",
  };
}

/**
 * TUT-01 — /tutors/apply: one page, four steps (profile, certificate,
 * identity, submit), the review status on top. An admin approves; nothing
 * here can.
 */
export function TutorApplyPage() {
  const { state: account } = useAccount();
  const signedIn = account.status === "signed-in";
  const [application, setApplication] = useState<MyApplication | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [failed, setFailed] = useState(false);
  const [message, setMessage] = useState<{ tone: "error" | "ok"; text: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [kind, setKind] = useState<DocumentKind>("IELTS_RESULT");
  const [file, setFile] = useState<File | null>(null);

  useEffect(() => {
    if (!signedIn) return;
    let cancelled = false;
    void getMyApplication().then((result) => {
      if (cancelled) return;
      if (result.ok) {
        setApplication(result.data);
        setForm(formOf(result.data));
      } else setFailed(true);
    });
    return () => {
      cancelled = true;
    };
  }, [signedIn]);

  const apply = (next: MyApplication, text?: string) => {
    setApplication(next);
    setForm(formOf(next));
    setMessage(text ? { tone: "ok", text } : null);
  };

  const run = async (
    key: string,
    action: () => Promise<{ ok: true; data: MyApplication } | { ok: false; code?: string; message?: string; status: number | null; details?: Record<string, unknown> }>,
    success: string,
  ) => {
    setBusy(key);
    setMessage(null);
    const result = await action();
    setBusy(null);
    if (result.ok) apply(result.data, success);
    else setMessage({ tone: "error", text: result.code === "CONTACT_INFO" ? contactInfoText(result.details) : errorText(result.code, result.message) });
  };

  const profile = application?.profile ?? null;
  const status: TutorStatus = profile?.status ?? "DRAFT";
  const editable = EDITABLE.includes(status);
  const listed = status === "APPROVED" || status === "SUSPENDED";

  const save = () => {
    if (!form) return;
    const band = form.ieltsOverall ? Number(form.ieltsOverall) : null;
    void run(
      "save",
      () =>
        updateMyApplication({
          headline: form.headline,
          bio: form.bio,
          specialties: form.specialties,
          ...(listed ? {} : { ieltsOverall: band }),
          teachingYears: Number(form.teachingYears) || 0,
          hourlyRateVnd: form.hourlyRateVnd ? Number(form.hourlyRateVnd) : null,
          languages: form.languages
            .split(",")
            .map((value) => value.trim())
            .filter((value) => value.length >= 2)
            .slice(0, 6),
        }),
      "Đã lưu hồ sơ.",
    );
  };

  const upload = () => {
    if (!file) return;
    void run("upload", () => uploadDocument(kind, file), "Đã tải lên tài liệu.").then(() => setFile(null));
  };

  const verify = async () => {
    setBusy("identity");
    setMessage(null);
    const result = await startIdentity();
    setBusy(null);
    if (result.ok) window.location.assign(result.data.redirectUrl);
    else setMessage({ tone: "error", text: errorText(result.code, result.message) });
  };

  const openDocument = async (id: string) => {
    const result = await openOwnDocument(id);
    if (result.ok) window.open(result.data.url, "_blank", "noopener");
  };

  const reload = async () => {
    const result = await getMyApplication();
    if (result.ok) apply(result.data, "Đã cập nhật ảnh đại diện.");
  };

  const formReady = form !== null;
  const missing = application?.missing ?? [];
  const identityDone = profile?.identityStatus === "VERIFIED";
  const hasResult = profile?.documents.some((document) => document.kind === "IELTS_RESULT") ?? false;
  const profileDone = !missing.some((item) => ["headline", "bio", "specialties", "ieltsOverall"].includes(item));

  return (
    <ProductShell>
      <div className={styles.page}>
        <div className={`${styles.container} ${styles.narrow}`}>
          <Link href="/tutors" className={styles.back}>
            ← Tutor
          </Link>
          <h1 className={styles.name} style={{ marginTop: "0.75rem", fontSize: "2rem" }}>
            Trở thành tutor IELTS Water
          </h1>
          <p className={styles.headline}>Hồ sơ được đội IELTS Water duyệt thủ công. Bạn chỉ hiển thị với học viên sau khi đã xác minh danh tính và được kiểm tra kết quả IELTS.</p>

          {account.status === "signed-out" ? (
            <div className={`${styles.step} mt-6`}>
              <p className={styles.headline}>Đăng nhập để gửi hồ sơ tutor.</p>
              <Link href="/login" className={`${styles.primary} mt-3`}>
                Đăng nhập
              </Link>
            </div>
          ) : null}
          {failed ? <p className={`${styles.error} mt-6`}>Chưa tải được hồ sơ của bạn.</p> : null}

          {application && form ? (
            <>
              <div className={`${styles.status} ${STATUS_TONE[status]}`}>
                <strong>{profile ? STATUS_LABELS[status] : "Chưa có hồ sơ"}</strong>
                <span>
                  {status === "SUBMITTED"
                    ? "Đội IELTS Water đang xem hồ sơ và sẽ email để hẹn phỏng vấn video. Bạn nhận thông báo khi có kết quả."
                    : status === "APPROVED"
                      ? "Bạn đang hiển thị trong danh sách tutor."
                      : status === "SUSPENDED"
                        ? "Hồ sơ đang tạm ẩn khỏi danh sách."
                        : "Hoàn thành các bước dưới đây rồi gửi duyệt."}
                </span>
                {profile?.reviewNote && status !== "SUBMITTED" ? <span style={{ width: "100%" }}>💬 Lời nhắn từ người duyệt: “{profile.reviewNote}”</span> : null}
                {status === "APPROVED" && profile ? (
                  <Link href={`/tutors/${profile.id}`} className={styles.secondary}>
                    Xem trang của tôi
                  </Link>
                ) : null}
              </div>
              {message ? <p className={`${message.tone === "error" ? styles.error : styles.notice} mt-4`}>{message.text}</p> : null}

              <div className={styles.steps}>
                <TutorPhotoStep done={application.hasPhoto} number={1} onChanged={reload} />

                <section className={styles.step}>
                  <div className={styles.stepHead}>
                    <span className={`${styles.stepNumber} ${profileDone ? styles.stepDone : ""}`}>{profileDone ? "✓" : 2}</span>
                    <h2 className={styles.stepTitle}>Hồ sơ giảng dạy</h2>
                  </div>
                  <fieldset disabled={!editable && !listed} className="flex flex-col gap-4">
                    <label className={styles.field}>
                      <span className={styles.label}>Tiêu đề</span>
                      <input
                        className={styles.input}
                        maxLength={120}
                        placeholder="VD: IELTS Writing coach, band 8.0"
                        value={form.headline}
                        onChange={(event) => setForm({ ...form, headline: event.target.value })}
                      />
                    </label>
                    <label className={styles.field}>
                      <span className={styles.label}>Giới thiệu</span>
                      <textarea
                        className={styles.textarea}
                        maxLength={4000}
                        placeholder="Kinh nghiệm, cách bạn dạy, học viên phù hợp…"
                        value={form.bio}
                        onChange={(event) => setForm({ ...form, bio: event.target.value })}
                      />
                      <span className={styles.hint}>{form.bio.trim().length}/80 ký tự tối thiểu</span>
                    </label>
                    <div className={styles.field}>
                      <span className={styles.label}>Kỹ năng bạn dạy</span>
                      <div className={styles.skillPick}>
                        {SKILLS.map((skill) => (
                          <button
                            key={skill}
                            type="button"
                            className={styles.chip}
                            aria-pressed={form.specialties.includes(skill)}
                            onClick={() => setForm({ ...form, specialties: form.specialties.includes(skill) ? form.specialties.filter((value) => value !== skill) : [...form.specialties, skill] })}
                          >
                            {SKILL_LABELS[skill]}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className={styles.formGrid}>
                      <label className={styles.field}>
                        <span className={styles.label}>IELTS overall</span>
                        <select className={styles.input} value={form.ieltsOverall} disabled={listed} onChange={(event) => setForm({ ...form, ieltsOverall: event.target.value })}>
                          <option value="">Chọn band</option>
                          {BANDS.map((band) => (
                            <option key={band} value={band}>
                              {band}
                            </option>
                          ))}
                        </select>
                        {listed ? <span className={styles.hint}>Đổi band cần duyệt lại.</span> : null}
                      </label>
                      <label className={styles.field}>
                        <span className={styles.label}>Số năm dạy</span>
                        <input className={styles.input} type="number" min={0} max={60} value={form.teachingYears} onChange={(event) => setForm({ ...form, teachingYears: event.target.value })} />
                      </label>
                      <label className={styles.field}>
                        <span className={styles.label}>Học phí (VND/giờ)</span>
                        <input
                          className={styles.input}
                          type="number"
                          min={0}
                          step={10000}
                          placeholder="350000"
                          value={form.hourlyRateVnd}
                          onChange={(event) => setForm({ ...form, hourlyRateVnd: event.target.value })}
                        />
                      </label>
                    </div>
                    <label className={styles.field}>
                      <span className={styles.label}>Ngôn ngữ giảng dạy</span>
                      <input className={styles.input} value={form.languages} onChange={(event) => setForm({ ...form, languages: event.target.value })} />
                      <span className={styles.hint}>Cách nhau bằng dấu phẩy.</span>
                    </label>
                    <div>
                      <button type="button" className={styles.primary} disabled={!formReady || busy !== null} onClick={save}>
                        {busy === "save" ? "Đang lưu…" : "Lưu hồ sơ"}
                      </button>
                    </div>
                  </fieldset>
                </section>

                <section className={styles.step}>
                  <div className={styles.stepHead}>
                    <span className={`${styles.stepNumber} ${hasResult ? styles.stepDone : ""}`}>{hasResult ? "✓" : 3}</span>
                    <h2 className={styles.stepTitle}>Chứng chỉ</h2>
                  </div>
                  <p className={styles.hint}>
                    Tải lên kết quả IELTS (bắt buộc) và các chứng chỉ khác nếu có. PDF, PNG hoặc JPEG, tối đa 5 MB. Chỉ bạn và đội duyệt xem được tệp này; mỗi lần đội duyệt mở tệp đều được ghi lại.
                  </p>
                  <div className={`${styles.documents} mt-3`}>
                    {profile?.documents.map((document) => (
                      <div key={document.id} className={styles.document}>
                        <span className={styles.documentName}>
                          📄 {DOCUMENT_LABELS[document.kind]} · {document.fileName}
                        </span>
                        <span style={{ display: "flex", gap: "0.4rem" }}>
                          <button type="button" className={styles.secondary} onClick={() => openDocument(document.id)}>
                            Xem
                          </button>
                          {editable ? (
                            <button type="button" className={`${styles.secondary} ${styles.danger}`} onClick={() => run("delete", () => deleteDocument(document.id), "Đã xoá tài liệu.")}>
                              Xoá
                            </button>
                          ) : null}
                        </span>
                      </div>
                    ))}
                  </div>
                  {editable ? (
                    <div className={styles.uploadRow}>
                      <select className={styles.select} value={kind} onChange={(event) => setKind(event.target.value as DocumentKind)} aria-label="Loại tài liệu">
                        {(Object.keys(DOCUMENT_LABELS) as DocumentKind[]).map((value) => (
                          <option key={value} value={value}>
                            {DOCUMENT_LABELS[value]}
                          </option>
                        ))}
                      </select>
                      <input type="file" accept="application/pdf,image/png,image/jpeg" onChange={(event) => setFile(event.target.files?.[0] ?? null)} aria-label="Chọn tệp" />
                      <button type="button" className={styles.primary} disabled={!file || busy !== null} onClick={upload}>
                        {busy === "upload" ? "Đang tải lên…" : "Tải lên"}
                      </button>
                    </div>
                  ) : null}
                </section>

                <section className={styles.step}>
                  <div className={styles.stepHead}>
                    <span className={`${styles.stepNumber} ${status === "APPROVED" ? styles.stepDone : ""}`}>{status === "APPROVED" ? "✓" : 4}</span>
                    <h2 className={styles.stepTitle}>Phỏng vấn video</h2>
                  </div>
                  <p className={styles.hint}>
                    Sau khi bạn gửi duyệt, đội IELTS Water sẽ email để hẹn một cuộc gọi video <strong>10–15 phút</strong>: gặp mặt (đối chiếu với ảnh đại diện), trò chuyện về kinh nghiệm và thử dạy
                    một đoạn ngắn. Đây là cách chúng tôi bảo đảm mỗi tutor là người thật, đúng như hồ sơ.
                  </p>
                </section>

                {application.identity.available ? (
                  <section className={styles.step}>
                    <div className={styles.stepHead}>
                      <span className={`${styles.stepNumber} ${identityDone ? styles.stepDone : ""}`}>{identityDone ? "✓" : "+"}</span>
                      <h2 className={styles.stepTitle}>Xác minh danh tính bằng eKYC (không bắt buộc)</h2>
                    </div>
                    <p className={styles.hint}>
                      Bạn chụp CCCD và khuôn mặt trên trang của nhà cung cấp eKYC. IELTS Water <strong>không lưu</strong> ảnh CCCD hay ảnh khuôn mặt — chỉ lưu kết quả xác minh.
                    </p>
                    {identityDone ? (
                      <p className={`${styles.notice} mt-3`}>✓ Đã xác minh{profile?.identityTestData ? " (🧪 bằng công cụ mô phỏng — dữ liệu thử nghiệm)" : ""}.</p>
                    ) : !application.identity.available ? (
                      <p className={`${styles.error} mt-3`}>Xác minh danh tính chưa sẵn sàng trên máy chủ này. Đội IELTS Water sẽ mở bước này khi hoàn tất hợp đồng với nhà cung cấp eKYC.</p>
                    ) : (
                      <div className="mt-3 flex flex-wrap items-center gap-3">
                        <button type="button" className={styles.primary} disabled={!editable || busy !== null} onClick={verify}>
                          {busy === "identity" ? "Đang mở…" : profile?.identityStatus === "FAILED" ? "Xác minh lại" : "Bắt đầu xác minh"}
                        </button>
                        {profile?.identityStatus === "FAILED" ? <span className={styles.hint}>Lần trước chưa thành công.</span> : null}
                        {application.identity.testMode ? <span className={`${styles.badge} ${styles.badgeTest}`}>🧪 Môi trường phát triển: dùng công cụ mô phỏng</span> : null}
                      </div>
                    )}
                  </section>
                ) : null}

                {editable ? (
                  <section className={styles.submitBar}>
                    <div>
                      <p style={{ fontWeight: 900 }}>{missing.length ? "Còn thiếu:" : "Sẵn sàng gửi duyệt"}</p>
                      {missing.length ? (
                        <p className={styles.hint}>{missing.map((item) => MISSING_LABELS[item] ?? item).join(" · ")}</p>
                      ) : (
                        <p className={styles.hint}>Đội IELTS Water thường phản hồi trong vài ngày làm việc.</p>
                      )}
                    </div>
                    <button
                      type="button"
                      className={styles.heroButton}
                      disabled={missing.length > 0 || busy !== null}
                      onClick={() => run("submit", submitApplication, "Đã gửi hồ sơ. Bạn sẽ nhận thông báo khi có kết quả.")}
                    >
                      {busy === "submit" ? "Đang gửi…" : "Gửi duyệt"}
                    </button>
                  </section>
                ) : null}
              </div>
            </>
          ) : null}
        </div>
      </div>
    </ProductShell>
  );
}

function errorText(code?: string, message?: string): string {
  const known: Record<string, string> = {
    UNSUPPORTED_FILE: "Chỉ nhận tệp PDF, PNG hoặc JPEG.",
    FILE_TOO_LARGE: "Tệp tối đa 5 MB.",
    TOO_MANY_FILES: "Đã đủ số tài liệu tối đa.",
    UNDER_REVIEW: "Hồ sơ đang được duyệt, chưa sửa được.",
    REVIEW_REQUIRED: "Đổi band IELTS cần duyệt lại.",
    IDENTITY_UNAVAILABLE: "Xác minh danh tính chưa sẵn sàng.",
    INCOMPLETE: "Hồ sơ còn thiếu thông tin.",
    STORAGE_NOT_CONFIGURED: "Máy chủ chưa cấu hình nơi lưu tệp.",
  };
  return (code && known[code]) || message || "Có lỗi xảy ra. Hãy thử lại.";
}
