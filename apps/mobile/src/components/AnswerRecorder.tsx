import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioPlayer,
  useAudioPlayerStatus,
  useAudioRecorder,
  useAudioRecorderState,
} from "expo-audio";
import { useEffect, useRef, useState } from "react";
import { Linking, Pressable, StyleSheet, Text, View } from "react-native";
import { MIN_RECORDING_MS } from "../lib/speaking";
import { colors, radius, space, type } from "../lib/theme";
import { Button } from "./ui";

type Take = { uri: string; durationMs: number; startedAt: string; completedAt: string };

const clock = (ms: number) => {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
};

/**
 * MOB-07 — record one answer on the phone: record → stop → listen → save
 * (upload) or record again. Stops by itself at the part's limit; a take
 * under a second is not kept. Saving is the caller's (it uploads).
 */
export function AnswerRecorder({
  maxSeconds,
  savedUrl,
  onSave,
}: {
  maxSeconds: number;
  /** The answer already saved for this question, to listen to. */
  savedUrl: string | null;
  /** Uploads a take; resolves to an error message, or null when saved. */
  onSave: (take: Take) => Promise<string | null>;
}) {
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const state = useAudioRecorderState(recorder, 250);
  const [take, setTake] = useState<Take | null>(null);
  const [message, setMessage] = useState<{ text: string; settings?: boolean } | null>(null);
  const [saving, setSaving] = useState(false);
  const startedAt = useRef<string | null>(null);
  // Stops the take at the part's limit.
  const limitTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (limitTimer.current) clearTimeout(limitTimer.current);
    },
    [],
  );

  async function start() {
    setMessage(null);
    const permission = await requestRecordingPermissionsAsync();
    if (!permission.granted) {
      setMessage({ text: "Bạn chưa cho phép dùng micro. Hãy bật micro cho app trong Cài đặt.", settings: true });
      return;
    }
    await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
    await recorder.prepareToRecordAsync();
    startedAt.current = new Date().toISOString();
    recorder.record();
    if (limitTimer.current) clearTimeout(limitTimer.current);
    limitTimer.current = setTimeout(() => void stop(), maxSeconds * 1000);
  }

  async function stop() {
    if (limitTimer.current) clearTimeout(limitTimer.current);
    limitTimer.current = null;
    // The recorder's own clock, not the last rendered value: an auto-stop runs from a timer.
    const durationMs = Math.max(recorder.getStatus().durationMillis, state.durationMillis);
    await recorder.stop();
    // Back to playback mode, so a take plays from the speaker rather than the earpiece.
    await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
    if (!recorder.uri || durationMs < MIN_RECORDING_MS) {
      setMessage({ text: "Bản ghi quá ngắn. Hãy ghi lại câu trả lời." });
      return;
    }
    setTake({ uri: recorder.uri, durationMs, startedAt: startedAt.current ?? new Date().toISOString(), completedAt: new Date().toISOString() });
  }

  async function save() {
    if (!take) return;
    setSaving(true);
    const error = await onSave(take);
    setSaving(false);
    if (error) setMessage({ text: error });
    else {
      setTake(null);
      setMessage(null);
    }
  }

  if (state.isRecording) {
    const left = maxSeconds * 1000 - state.durationMillis;
    return (
      <View style={styles.box}>
        <View style={styles.liveRow}>
          <View style={styles.liveDot} />
          <Text style={styles.liveText}>Đang ghi âm · {clock(state.durationMillis)}</Text>
          <Text style={[type.small, left < 15_000 && { color: colors.danger, fontWeight: "700" }]}>còn {clock(left)}</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Dừng ghi âm" onPress={() => void stop()} style={[styles.mic, styles.micStop]}>
          <View style={styles.stopSquare} />
        </Pressable>
        <Text style={type.small}>Bấm để dừng</Text>
      </View>
    );
  }

  return (
    <View style={styles.box}>
      {take ? (
        <>
          <Text style={styles.takeTitle}>Bản ghi mới · {clock(take.durationMs)}</Text>
          <Playback key={take.uri} uri={take.uri} label="Nghe lại bản ghi" />
          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <Button label="Ghi lại" variant="secondary" onPress={() => void start()} disabled={saving} />
            </View>
            <View style={{ flex: 1 }}>
              <Button label="Lưu câu trả lời" loading={saving} onPress={() => void save()} />
            </View>
          </View>
        </>
      ) : (
        <>
          {savedUrl ? <Playback key={savedUrl} uri={savedUrl} label="Nghe câu trả lời đã lưu" /> : null}
          <Pressable accessibilityRole="button" accessibilityLabel={savedUrl ? "Ghi âm lại" : "Bắt đầu ghi âm"} onPress={() => void start()} style={styles.mic}>
            <View style={styles.micDot} />
          </Pressable>
          <Text style={type.small}>{savedUrl ? "Bấm để ghi lại (bản mới thay bản cũ khi lưu)" : `Bấm để ghi âm · tối đa ${clock(maxSeconds * 1000)}`}</Text>
        </>
      )}
      {message ? (
        <View style={{ gap: 6, alignItems: "center" }}>
          <Text style={styles.warn}>{message.text}</Text>
          {message.settings ? <Button label="Mở Cài đặt" variant="ghost" onPress={() => void Linking.openSettings()} /> : null}
        </View>
      ) : null}
    </View>
  );
}

/** Plays one recording (a local take or a saved one's signed URL). */
export function Playback({ uri, label }: { uri: string; label: string }) {
  const player = useAudioPlayer(uri);
  const status = useAudioPlayerStatus(player);
  const playing = status.playing;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={playing ? "Tạm dừng" : label}
      onPress={() => {
        if (playing) player.pause();
        else {
          if (status.didJustFinish || (status.duration > 0 && status.currentTime >= status.duration - 0.1)) void player.seekTo(0);
          player.play();
        }
      }}
      style={styles.play}
    >
      <Text style={styles.playIcon}>{playing ? "❚❚" : "▶"}</Text>
      <Text style={styles.playLabel}>{playing ? `Đang phát · ${clock(status.currentTime * 1000)}` : label}</Text>
      {status.duration > 0 ? <Text style={type.small}>{clock(status.duration * 1000)}</Text> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: { alignItems: "center", gap: space.sm, paddingVertical: space.sm },
  mic: { width: 76, height: 76, borderRadius: 38, backgroundColor: colors.danger, alignItems: "center", justifyContent: "center" },
  micDot: { width: 26, height: 26, borderRadius: 13, backgroundColor: "#fff" },
  micStop: { backgroundColor: colors.navy },
  stopSquare: { width: 24, height: 24, borderRadius: 4, backgroundColor: "#fff" },
  liveRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  liveDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.danger },
  liveText: { fontSize: 15, fontWeight: "800", color: colors.text },
  takeTitle: { fontSize: 15, fontWeight: "800", color: colors.text },
  row: { flexDirection: "row", gap: space.sm, alignSelf: "stretch" },
  play: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    alignSelf: "stretch",
    borderWidth: 1,
    borderColor: colors.brandSoftBorder,
    backgroundColor: colors.brandSoft,
    borderRadius: radius.md,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  playIcon: { fontSize: 14, fontWeight: "900", color: colors.brandInk, width: 18, textAlign: "center" },
  playLabel: { flex: 1, fontSize: 14, fontWeight: "700", color: colors.brandInk },
  warn: { fontSize: 13, color: colors.danger, textAlign: "center" },
});
