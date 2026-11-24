import { Alert, Platform } from "react-native";

/**
 * A yes/no question that works on the phone (a native dialog) and in the web
 * build (where React Native's Alert does nothing).
 */
export function confirmAction(opts: { title: string; message?: string; confirmLabel: string; cancelLabel?: string; destructive?: boolean }, onConfirm: () => void, onCancel?: () => void): void {
  if (Platform.OS === "web") {
    const text = opts.message ? `${opts.title}\n\n${opts.message}` : opts.title;
    if (typeof window !== "undefined" && window.confirm(text)) onConfirm();
    else onCancel?.();
    return;
  }
  Alert.alert(
    opts.title,
    opts.message,
    [
      { text: opts.cancelLabel ?? "Huỷ", style: "cancel", onPress: onCancel },
      { text: opts.confirmLabel, style: opts.destructive ? "destructive" : "default", onPress: onConfirm },
    ],
    { onDismiss: onCancel },
  );
}

/** A one-button message that also works on web. */
export function tell(title: string, message?: string): void {
  if (Platform.OS === "web") {
    if (typeof window !== "undefined") window.alert(message ? `${title}\n\n${message}` : title);
    return;
  }
  Alert.alert(title, message);
}
