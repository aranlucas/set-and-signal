import { expect, it } from "vitest";
import { decodeImage, encodeImage } from "@/native/database-image";

it.each([0, 256, 8191, 8192, 8193, 65537])(
  "keeps %i bytes compatible with saved browser databases",
  (size) => {
    const bytes = Uint8Array.from({ length: size }, (_, i) => i % 256);
    const saved = btoa(Array.from(bytes, (n) => String.fromCodePoint(n)).join(""));

    expect(encodeImage(bytes)).toBe(saved);
    expect(decodeImage(saved)).toEqual(bytes);

    // Simulate browsers that still use the chunked encoder.
    Object.defineProperty(bytes, "toBase64", { value: undefined });
    expect(encodeImage(bytes)).toBe(saved);
  },
);
