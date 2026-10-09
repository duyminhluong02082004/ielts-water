import { File } from "expo-file-system";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import { Platform } from "react-native";
import type { Account } from "./account";
import { API_BASE_URL, api, type ApiResult } from "./api";
import { multipartBody, newBoundary } from "./multipart";

/**
 * ACC-11 on the app — the same profile picture as the website. The picture is
 * served only to its owner's session, so the app fetches it itself (the
 * session travels with fetch) and shows it as a data URI: an image component
 * would not send the session cookie on its own. Its URL carries a version, so
 * a new picture is a new URL and is fetched again.
 */

const cache = new Map<string, string>();

export async function loadAvatar(avatarUrl: string): Promise<string | null> {
  const known = cache.get(avatarUrl);
  if (known) return known;
  try {
    const response = await fetch(`${API_BASE_URL}${avatarUrl}`, { credentials: "include" });
    if (!response.ok) return null;
    const type = response.headers.get("content-type") ?? "image/jpeg";
    const uri = `data:${type};base64,${toBase64(new Uint8Array(await response.arrayBuffer()))}`;
    cache.set(avatarUrl, uri);
    return uri;
  } catch {
    return null;
  }
}

/**
 * Picks a photo, crops it square (the picker's own editor), scales it to 512
 * px as a JPEG well under the API's 1 MB limit, and uploads it. Resolves to
 * the updated account, "cancelled", or an error message.
 */
export async function pickAndUploadAvatar(): Promise<{ account: Account } | "cancelled" | { error: string }> {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) return { error: "Bạn chưa cho phép truy cập ảnh. Hãy bật trong Cài đặt." };
  const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsEditing: true, aspect: [1, 1], quality: 1 });
  if (picked.canceled || !picked.assets[0]) return "cancelled";

  try {
    const rendered = await ImageManipulator.manipulate(picked.assets[0].uri).resize({ width: 512, height: 512 }).renderAsync();
    const image = await rendered.saveAsync({ compress: 0.85, format: SaveFormat.JPEG });
    const bytes = Platform.OS === "web" ? new Uint8Array(await (await fetch(image.uri)).arrayBuffer()) : await new File(image.uri).bytes();
    const boundary = newBoundary();
    const response = await fetch(`${API_BASE_URL}/api/v1/auth/avatar`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": `multipart/form-data; boundary=${boundary}` },
      body: multipartBody(boundary, {}, { name: "avatar", filename: "avatar.jpg", type: "image/jpeg", bytes }) as unknown as BodyInit,
    });
    if (response.ok) return { account: (await response.json()) as Account };
    return { error: response.status === 413 ? "Ảnh quá lớn." : "Chưa đổi được ảnh đại diện. Hãy thử lại." };
  } catch {
    return { error: "Không gửi được ảnh. Kiểm tra mạng rồi thử lại." };
  }
}

export const removeAvatar = (): Promise<ApiResult<Account>> => api<Account>("/auth/avatar", { method: "DELETE" });

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

/** Base64 without relying on a global btoa (not every JS engine the app runs on has one). */
function toBase64(bytes: Uint8Array): string {
  let out = "";
  for (let index = 0; index < bytes.length; index += 3) {
    const a = bytes[index];
    const b = bytes[index + 1];
    const c = bytes[index + 2];
    out += ALPHABET[a >> 2] + ALPHABET[((a & 3) << 4) | ((b ?? 0) >> 4)];
    out += b === undefined ? "=" : ALPHABET[((b & 15) << 2) | ((c ?? 0) >> 6)];
    out += c === undefined ? "=" : ALPHABET[c & 63];
  }
  return out;
}
