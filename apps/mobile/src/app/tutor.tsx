import { Redirect } from "expo-router";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Icon } from "../components/Icon";
import { Owl } from "../components/Owl";
import { AiLimitNotice } from "../components/premium";
import { Loading, Notice } from "../components/ui";
import { useAccount } from "../lib/account";
import { api } from "../lib/api";
import { aiLimitOf, otherLimitText, type AiLimit } from "../lib/premiumRules";
import { colors, radius, space } from "../lib/theme";

type Message = { id: string; role: "user" | "assistant"; content: string; suggestions: string[] };
type Status = { aiAvailable: boolean; conversation: { id: string; messages: Message[] } | null };

const STARTERS = [
  "Làm sao phân biệt False và Not Given trong Reading?",
  "Mẹo để không bỏ lỡ đáp án khi làm Listening Part 1?",
  "Dàn ý một bài Writing Task 2 dạng Opinion như thế nào?",
  "Làm sao nói đủ 2 phút ở Speaking Part 2?",
];

/** The text for a failure that is not the daily cap and not a rate limit (those are read first: see send). */
function failureText(code: string | null, status: number): string {
  if (code === "AI_BUSY" || status === 503) return "AI Tutor đang bận một chút. Thử gửi lại sau vài giây nhé.";
  if (code === "AI_NOT_CONFIGURED") return "AI Tutor đang tạm nghỉ.";
  return "AI Tutor chưa trả lời được câu này. Thử hỏi cách khác nhé.";
}

/** The IELTS AI Tutor chat — the same conversations as on the website. */
export default function TutorScreen() {
  const { state } = useAccount();
  const [status, setStatus] = useState<Status | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // MOB-19: the daily cap (HTTP 429 AI_DAILY_LIMIT) is its own notice, with the upgrade offer for a Free learner.
  const [limit, setLimit] = useState<AiLimit | null>(null);
  const scroll = useRef<ScrollView>(null);

  useEffect(() => {
    let cancelled = false;
    void api<Status>("/tutor/conversations/current").then((result) => {
      if (cancelled) return;
      if (!result.ok) {
        setStatus({ aiAvailable: false, conversation: null });
        return;
      }
      setStatus(result.data);
      setConversationId(result.data.conversation?.id ?? null);
      setMessages(result.data.conversation?.messages ?? []);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  if (state.status === "signed-out") return <Redirect href="/login" />;

  async function send(text: string) {
    const content = text.trim();
    if (!content || sending) return;
    setError(null);
    setLimit(null);
    setSending(true);
    setDraft("");
    let id = conversationId;
    if (!id) {
      const started = await api<{ id: string }>("/tutor/conversations", { body: {} });
      if (!started.ok) {
        setSending(false);
        setError("Không mở được cuộc trò chuyện. Thử lại nhé.");
        return;
      }
      id = started.data.id;
      setConversationId(id);
    }
    setMessages((current) => [...current, { id: `local-${Date.now()}`, role: "user", content, suggestions: [] }]);
    const reply = await api<Message>(`/tutor/conversations/${id}/messages`, { body: { content, skill: null }, timeoutMs: 120_000 });
    setSending(false);
    if (reply.ok) setMessages((current) => [...current, reply.data]);
    else {
      const failure = reply.failure;
      const cap = aiLimitOf(failure);
      if (cap) setLimit(cap);
      else setError(failure.kind === "network" ? "Không kết nối được. Kiểm tra mạng rồi thử lại." : (otherLimitText(failure) ?? failureText(failure.code, failure.status)));
    }
  }

  async function newConversation() {
    const started = await api<{ id: string }>("/tutor/conversations", { body: {} });
    if (started.ok) {
      setConversationId(started.data.id);
      setMessages([]);
      setError(null);
    }
  }

  const last = messages[messages.length - 1];

  return (
    <SafeAreaView style={styles.screen} edges={["bottom"]}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined} keyboardVerticalOffset={90}>
        <View style={styles.head}>
          <Owl size={44} pose={sending ? "thinking" : last?.role === "assistant" ? "happy" : "idle"} />
          <View style={{ flex: 1 }}>
            <Text style={styles.headTitle}>IELTS AI Tutor</Text>
            <Text style={styles.headStatus}>{sending ? "Đang suy nghĩ…" : "● Online"}</Text>
          </View>
          {messages.length ? (
            <Pressable onPress={() => void newConversation()} accessibilityRole="button" accessibilityLabel="Cuộc trò chuyện mới" style={styles.headButton}>
              <Icon name="plus" size={20} color={colors.brandStrong} />
            </Pressable>
          ) : null}
        </View>

        <ScrollView ref={scroll} contentContainerStyle={styles.messages} onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}>
          <Bubble role="assistant">Chào bạn! Mình là IELTS AI Tutor. Bạn cần giúp gì về IELTS hôm nay?</Bubble>
          {!status ? <Loading /> : null}
          {status && !status.aiAvailable ? <Notice tone="danger">AI Tutor đang tạm nghỉ. Hãy quay lại sau nhé.</Notice> : null}
          {status?.aiAvailable && messages.length === 0 ? (
            <View style={{ gap: 8 }}>
              {STARTERS.map((starter) => (
                <Pressable key={starter} onPress={() => void send(starter)} style={styles.chip} accessibilityRole="button">
                  <Text style={styles.chipText}>{starter}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}
          {messages.map((message) => (
            <Bubble key={message.id} role={message.role}>
              {message.role === "assistant" ? <Reply text={message.content} /> : message.content}
            </Bubble>
          ))}
          {sending ? (
            <View style={[styles.bubble, styles.assistant]}>
              <Text style={{ color: colors.brand, fontSize: 18, letterSpacing: 2 }}>•••</Text>
            </View>
          ) : null}
          {!sending && last?.role === "assistant" && last.suggestions.length ? (
            <View style={{ gap: 6 }}>
              {last.suggestions.map((suggestion) => (
                <Pressable key={suggestion} onPress={() => void send(suggestion)} style={styles.chip} accessibilityRole="button">
                  <Text style={styles.chipText}>{suggestion}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}
          {limit ? <AiLimitNotice limit={limit} /> : null}
          {error ? <Notice tone="danger">{error}</Notice> : null}
        </ScrollView>

        <View style={styles.composer}>
          <TextInput
            value={draft}
            onChangeText={(value) => setDraft(value.slice(0, 1000))}
            placeholder="Hỏi bất cứ điều gì về IELTS…"
            placeholderTextColor={colors.textFaint}
            style={styles.input}
            multiline
            editable={Boolean(status?.aiAvailable) && !sending}
            accessibilityLabel="Tin nhắn cho AI Tutor"
          />
          <Pressable
            onPress={() => void send(draft)}
            disabled={!draft.trim() || sending}
            style={[styles.send, (!draft.trim() || sending) && { opacity: 0.45 }]}
            accessibilityRole="button"
            accessibilityLabel="Gửi"
          >
            <Icon name="send" size={20} color="#fff" />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Bubble({ role, children }: { role: "user" | "assistant"; children: ReactNode }) {
  return (
    <View style={[styles.bubble, role === "user" ? styles.user : styles.assistant]}>
      {typeof children === "string" ? <Text style={role === "user" ? styles.userText : styles.assistantText}>{children}</Text> : children}
    </View>
  );
}

/** Paragraphs, "- " bullets and **bold** — rendered as text, never markup. */
function Reply({ text }: { text: string }) {
  const lines = text.replace(/([.:!?])[ \t]+[-•][ \t]+/g, "$1\n- ").split("\n").filter((line) => line.trim());
  return (
    <View style={{ gap: 6 }}>
      {lines.map((line, index) => {
        const bullet = /^\s*[-*•]\s+(.*)$/.exec(line);
        const content = bullet ? bullet[1] : line;
        return (
          <Text key={index} style={styles.assistantText}>
            {bullet ? "•  " : ""}
            {content.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
              part.startsWith("**") && part.endsWith("**") && part.length > 4 ? (
                <Text key={i} style={{ fontWeight: "800" }}>
                  {part.slice(2, -2)}
                </Text>
              ) : (
                part
              ),
            )}
          </Text>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.tint },
  head: { flexDirection: "row", alignItems: "center", gap: 10, padding: space.md, borderBottomWidth: 1, borderBottomColor: colors.borderCyan, backgroundColor: colors.surface },
  headTitle: { fontSize: 16, fontWeight: "800", color: colors.text },
  headStatus: { fontSize: 12, color: colors.success },
  headButton: { width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colors.brandSoftBorder },
  messages: { padding: space.md, gap: 10 },
  bubble: { maxWidth: "88%", borderRadius: radius.lg, paddingHorizontal: 13, paddingVertical: 10 },
  assistant: { alignSelf: "flex-start", backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderCyan, borderBottomLeftRadius: 4 },
  user: { alignSelf: "flex-end", backgroundColor: colors.brand, borderBottomRightRadius: 4 },
  assistantText: { fontSize: 15, lineHeight: 22, color: colors.text },
  userText: { fontSize: 15, lineHeight: 22, color: "#fff" },
  chip: { alignSelf: "flex-start", borderRadius: radius.pill, borderWidth: 1, borderColor: colors.brandSoftBorder, backgroundColor: colors.surface, paddingHorizontal: 13, paddingVertical: 8 },
  chipText: { fontSize: 14, fontWeight: "600", color: colors.navy },
  composer: { flexDirection: "row", alignItems: "flex-end", gap: 8, padding: space.sm, borderTopWidth: 1, borderTopColor: colors.borderCyan, backgroundColor: colors.surface },
  input: { flex: 1, minHeight: 46, maxHeight: 120, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 12, paddingVertical: 11, fontSize: 15, color: colors.text },
  send: { width: 46, height: 46, borderRadius: radius.md, backgroundColor: colors.brand, alignItems: "center", justifyContent: "center" },
});
