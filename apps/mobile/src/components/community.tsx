import { router } from "expo-router";
import { pickEvidenceImages, reportUser, USER_REPORT_DETAILS_MIN, type EvidenceImage } from "../lib/userReport";
import { useState } from "react";
import { Image, Modal, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import {
  avatarUri,
  bookmarkPost,
  journalItemFacts,
  journalItemLabel,
  formatMinutes,
  POST_TYPE_LABELS,
  CONTENT_REPORT_REASONS,
  REPORT_REASON_LABELS,
  reportContent,
  USER_REPORT_REASONS,
  votePost,
  type Author,
  type Post,
  type PostAttachment,
  type ReportReason,
  type ReportTarget,
  type Vote,
} from "../lib/community";
import { timeAgo } from "../lib/notifications";
import { colors, radius, space, type } from "../lib/theme";
import { Icon } from "./Icon";
import { Button, Notice } from "./ui";

export function AuthorAvatar({ author, size = 28 }: { author: Author | null; size?: number }) {
  const uri = avatarUri(author);
  const round = { width: size, height: size, borderRadius: size / 2 };
  if (uri) return <Image source={{ uri }} style={[round, { backgroundColor: colors.brandSoft }]} accessibilityIgnoresInvertColors />;
  return (
    <View style={[round, styles.initial]}>
      <Text style={{ fontSize: size * 0.42, fontWeight: "800", color: colors.brandStrong }}>{(author?.displayName ?? "?").trim().charAt(0).toUpperCase()}</Text>
    </View>
  );
}

/** Up / down with the server's count: shows the tap at once, then takes what the server answers. */
export function VoteColumn({
  vote,
  score,
  disabled,
  onVote,
}: {
  vote: Vote;
  score: number;
  disabled: boolean;
  onVote: (value: Vote) => Promise<{ score: number; vote: Vote } | null>;
}) {
  const [state, setState] = useState({ vote, score });
  const [busy, setBusy] = useState(false);
  const cast = async (direction: 1 | -1) => {
    if (busy || disabled) return;
    const next: Vote = state.vote === direction ? 0 : direction;
    const previous = state;
    setState({ vote: next, score: state.score - state.vote + next });
    setBusy(true);
    const result = await onVote(next);
    setBusy(false);
    setState(result ?? previous);
  };
  return (
    <View style={[styles.votes, disabled && { opacity: 0.45 }]}>
      <Pressable accessibilityRole="button" accessibilityLabel="Hữu ích" accessibilityState={{ selected: state.vote === 1, disabled }} hitSlop={8} onPress={() => cast(1)} style={[styles.voteButton, state.vote === 1 && { backgroundColor: colors.successSoft }]}>
        <Icon name="chevronUp" size={20} color={state.vote === 1 ? colors.success : colors.textFaint} strokeWidth={2.2} />
      </Pressable>
      <Text style={styles.score}>{state.score}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Không hữu ích" accessibilityState={{ selected: state.vote === -1, disabled }} hitSlop={8} onPress={() => cast(-1)} style={[styles.voteButton, state.vote === -1 && { backgroundColor: colors.dangerSoft }]}>
        <Icon name="chevronDown" size={20} color={state.vote === -1 ? colors.danger : colors.textFaint} strokeWidth={2.2} />
      </Pressable>
    </View>
  );
}

/** SOC-02 — the part of a post the server vouches for. */
export function VerifiedBlock({ attachment }: { attachment: PostAttachment | null }) {
  if (!attachment) return null;
  if (attachment.kind === "achievement") {
    return (
      <View style={[styles.verified, { flexDirection: "row", gap: space.sm }]}>
        <Text style={{ fontSize: 28 }}>{attachment.icon}</Text>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.verifiedTitle}>{attachment.title}</Text>
          <Text style={type.small}>{attachment.description}</Text>
          <Text style={styles.verifiedBadge}>✓ Xác thực từ kết quả luyện tập</Text>
        </View>
      </View>
    );
  }
  return (
    <View style={styles.verified}>
      <Text style={styles.verifiedBadge}>
        ✓ Hoạt động trong ngày · {attachment.activities} bài{attachment.studySeconds ? ` · ${formatMinutes(attachment.studySeconds)}` : ""}
      </Text>
      {attachment.items.map((item, index) => (
        <View key={index} style={styles.journalRow}>
          <Text style={[type.small, { color: colors.text, flex: 1 }]}>{journalItemLabel(item)}</Text>
          {journalItemFacts(item) ? <Text style={styles.journalFacts}>{journalItemFacts(item)}</Text> : null}
        </View>
      ))}
    </View>
  );
}

export function AuthorLine({ post }: { post: Post }) {
  return (
    <View style={styles.meta}>
      <Pressable accessibilityRole="link" onPress={() => router.push({ pathname: "/community/users/[userId]", params: { userId: post.author.id } })} style={styles.authorLink}>
        <AuthorAvatar author={post.author} size={24} />
        <Text style={styles.authorName} numberOfLines={1}>
          {post.author.displayName}
        </Text>
      </Pressable>
      <Text style={type.small}>· {timeAgo(post.createdAt)}</Text>
      <Text style={styles.typeBadge}>{POST_TYPE_LABELS[post.type]}</Text>
      {post.visibility === "PRIVATE" ? <Text style={[styles.flag, { backgroundColor: "#f5f3ff", color: "#6d28d9" }]}>Chỉ mình tôi</Text> : null}
      {post.moderationStatus === "HIDDEN" ? <Text style={[styles.flag, { backgroundColor: colors.fireSoft, color: "#c2410c" }]}>Đã bị ẩn</Text> : null}
    </View>
  );
}

/** A post in a list (shortened) or on its own page (`full`). */
export function PostCard({ post, full = false, onOpenTag }: { post: Post; full?: boolean; onOpenTag?: (slug: string) => void }) {
  const [saved, setSaved] = useState(post.viewer.bookmarked);
  const [reporting, setReporting] = useState(false);
  const open = () => router.push({ pathname: "/community/[postId]", params: { postId: post.id } });

  const toggleSave = async () => {
    const next = !saved;
    setSaved(next);
    const result = await bookmarkPost(post.id, next);
    if (!result.ok) setSaved(!next);
  };

  return (
    <View style={styles.card}>
      <View style={{ flexDirection: "row", gap: space.sm }}>
        <VoteColumn
          vote={post.viewer.vote}
          score={post.score}
          disabled={post.viewer.isAuthor || post.moderationStatus !== "VISIBLE"}
          onVote={async (value) => {
            const result = await votePost(post.id, value);
            return result.ok ? result.data : null;
          }}
        />
        <View style={{ flex: 1, gap: 6 }}>
          <AuthorLine post={post} />
          <Pressable disabled={full} onPress={open} style={{ gap: 6 }}>
            {post.title ? <Text style={full ? styles.titleFull : styles.title}>{post.title}</Text> : null}
            <Text style={styles.body} numberOfLines={full ? undefined : 8}>
              {post.body}
            </Text>
            {!full && post.truncated ? <Text style={styles.readMore}>Đọc tiếp →</Text> : null}
          </Pressable>
          <VerifiedBlock attachment={post.attachment} />
          {post.tags.length ? (
            <View style={styles.tagRow}>
              {post.tags.map((tag) => (
                <Pressable key={tag.slug} onPress={() => onOpenTag?.(tag.slug)} disabled={!onOpenTag}>
                  <Text style={styles.tag}>#{tag.label}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}
          <View style={styles.actions}>
            {full ? null : (
              <Pressable accessibilityRole="button" onPress={open} style={styles.action} hitSlop={6}>
                <Icon name="comment" size={17} color={colors.textFaint} />
                <Text style={styles.actionText}>{post.commentCount}</Text>
              </Pressable>
            )}
            <Pressable accessibilityRole="button" accessibilityLabel={saved ? "Bỏ lưu" : "Lưu bài"} onPress={toggleSave} style={styles.action} hitSlop={6}>
              <Icon name="bookmark" size={17} color={saved ? colors.brandStrong : colors.textFaint} />
              <Text style={[styles.actionText, saved && { color: colors.brandStrong }]}>{saved ? "Đã lưu" : "Lưu"}</Text>
            </Pressable>
            {post.viewer.isAuthor ? null : (
              <Pressable accessibilityRole="button" onPress={() => setReporting(true)} style={styles.action} hitSlop={6}>
                <Icon name="flag" size={16} color={colors.textFaint} />
                <Text style={styles.actionText}>Báo cáo</Text>
              </Pressable>
            )}
          </View>
        </View>
      </View>
      <ReportSheet visible={reporting} targetType="POST" targetId={post.id} onClose={() => setReporting(false)} />
    </View>
  );
}

const REASONS: ReportReason[] = CONTENT_REPORT_REASONS;

export function ReportSheet({ visible, targetType, targetId, onClose }: { visible: boolean; targetType: ReportTarget; targetId: string; onClose: () => void }) {
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [state, setState] = useState<{ kind: "idle" | "sending" | "sent" } | { kind: "error"; message: string }>({ kind: "idle" });

  const close = () => {
    setReason(null);
    setState({ kind: "idle" });
    onClose();
  };

  const send = async () => {
    if (!reason) return;
    setState({ kind: "sending" });
    const result = await reportContent({ targetType, targetId, reason });
    if (result.ok) setState({ kind: "sent" });
    else if (result.failure.kind === "http" && result.failure.code === "ALREADY_REPORTED") setState({ kind: "error", message: "Bạn đã báo cáo nội dung này rồi." });
    else if (result.failure.kind === "http" && result.failure.status === 429) setState({ kind: "error", message: "Bạn đã gửi nhiều báo cáo hôm nay. Hãy thử lại vào ngày mai." });
    else setState({ kind: "error", message: "Chưa gửi được báo cáo. Hãy thử lại." });
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={close}>
      <Pressable style={styles.backdrop} onPress={close}>
        <Pressable style={styles.sheet} onPress={(event) => event.stopPropagation()}>
          <Text style={type.heading}>Báo cáo nội dung</Text>
          {state.kind === "sent" ? (
            <>
              <Notice tone="success">Cảm ơn bạn. Đội kiểm duyệt sẽ xem xét — người bị báo cáo không biết ai đã báo cáo.</Notice>
              <Button label="Đóng" onPress={close} />
            </>
          ) : (
            <>
              {REASONS.map((value) => (
                <Pressable key={value} accessibilityRole="radio" accessibilityState={{ checked: reason === value }} onPress={() => setReason(value)} style={[styles.reason, reason === value && styles.reasonOn]}>
                  <View style={[styles.radio, reason === value && styles.radioOn]} />
                  <Text style={{ fontSize: 15, color: colors.text }}>{REPORT_REASON_LABELS[value]}</Text>
                </Pressable>
              ))}
              {state.kind === "error" ? <Notice tone="danger">{state.message}</Notice> : null}
              <Button label="Gửi báo cáo" onPress={send} disabled={!reason} loading={state.kind === "sending"} />
              <Button label="Huỷ" variant="ghost" onPress={close} />
            </>
          )}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

/**
 * ADM-01 — report a person (tố cáo): a reason, a description of at least 20
 * characters and up to three screenshots as evidence. The reported person is
 * never told who reported them.
 */
export function UserReportSheet({ visible, targetId, onClose }: { visible: boolean; targetId: string; onClose: () => void }) {
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState("");
  const [images, setImages] = useState<EvidenceImage[]>([]);
  const [state, setState] = useState<{ kind: "idle" | "sending" | "sent" } | { kind: "error"; message: string }>({ kind: "idle" });

  const close = () => {
    setReason(null);
    setDetails("");
    setImages([]);
    setState({ kind: "idle" });
    onClose();
  };

  const pick = async () => {
    const picked = await pickEvidenceImages();
    if (picked === "cancelled") return;
    if ("error" in picked) return setState({ kind: "error", message: picked.error });
    setState({ kind: "idle" });
    setImages(picked);
  };

  const valid = reason !== null && details.trim().length >= USER_REPORT_DETAILS_MIN && images.length >= 1;

  const send = async () => {
    if (!reason || !valid) return;
    setState({ kind: "sending" });
    const result = await reportUser({ targetId, reason, details: details.trim(), images });
    setState(result.ok ? { kind: "sent" } : { kind: "error", message: result.message });
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={close}>
      <Pressable style={styles.backdrop} onPress={close}>
        <Pressable style={styles.sheet} onPress={(event) => event.stopPropagation()}>
          <Text style={type.heading}>Tố cáo người dùng</Text>
          {state.kind === "sent" ? (
            <>
              <Notice tone="success">Cảm ơn bạn. Đội ngũ quản trị sẽ xem xét báo cáo cùng bằng chứng của bạn. Người bị báo cáo không biết ai đã báo cáo.</Notice>
              <Button label="Đóng" onPress={close} />
            </>
          ) : (
            <>
              {USER_REPORT_REASONS.map((value) => (
                <Pressable key={value} accessibilityRole="radio" accessibilityState={{ checked: reason === value }} onPress={() => setReason(value)} style={[styles.reason, reason === value && styles.reasonOn]}>
                  <View style={[styles.radio, reason === value && styles.radioOn]} />
                  <Text style={{ fontSize: 15, color: colors.text }}>{REPORT_REASON_LABELS[value]}</Text>
                </Pressable>
              ))}
              <TextInput
                value={details}
                onChangeText={setDetails}
                multiline
                maxLength={1000}
                placeholder={`Mô tả điều đã xảy ra (ít nhất ${USER_REPORT_DETAILS_MIN} ký tự)`}
                placeholderTextColor={colors.textFaint}
                style={{ minHeight: 84, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: space.sm, fontSize: 15, color: colors.text, textAlignVertical: "top" }}
              />
              <Text style={{ fontSize: 12, color: colors.textFaint }}>
                {details.trim().length}/{USER_REPORT_DETAILS_MIN} ký tự tối thiểu · ảnh bằng chứng: {images.length}/3 (bắt buộc ít nhất 1)
              </Text>
              <Button label={images.length ? "Chọn lại ảnh" : "Đính kèm ảnh chụp màn hình"} variant="ghost" onPress={() => void pick()} />
              {state.kind === "error" ? <Notice tone="danger">{state.message}</Notice> : null}
              <Button label="Gửi báo cáo" onPress={send} disabled={!valid} loading={state.kind === "sending"} />
              <Button label="Huỷ" variant="ghost" onPress={close} />
            </>
          )}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

export function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: active }} onPress={onPress} style={[styles.chip, active && styles.chipOn]}>
      <Text style={[styles.chipText, active && { color: colors.brandInk }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  initial: { backgroundColor: colors.brandSoft, alignItems: "center", justifyContent: "center" },
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: space.md },
  votes: { alignItems: "center", gap: 2, width: 34 },
  voteButton: { width: 32, height: 32, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  score: { fontSize: 14, fontWeight: "800", color: colors.text },
  meta: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 },
  authorLink: { flexDirection: "row", alignItems: "center", gap: 6, maxWidth: "60%" },
  authorName: { fontSize: 13, fontWeight: "700", color: colors.text },
  typeBadge: { fontSize: 11, fontWeight: "700", color: "#334155", backgroundColor: "#f1f5f9", paddingHorizontal: 8, paddingVertical: 2, borderRadius: radius.pill, overflow: "hidden" },
  flag: { fontSize: 11, fontWeight: "700", paddingHorizontal: 8, paddingVertical: 2, borderRadius: radius.pill, overflow: "hidden" },
  title: { fontSize: 16, fontWeight: "800", color: colors.text, lineHeight: 22 },
  titleFull: { fontSize: 20, fontWeight: "800", color: colors.text, lineHeight: 27 },
  body: { fontSize: 15, lineHeight: 22, color: "#334155" },
  readMore: { fontSize: 13, fontWeight: "700", color: colors.brandStrong },
  tagRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  tag: { fontSize: 12, fontWeight: "700", color: colors.brandInk, backgroundColor: colors.brandSoft, paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.pill, overflow: "hidden" },
  actions: { flexDirection: "row", gap: space.md, marginTop: 2 },
  action: { flexDirection: "row", alignItems: "center", gap: 5, paddingVertical: 4 },
  actionText: { fontSize: 13, fontWeight: "600", color: colors.textFaint },
  verified: { borderRadius: radius.md, borderWidth: 1, borderColor: "#a7f3d0", backgroundColor: "#f0fdf4", padding: space.sm, gap: 4 },
  verifiedTitle: { fontSize: 15, fontWeight: "800", color: "#065f46" },
  verifiedBadge: { fontSize: 11, fontWeight: "800", color: colors.success },
  journalRow: { flexDirection: "row", gap: 8, alignItems: "flex-start" },
  journalFacts: { fontSize: 13, fontWeight: "700", color: "#065f46" },
  backdrop: { flex: 1, backgroundColor: "rgba(15,23,42,0.45)", justifyContent: "flex-end" },
  sheet: { backgroundColor: colors.surface, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, padding: space.lg, paddingBottom: space.xl, gap: space.sm },
  reason: { flexDirection: "row", alignItems: "center", gap: space.sm, paddingVertical: 10, paddingHorizontal: space.sm, borderRadius: radius.md },
  reasonOn: { backgroundColor: colors.brandSoft },
  radio: { width: 18, height: 18, borderRadius: 9, borderWidth: 2, borderColor: colors.textFaint },
  radioOn: { borderColor: colors.brand, backgroundColor: colors.brand },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  chipOn: { borderColor: colors.brandSoftBorder, backgroundColor: colors.brandSoft },
  chipText: { fontSize: 13, fontWeight: "600", color: colors.textMuted },
});
