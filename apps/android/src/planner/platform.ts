export const demo = false;

export function initialRoute() {
  return "";
}

export function legacyProfile(_owner: string): string | null {
  return null;
}

export function updateRoute(_route: string) {}

export function listenRoute(_listener: () => void) {
  return () => {};
}

export function writeGuest(_raw: string, _expected?: string | null) {
  return false;
}
