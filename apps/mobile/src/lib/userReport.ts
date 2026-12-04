import { File } from "expo-file-system";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import { Platform } from "react-native";
import { API_BASE_URL } from "./api";
import { multipartBodyMany, newBoundary } from "./multipart";
import type { ReportReason } from "./community";

/** ADM-01 — report a person: a reason, a description of at least 20 characters and up to three screenshots. */
export const USER_REPORT_DETAILS_MIN = 20;
export const MAX_EVIDENCE_IMAGES = 3;

export type EvidenceImage = { filename: string; type: string; bytes: Uint8Array };

/**
 * Lets the person pick up to three screenshots, scales each to at most 1600 px
 * wide as a JPEG (well under the API's 3 MB per image) and reads the bytes.
 */
export async function pickEvidenceImages(): Promise<EvidenceImage[] | "cancelled" | { error: string }> {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) return { error: "Bạn chưa cho phép truy cập ảnh. Hãy bật trong Cài đặt." };
  const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsMultipleSelection: true, selectionLimit: MAX_EVIDENCE_IMAGES, quality: 1 });
  if (picked.canceled || picked.assets.length === 0) return "cancelled";
  try {
    const images: EvidenceImage[] = [];
    for (const [index, asset] of picked.assets.slice(0, MAX_EVIDENCE_IMAGES).entries()) {
      const context = ImageManipulator.manipulate(asset.uri);
      if (asset.width > 1600) context.resize({ width: 1600 });
      const rendered = await context.renderAsync();
      const image = await rendered.saveAsync({ compress: 0.8, format: SaveFormat.JPEG });
      const bytes = Platform.OS === "web" ? new Uint8Array(await (await fetch(image.uri)).arrayBuffer()) : await new File(image.uri).bytes();
      images.push({ filename: `evidence-${index + 1}.jpg`, type: "image/jpeg", bytes });
    }
    return images;
  } catch {
    return { error: "Không đọc được ảnh. Hãy thử lại." };
  }
}

export type ReportUserResult = { ok: true } | { ok: false; message: string };

export async function reportUser(input: { targetId: string; reason: ReportReason; details: string; images: EvidenceImage[] }): Promise<ReportUserResult> {
  const boundary = newBoundary();
  try {
    const response = await fetch(`${API_BASE_URL}/api/v1/community/user-reports`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": `multipart/form-data; boundary=${boundary}` },
      body: multipartBodyMany(
        boundary,
        { targetId: input.targetId, reason: input.reason, details: input.details },
        input.images.map((image) => ({ name: "images", filename: image.filename, type: image.type, bytes: image.bytes })),
      ) as unknown as BodyInit,
    });
    if (response.ok) return { ok: true };
    const body = (await response.json().catch(() => null)) as { error?: { code?: string } } | null;
    const code = body?.error?.code;
    if (code === "ALREADY_REPORTED") return { ok: false, message: "Bạn đã báo cáo người này rồi. Đội kiểm duyệt sẽ xem xét." };
    if (code === "EVIDENCE_REQUIRED") return { ok: false, message: "Hãy đính kèm ít nhất một ảnh chụp màn hình." };
    if (code === "UNSUPPORTED_FILE") return { ok: false, message: "Chỉ nhận ảnh PNG, JPEG hoặc WebP." };
    if (response.status === 429) return { ok: false, message: "Bạn đã gửi nhiều báo cáo hôm nay. Hãy thử lại vào ngày mai." };
    return { ok: false, message: "Chưa gửi được báo cáo. Hãy thử lại." };
  } catch {
    return { ok: false, message: "Không gửi được báo cáo. Kiểm tra mạng rồi thử lại." };
  }
}
