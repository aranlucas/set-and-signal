// Keep the existing SQLite image format. Browsers with native Base64 support
// can persist a set without building an intermediate string of every byte.
interface BrowserBytes extends Uint8Array {
  toBase64?(): string;
}

interface BrowserBytesConstructor extends Uint8ArrayConstructor {
  fromBase64?(value: string): Uint8Array;
}

const Bytes: BrowserBytesConstructor = Uint8Array;

export function decodeImage(value: string) {
  return Bytes.fromBase64?.(value) ?? Uint8Array.from(atob(value), (c) => c.codePointAt(0) ?? 0);
}

export function encodeImage(bytes: BrowserBytes) {
  if (bytes.toBase64) {
    return bytes.toBase64();
  }

  const parts: string[] = [];

  for (let i = 0; i < bytes.length; i += 8192) {
    parts.push(String.fromCodePoint(...bytes.subarray(i, i + 8192)));
  }

  return btoa(parts.join(""));
}
