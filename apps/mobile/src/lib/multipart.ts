/**
 * A multipart/form-data body, built byte for byte: text fields, then one file
 * part. On a phone the app's fetch is expo/fetch, whose FormData handling
 * does not read React Native's { uri } file parts, so uploads send this.
 */
export function multipartBody(
  boundary: string,
  fields: Record<string, string>,
  file: { name: string; filename: string; type: string; bytes: Uint8Array },
): Uint8Array {
  const encoder = new TextEncoder();
  const head =
    Object.entries(fields)
      .map(([name, value]) => `--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`)
      .join("") +
    `--${boundary}\r\nContent-Disposition: form-data; name="${file.name}"; filename="${file.filename}"\r\nContent-Type: ${file.type}\r\n\r\n`;
  const parts = [encoder.encode(head), file.bytes, encoder.encode(`\r\n--${boundary}--\r\n`)];
  const body = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    body.set(part, offset);
    offset += part.length;
  }
  return body;
}

export function newBoundary(): string {
  return `----ieltswater${Date.now().toString(16)}${Math.random().toString(16).slice(2)}`;
}

/** Like multipartBody, with any number of file parts (ADM-01: up to three screenshots on a report). */
export function multipartBodyMany(
  boundary: string,
  fields: Record<string, string>,
  files: { name: string; filename: string; type: string; bytes: Uint8Array }[],
): Uint8Array {
  const encoder = new TextEncoder();
  const parts: Uint8Array[] = [
    encoder.encode(Object.entries(fields).map(([name, value]) => `--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`).join("")),
  ];
  for (const file of files) {
    parts.push(encoder.encode(`--${boundary}\r\nContent-Disposition: form-data; name="${file.name}"; filename="${file.filename}"\r\nContent-Type: ${file.type}\r\n\r\n`), file.bytes, encoder.encode("\r\n"));
  }
  parts.push(encoder.encode(`--${boundary}--\r\n`));
  const body = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    body.set(part, offset);
    offset += part.length;
  }
  return body;
}
