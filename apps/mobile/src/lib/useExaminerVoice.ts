import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from "expo-audio";
import { File, Paths } from "expo-file-system";
import * as Speech from "expo-speech";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Platform } from "react-native";

/** A line that has not arrived in this long is read by the phone's own voice instead. */
const FETCH_TIMEOUT_MS = 12_000;
const TURN_PATH = "/turns/";

/** A short hash of a line's text, so a question that was edited gets fresh audio, not the old file. */
function textHash(text: string): string {
  let hash = 5381;
  for (let i = 0; i < text.length; i += 1) hash = ((hash * 33) ^ text.charCodeAt(i)) >>> 0;
  return hash.toString(36);
}

/**
 * MOB-14 — the examiner speaking. Plays the API's neural voice (an mp3 per
 * line, behind the session cookie, so it is fetched with the cookie and
 * played from a local file) and, when that is unavailable, slow or fails, the
 * phone's own English voice — so the test never stalls on audio.
 *
 * `prefetch` fetches the next line while the learner is still answering,
 * so the examiner replies without a loading pause. `clearTurnFiles` removes
 * the follow-up questions' files, which belong to one attempt only.
 */
export function useExaminerVoice(useServerVoice: boolean) {
  const [speaking, setSpeaking] = useState(false);
  const playerRef = useRef<AudioPlayer | null>(null);
  const cache = useRef(new Map<string, Promise<string | null>>());
  const loads = useRef(new Set<AbortController>());
  const finishRef = useRef<(() => void) | null>(null);
  // Local files and object URLs made for follow-up questions / the web build, to remove later.
  const turnFiles = useRef(new Set<string>());
  const objectUrls = useRef(new Set<string>());
  const turnObjectUrls = useRef(new Set<string>());
  // Bumped by every say/stop, so a line that was superseded while loading stays silent.
  const token = useRef(0);

  const load = useCallback(
    (url: string, text: string): Promise<string | null> => {
      if (!useServerVoice) return Promise.resolve(null);
      const key = `${url}#${textHash(text)}`;
      const known = cache.current.get(key);
      if (known) return known;
      const controller = new AbortController();
      loads.current.add(controller);
      const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
      const isTurn = url.includes(TURN_PATH);
      const pending = fetchToLocal(url, textHash(text), controller.signal, (uri, isObjectUrl) => {
        if (isObjectUrl) {
          objectUrls.current.add(uri);
          if (isTurn) turnObjectUrls.current.add(uri);
        } else if (isTurn) turnFiles.current.add(uri);
      })
        .catch(() => null)
        .then((uri) => {
          clearTimeout(timer);
          loads.current.delete(controller);
          // A failed or aborted load is not kept: the next attempt may work.
          if (!uri && cache.current.get(key) === pending) cache.current.delete(key);
          return uri;
        });
      cache.current.set(key, pending);
      return pending;
    },
    [useServerVoice],
  );

  /** Silences whatever is playing, without touching loads in flight (the next line may be prefetching). */
  const halt = useCallback(() => {
    token.current += 1;
    const player = playerRef.current;
    playerRef.current = null;
    if (player) {
      try {
        player.pause();
        player.remove();
      } catch {
        // Already released.
      }
    }
    void Speech.stop();
    finishRef.current?.();
    finishRef.current = null;
  }, []);

  /** Stops the voice and abandons loads in flight. */
  const stop = useCallback(() => {
    halt();
    for (const controller of loads.current) controller.abort();
    loads.current.clear();
    setSpeaking(false);
  }, [halt]);

  /** Resolves when the line has been said (or was stopped). */
  const say = useCallback(
    async (url: string, text: string): Promise<void> => {
      halt();
      const mine = token.current;
      setSpeaking(true);
      try {
        // Playback mode: out of the loudspeaker, also with the silent switch on.
        await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => undefined);
        const uri = await load(url, text);
        if (token.current !== mine) return;
        if (uri && (await playFile(uri, playerRef, finishRef))) return;
        if (token.current !== mine) return;
        await speakWithPhone(text, finishRef);
      } finally {
        if (token.current === mine) setSpeaking(false);
      }
    },
    [load, halt],
  );

  const prefetch = useCallback((url: string, text: string) => void load(url, text), [load]);

  /** Deletes the follow-up questions' voice files (call once the attempt is submitted or abandoned). */
  const clearTurnFiles = useCallback(() => {
    for (const uri of turnFiles.current) {
      try {
        new File(uri).delete();
      } catch {
        // Already gone.
      }
    }
    turnFiles.current.clear();
    for (const uri of turnObjectUrls.current) {
      URL.revokeObjectURL(uri);
      objectUrls.current.delete(uri);
    }
    turnObjectUrls.current.clear();
    for (const url of [...cache.current.keys()]) if (url.includes(TURN_PATH)) cache.current.delete(url);
  }, []);

  useEffect(() => {
    const urls = objectUrls.current;
    return () => {
      stop();
      for (const uri of urls) URL.revokeObjectURL(uri);
      urls.clear();
    };
  }, [stop]);

  return useMemo(() => ({ speaking, say, prefetch, stop, clearTurnFiles }), [speaking, say, prefetch, stop, clearTurnFiles]);
}

async function fetchToLocal(url: string, hash: string, signal: AbortSignal, remember: (uri: string, isObjectUrl: boolean) => void): Promise<string | null> {
  if (Platform.OS === "web") {
    const response = await fetch(url, { credentials: "include", signal });
    if (!response.ok) return null;
    const objectUrl = URL.createObjectURL(await response.blob());
    remember(objectUrl, true);
    return objectUrl;
  }
  const name = `examiner-${url.replace(/[^a-zA-Z0-9]+/g, "_").slice(-90)}-${hash}.mp3`;
  const file = new File(Paths.cache, name);
  // Already on the phone (a line never changes for the same text): no request at all.
  if (file.exists && file.size > 0) {
    remember(file.uri, false);
    return file.uri;
  }
  const response = await fetch(url, { credentials: "include", signal });
  if (!response.ok) return null;
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.length === 0) return null;
  // Written beside, then moved into place, so a half-written file is never played.
  const part = new File(Paths.cache, `${name}.part`);
  part.create({ overwrite: true });
  part.write(bytes);
  try {
    await part.move(file, { overwrite: true });
  } catch {
    remember(part.uri, false);
    return part.uri;
  }
  remember(file.uri, false);
  return file.uri;
}

function playFile(uri: string, playerRef: { current: AudioPlayer | null }, finishRef: { current: (() => void) | null }): Promise<boolean> {
  return new Promise((resolve) => {
    let settled = false;
    let player: AudioPlayer;
    try {
      player = createAudioPlayer({ uri });
    } catch {
      resolve(false);
      return;
    }
    playerRef.current = player;
    const subscription = player.addListener("playbackStatusUpdate", (status) => {
      if (status.didJustFinish) done(true);
    });
    // A file that never loads must not hang the test; neither must one that never ends.
    const loadWatchdog = setTimeout(() => {
      if (!player.isLoaded) done(false);
    }, 8_000);
    const hardCap = setTimeout(() => done(true), 90_000);
    function done(played: boolean) {
      if (settled) return;
      settled = true;
      clearTimeout(loadWatchdog);
      clearTimeout(hardCap);
      finishRef.current = null;
      subscription.remove();
      if (playerRef.current === player) playerRef.current = null;
      try {
        player.pause();
        player.remove();
      } catch {
        // Already released.
      }
      resolve(played);
    }
    finishRef.current = () => done(true);
    try {
      player.play();
    } catch {
      done(false);
    }
  });
}

function speakWithPhone(text: string, finishRef: { current: (() => void) | null }): Promise<void> {
  return new Promise((resolve) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      clearTimeout(safety);
      finishRef.current = null;
      resolve();
    };
    // Some engines never report the end — never let the test hang on it.
    const safety = setTimeout(done, 3_000 + text.length * 90);
    finishRef.current = done;
    try {
      Speech.speak(text, { language: "en-GB", rate: 0.95, onDone: done, onStopped: done, onError: done });
    } catch {
      done();
    }
  });
}
