import { router, Stack } from "expo-router";
import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from "react-native";
import { Chip, VerifiedBlock } from "../../components/community";
import { Button, Notice } from "../../components/ui";
import {
  communityContactText,
  createPost,
  getJournalSummary,
  listTags,
  localDay,
  markFeedStale,
  POST_TYPE_LABELS,
  postJournal,
  WRITABLE_TYPES,
  type JournalSummary,
  type Tag,
  type WritablePostType,
} from "../../lib/community";
import { colors, radius, space, type } from "../../lib/theme";

const MAX_TAGS = 5;

const HINTS: Record<WritablePostType, string> = {
  STATUS: "Một dòng chia sẻ nhanh hôm nay bạn học gì.",
  QUESTION: "Hỏi cộng đồng về một câu, một dạng bài hay một mẹo.",
  BLOG: "Bài viết dài có tiêu đề — chia sẻ phương pháp, phân tích.",
  JOURNAL: "Ghi lại quá trình học, hoặc tạo từ bài bạn đã làm.",
  RESOURCE: "Giới thiệu một tài liệu, nguồn học hữu ích (ghi rõ nguồn).",
  EXPERIENCE: "Kể lại kinh nghiệm đi thi thật.",
};

/** SOC-03 — write a post on the app. A journal can start from the day's real work (SOC-02). */
export default function ComposeScreen() {
  const [type_, setType] = useState<WritablePostType>("STATUS");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [tags, setTags] = useState<Tag[]>([]);
  const [chosen, setChosen] = useState<string[]>([]);
  const [isPrivate, setPrivate] = useState(false);
  const [journal, setJournal] = useState<JournalSummary | null>(null);
  const [journalNote, setJournalNote] = useState<string | null>(null);
  const [loadingDay, setLoadingDay] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void listTags().then((result) => {
      if (result.ok) setTags(result.data);
    });
  }, []);

  const fromActivity = type_ === "JOURNAL" && journal !== null;
  const needsTitle = type_ === "BLOG";
  const canSend = body.trim().length > 0 && (!needsTitle || title.trim().length >= 3) && !sending;

  const toggleTag = (slug: string) =>
    setChosen((current) => (current.includes(slug) ? current.filter((value) => value !== slug) : current.length >= MAX_TAGS ? current : [...current, slug]));

  const loadDay = async (daysAgo: number) => {
    setLoadingDay(true);
    setJournalNote(null);
    const result = await getJournalSummary(localDay(daysAgo));
    setLoadingDay(false);
    if (!result.ok) setJournalNote("Chưa lấy được hoạt động. Hãy thử lại.");
    else if (!result.data.activities) setJournalNote(daysAgo ? "Hôm qua bạn chưa nộp bài nào." : "Hôm nay bạn chưa nộp bài nào. Làm một bài rồi quay lại nhé!");
    else {
      const { draft, ...summary } = result.data;
      setJournal(summary);
      if (!body.trim()) setBody(draft);
    }
  };

  const send = async () => {
    setSending(true);
    setError(null);
    const visibility = isPrivate ? "PRIVATE" : "PUBLIC";
    const result = fromActivity
      ? await postJournal({ date: journal.date, body, tags: chosen, visibility })
      : await createPost({ type: type_, title: title.trim() || undefined, body, tags: chosen, visibility });
    setSending(false);
    if (result.ok) {
      markFeedStale();
      router.back();
      return;
    }
    const failure = result.failure;
    setError(
      failure.kind === "http" && failure.code === "CONTACT_INFO"
        ? communityContactText(failure.details)
        : failure.kind === "http" && failure.status === 429
        ? "Bạn đăng bài hơi nhanh. Hãy đợi một lúc rồi đăng tiếp."
        : failure.kind === "http" && failure.status === 400 && title.trim() && title.trim().length < 3
          ? "Tiêu đề cần ít nhất 3 ký tự."
          : "Chưa đăng được bài. Hãy thử lại.",
    );
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.tint }} behavior={Platform.OS === "ios" ? "padding" : undefined} keyboardVerticalOffset={90}>
      <Stack.Screen options={{ title: "Đăng bài" }} />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
          {WRITABLE_TYPES.map((value) => (
            <Chip key={value} label={POST_TYPE_LABELS[value]} active={type_ === value} onPress={() => setType(value)} />
          ))}
        </ScrollView>
        <Text style={type.small}>{HINTS[type_]}</Text>

        {type_ === "JOURNAL" ? (
          journal ? (
            <View style={{ gap: 6 }}>
              <VerifiedBlock attachment={{ kind: "journal", ...journal }} />
              <Pressable onPress={() => setJournal(null)}>
                <Text style={styles.link}>Bỏ phần hoạt động</Text>
              </Pressable>
            </View>
          ) : (
            <View style={{ gap: 6 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <Text style={type.small}>Tạo từ bài đã làm:</Text>
                <Chip label={loadingDay ? "Đang lấy…" : "Hôm nay"} active={false} onPress={() => void loadDay(0)} />
                <Chip label="Hôm qua" active={false} onPress={() => void loadDay(1)} />
              </View>
              {journalNote ? <Text style={type.small}>{journalNote}</Text> : null}
            </View>
          )
        ) : null}

        {fromActivity ? null : (
          <TextInput
            style={styles.input}
            placeholder={needsTitle ? "Tiêu đề (bắt buộc)" : "Tiêu đề (không bắt buộc)"}
            placeholderTextColor={colors.textFaint}
            maxLength={160}
            value={title}
            onChangeText={setTitle}
            accessibilityLabel="Tiêu đề"
          />
        )}
        <TextInput
          style={[styles.input, styles.body]}
          placeholder="Nội dung…"
          placeholderTextColor={colors.textFaint}
          multiline
          maxLength={20000}
          value={body}
          onChangeText={setBody}
          textAlignVertical="top"
          accessibilityLabel="Nội dung"
        />

        {tags.length ? (
          <View style={{ gap: 6 }}>
            <Text style={type.small}>Chủ đề (tối đa {MAX_TAGS})</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
              {tags.map((tag) => (
                <Chip key={tag.slug} label={`#${tag.label}`} active={chosen.includes(tag.slug)} onPress={() => toggleTag(tag.slug)} />
              ))}
            </View>
          </View>
        ) : null}

        <View style={styles.row}>
          <Text style={[type.body, { color: colors.text }]}>Chỉ mình tôi xem</Text>
          <Switch value={isPrivate} onValueChange={setPrivate} trackColor={{ true: colors.brand }} />
        </View>

        {error ? <Notice tone="danger">{error}</Notice> : null}
        <Button label="Đăng bài" onPress={send} disabled={!canSend} loading={sending} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.md, gap: space.md, paddingBottom: space.xl * 2 },
  input: { minHeight: 48, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, color: colors.text },
  body: { minHeight: 180, lineHeight: 22 },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  link: { fontSize: 13, fontWeight: "700", color: colors.brandStrong },
});
