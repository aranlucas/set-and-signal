import { api, getSession } from "@/shared/lib/api";

export const browserAccount = true;

export async function restoreCredentials() {
  if (import.meta.env.VITE_DEMO === "1") {
    return null;
  }

  const { user } = await getSession();

  return user ? { cookie: true, base: location.origin, user } : null;
}

export function authorize() {
  if (import.meta.env.VITE_DEMO === "1") {
    throw new Error("Sign-in is unavailable in the offline demo.");
  }

  location.assign("/api/auth/login");

  return Promise.resolve(null);
}

export async function endBrowserSession() {
  await api("/api/logout", { method: "POST", body: "{}" });
}

// The server owns the HttpOnly cookie. There is no browser refresh token.
export function sharedTokens(): never {
  throw new Error("Use browser sign-in");
}

export function storeCredentials(): never {
  throw new Error("Use browser sign-in");
}

export function clearCredentials() {
  return Promise.resolve();
}
