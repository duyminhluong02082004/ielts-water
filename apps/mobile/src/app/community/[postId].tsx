import { router, Stack, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Alert, KeyboardAvoidingView, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { AuthorAvatar, PostCard, ReportSheet, VoteColumn } from "../../components/community";
import { Icon } from "../../components/Icon";
import { Loading, Notice } from "../../components/ui";
import { communityContactText, createComment, deleteComment, deletePost, getPost, listComments, markFeedStale, voteComment, type Comment, type Post } from "../../lib/community";
import { timeAgo } from "../../lib/notifications";
import { colors, radius, space, type } from "../../lib/theme";

type Load = { kind: "loading" } | { kind: "missing" } | { kind: "error" } | { kind: "ready"; post: Post; comments: Comment[] };

async function fetchPost(postId: string): Promise<Load> {
  const [post, comments] = await Promise.all([getPost(postId), listComments(postId)]);
  if (!post.ok) return post.failure.kind === "http" && post.failure.status === 404 ? { kind: "missing" } : { kind: "error" };
  return { kind: "ready", post: post.data, comments: comments.ok ? comments.data : [] };
}

/** SOC-03 — one post and its discussion. Notifications about comments open here. */
export default function PostScreen() {
  const { postId } = useLocalSearchParams<{ postId: string }>();
  const [state, setState] = useState<Load>({ kind: "loading" });
  const [refreshing, setRefreshing] = useState(false);
  const [draft, setDraft] = useState("");
  const [replyTo, setReplyTo] = useState<Comment | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);

  const load = useCallback(async () => setState(await fetchPost(postId)), [postId]);

  useEffect(() => {
    let cancelled = false;
    void fetchPost(postId).then((next) => {
      if (!cancelled) setState(next);
    });
    return () => {
      cancelled = true;
    };
  }, [postId]);

  const send = async () => {
    if (!draft.trim()) return;
    setSending(true);
    setError(null);
    const result = await createComment(postId, draft.trim(), replyTo?.id);
    setSending(false);
    if (result.ok) {
      setDraft("");
      setReplyTo(null);
      await load();
      return;
    }
    const failure = result.failure;
    setError(failure.kind === "http" && failure.code === "CONTACT_INFO" ? communityContactText(failure.details) : failure.kind === "http" && failure.status === 429 ? "Bạn bình luận hơi nhanh. Hãy đợi một lúc." : failure.kind === "http" && failure.status === 403 ? "Bạn không thể bình luận bài này." : "Chưa gửi được bình luận.");
  };

  const removePost = () =>
    Alert.alert("Xoá bài viết?", "Không thể hoàn tác.", [
      { text: "Huỷ", style: "cancel" },
      {
        text: "Xoá",
        style: "destructive",
        onPress: async () => {
          const result = await deletePost(postId);
          if (result.ok) {
            markFeedStale();
            router.back();
          }
        },
      },
    ]);

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.tint }} behavior={Platform.OS === "ios" ? "padding" : undefined} keyboardVerticalOffset={90}>
      <Stack.Screen
        options={{
          title: "Bài viết",
          headerRight:
            state.kind === "ready" && state.post.viewer.isAuthor
              ? () => (
                  <Pressable accessibilityRole="button" onPress={removePost} hitSlop={10} style={{ paddingHorizontal: space.sm }}>
                    <Text style={{ color: colors.danger, fontWeight: "700" }}>Xoá</Text>
                  </Pressable>
                )
              : undefined,
        }}
      />
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            tintColor={colors.brand}
            onRefresh={async () => {
              setRefreshing(true);
              await load();
              setVersion((value) => value + 1);
              setRefreshing(false);
            }}
          />
        }
      >
        {state.kind === "loading" ? <Loading /> : null}
        {state.kind === "missing" ? <Notice>Bài viết không tồn tại, đã bị xoá hoặc bạn không có quyền xem.</Notice> : null}
        {state.kind === "error" ? <Notice tone="danger">Không tải được bài viết. Kéo xuống để thử lại.</Notice> : null}
        {state.kind === "ready" ? (
          <>
            <PostCard key={`${state.post.id}:${version}`} post={state.post} full />
            <Text style={styles.count}>{state.post.commentCount} bình luận</Text>
            {state.comments.length === 0 ? <Text style={type.small}>Chưa có bình luận nào. Hãy mở đầu cuộc thảo luận!</Text> : null}
            {state.comments.map((comment) => (
              <CommentView key={comment.id} comment={comment} onReply={setReplyTo} onChanged={load} />
            ))}
          </>
        ) : null}
      </ScrollView>
      {state.kind === "ready" ? (
        <View style={styles.composer}>
          {replyTo ? (
            <View style={styles.replying}>
              <Text style={type.small} numberOfLines={1}>
                Trả lời {replyTo.author?.displayName ?? "bình luận"}
              </Text>
              <Pressable onPress={() => setReplyTo(null)} hitSlop={8}>
                <Icon name="close" size={16} color={colors.textFaint} />
              </Pressable>
            </View>
          ) : null}
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <View style={{ flexDirection: "row", alignItems: "flex-end", gap: space.sm }}>
            <TextInput
              style={styles.input}
              placeholder={replyTo ? "Viết câu trả lời…" : "Viết bình luận…"}
              placeholderTextColor={colors.textFaint}
              multiline
              maxLength={4000}
              value={draft}
              onChangeText={setDraft}
              accessibilityLabel="Bình luận"
            />
            <Pressable accessibilityRole="button" accessibilityLabel="Gửi" disabled={!draft.trim() || sending} onPress={send} style={[styles.send, (!draft.trim() || sending) && { opacity: 0.5 }]}>
              <Icon name="send" size={18} color="#fff" />
            </Pressable>
          </View>
        </View>
      ) : null}
    </KeyboardAvoidingView>
  );
}

function CommentView({ comment, onReply, onChanged, isReply = false }: { comment: Comment; onReply: (comment: Comment) => void; onChanged: () => void; isReply?: boolean }) {
  const [reporting, setReporting] = useState(false);

  const remove = () =>
    Alert.alert("Xoá bình luận?", undefined, [
      { text: "Huỷ", style: "cancel" },
      {
        text: "Xoá",
        style: "destructive",
        onPress: async () => {
          const result = await deleteComment(comment.id);
          if (result.ok) onChanged();
        },
      },
    ]);

  return (
    <View style={{ gap: space.sm }}>
      {comment.removed ? (
        <Text style={styles.removed}>Bình luận này đã bị gỡ.</Text>
      ) : (
        <View style={styles.comment}>
          <VoteColumn
            vote={comment.viewer.vote}
            score={comment.score}
            disabled={comment.viewer.isAuthor}
            onVote={async (value) => {
              const result = await voteComment(comment.id, value);
              return result.ok ? result.data : null;
            }}
          />
          <View style={{ flex: 1, gap: 4 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <AuthorAvatar author={comment.author} size={22} />
              <Text style={styles.author} numberOfLines={1}>
                {comment.author?.displayName}
              </Text>
              <Text style={type.small}>· {timeAgo(comment.createdAt)}</Text>
            </View>
            <Text style={styles.body}>{comment.body}</Text>
            <View style={{ flexDirection: "row", gap: space.md }}>
              {isReply ? null : (
                <Pressable onPress={() => onReply(comment)} hitSlop={6}>
                  <Text style={styles.action}>Trả lời</Text>
                </Pressable>
              )}
              {comment.viewer.isAuthor ? (
                <Pressable onPress={remove} hitSlop={6}>
                  <Text style={[styles.action, { color: colors.danger }]}>Xoá</Text>
                </Pressable>
              ) : (
                <Pressable onPress={() => setReporting(true)} hitSlop={6}>
                  <Text style={styles.action}>Báo cáo</Text>
                </Pressable>
              )}
            </View>
          </View>
        </View>
      )}
      {comment.replies.length ? (
        <View style={styles.replies}>
          {comment.replies.map((reply) => (
            <CommentView key={reply.id} comment={reply} onReply={onReply} onChanged={onChanged} isReply />
          ))}
        </View>
      ) : null}
      <ReportSheet visible={reporting} targetType="COMMENT" targetId={comment.id} onClose={() => setReporting(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.md, gap: space.md, paddingBottom: space.xl * 2 },
  count: { fontSize: 12, fontWeight: "800", letterSpacing: 1, color: colors.textFaint, textTransform: "uppercase" },
  comment: { flexDirection: "row", gap: space.sm, backgroundColor: colors.surface, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, padding: space.sm },
  replies: { marginLeft: space.md, paddingLeft: space.sm, borderLeftWidth: 2, borderLeftColor: colors.border, gap: space.sm },
  author: { fontSize: 13, fontWeight: "700", color: colors.text, flexShrink: 1 },
  body: { fontSize: 15, lineHeight: 21, color: "#334155" },
  action: { fontSize: 13, fontWeight: "700", color: colors.textFaint },
  removed: { fontSize: 13, fontStyle: "italic", color: colors.textFaint },
  composer: { borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.surface, padding: space.sm, paddingBottom: space.md, gap: 6 },
  replying: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.sm, paddingHorizontal: 4 },
  error: { fontSize: 13, color: colors.danger, paddingHorizontal: 4 },
  input: { flex: 1, minHeight: 42, maxHeight: 120, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceMuted, paddingHorizontal: 12, paddingTop: 10, paddingBottom: 10, fontSize: 15, color: colors.text },
  send: { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.brand, alignItems: "center", justifyContent: "center" },
});
