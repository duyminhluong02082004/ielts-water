import { activateKeepAwakeAsync, deactivateKeepAwake } from "expo-keep-awake";
import { useEffect } from "react";
import { Platform } from "react-native";

const TAG = "ielts-exam";

/**
 * MOB-17: keeps the screen on while a timed sitting is running (Reading, Listening, Speaking examiner room),
 * so the phone does not lock mid-exam. Released when `active` turns false (finish, pause) and on unmount.
 */
export function useExamKeepAwake(active: boolean): void {
  useEffect(() => {
    if (!active || Platform.OS === "web") return;
    void activateKeepAwakeAsync(TAG).catch(() => undefined);
    return () => {
      void deactivateKeepAwake(TAG).catch(() => undefined);
    };
  }, [active]);
}
