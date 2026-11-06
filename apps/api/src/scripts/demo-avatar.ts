import { crc32, deflateSync } from "node:zlib";

/**
 * QA-06 — a generated profile picture for the demo accounts: a soft gradient
 * with the person's initials. A drawn illustration, never a photo of a real
 * person. Built from raw PNG chunks with node:zlib so it needs no dependency.
 */

const SIZE = 256;
const SCALE = 10; // each font pixel becomes 10 x 10

// 5 x 7 bitmap letters, one string per row.
const FONT: Record<string, string[]> = {
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  B: ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
  C: ["01110", "10001", "10000", "10000", "10000", "10001", "01110"],
  D: ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  F: ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
  G: ["01110", "10001", "10000", "10111", "10001", "10001", "01111"],
  H: ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
  I: ["01110", "00100", "00100", "00100", "00100", "00100", "01110"],
  J: ["00111", "00010", "00010", "00010", "00010", "10010", "01100"],
  K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
  L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  M: ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
  N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
  O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  P: ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
  Q: ["01110", "10001", "10001", "10001", "10101", "10010", "01101"],
  R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  U: ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
  V: ["10001", "10001", "10001", "10001", "10001", "01010", "00100"],
  W: ["10001", "10001", "10001", "10101", "10101", "10101", "01010"],
  X: ["10001", "10001", "01010", "00100", "01010", "10001", "10001"],
  Y: ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
  Z: ["11111", "00001", "00010", "00100", "01000", "10000", "11111"],
};

export type Rgb = [number, number, number];

function chunk(type: string, data: Buffer): Buffer {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length, 0);
  head.write(type, 4, "ascii");
  const tail = Buffer.alloc(4);
  tail.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])), 0);
  return Buffer.concat([head, data, tail]);
}

/** A 256 px PNG: vertical gradient from `top` to `bottom`, white initials in the middle. */
export function initialsAvatarPng(initials: string, top: Rgb, bottom: Rgb): Buffer {
  const letters = [...initials.toUpperCase()].slice(0, 2);
  if (letters.length === 0 || letters.some((letter) => !FONT[letter])) throw new Error(`Cannot draw initials "${initials}" (A-Z only).`);

  const gap = SCALE;
  const textWidth = letters.length * 5 * SCALE + (letters.length - 1) * gap;
  const left = Math.floor((SIZE - textWidth) / 2);
  const topY = Math.floor((SIZE - 7 * SCALE) / 2);

  const rows: Buffer[] = [];
  for (let y = 0; y < SIZE; y += 1) {
    const row = Buffer.alloc(1 + SIZE * 3); // first byte: filter type 0
    const mix = y / (SIZE - 1);
    const base = [0, 1, 2].map((channel) => Math.round(top[channel] + (bottom[channel] - top[channel]) * mix));
    for (let x = 0; x < SIZE; x += 1) {
      let color = base;
      const relativeY = y - topY;
      if (relativeY >= 0 && relativeY < 7 * SCALE) {
        const relativeX = x - left;
        const slot = Math.floor(relativeX / (5 * SCALE + gap));
        const inSlot = relativeX - slot * (5 * SCALE + gap);
        if (relativeX >= 0 && slot < letters.length && inSlot < 5 * SCALE) {
          const lit = FONT[letters[slot]][Math.floor(relativeY / SCALE)][Math.floor(inSlot / SCALE)] === "1";
          if (lit) color = [255, 255, 255];
        }
      }
      row[1 + x * 3] = color[0];
      row[2 + x * 3] = color[1];
      row[3 + x * 3] = color[2];
    }
    rows.push(row);
  }

  const header = Buffer.alloc(13);
  header.writeUInt32BE(SIZE, 0);
  header.writeUInt32BE(SIZE, 4);
  header[8] = 8; // bit depth
  header[9] = 2; // colour type: RGB

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(Buffer.concat(rows))),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}
