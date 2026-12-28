import Constants from "expo-constants";
import { createAuthClient } from "better-auth/client";
import { oauthProviderClient } from "@better-auth/oauth-provider/client";
import * as AuthSession from "expo-auth-session";
import * as SecureStore from "expo-secure-store";
import { z } from "zod";

const SESSION_KEY = "set-and-signal-shared-session";

const sessionSchema = z.object({
  base: z.url(),
  user: z.object({ id: z.string(), name: z.string(), admin: z.boolean().optional() }),
  clientId: z.string(),
  accessToken: z.string(),
  refreshToken: z.string().optional(),
  issuedAt: z.number(),
  expiresIn: z.number(),
});

export type Session =
  | z.infer<typeof sessionSchema>
  | { cookie: true; base: string; user: { id: string; name: string; admin?: boolean } };

export const browserAccount = false;

const issuer = "https://auth.aranlucas.workers.dev/api/auth";

const discovery = {
  authorizationEndpoint: issuer + "/oauth2/authorize",
  tokenEndpoint: issuer + "/oauth2/token",
} satisfies AuthSession.DiscoveryDocument;

const authClient = createAuthClient({
  baseURL: issuer,
  plugins: [oauthProviderClient()],
  fetchOptions: {
    customFetchImpl: (input, init) => globalThis.fetch(input, init),
    redirect: "error",
    retry: 0,
    credentials: "omit",
  },
});

const tokenResponse = z.object({
  access_token: z.string().min(1),
  refresh_token: z.string().min(1).optional(),
  expires_in: z.number().positive(),
});

export async function sharedTokens(parameters: Record<string, string>) {
  const response = await authClient.$fetch("/oauth2/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(parameters).toString(),
    signal: AbortSignal.timeout(30000),
  });

  if (response.error) {
    throw new Error("Shared sign-in failed. Please sign in again.");
  }

  const tokens = tokenResponse.parse(response.data);

  return {
    accessToken: tokens.access_token,
    refreshToken: tokens.refresh_token,
    expiresIn: tokens.expires_in,
    issuedAt: Math.floor(Date.now() / 1000),
  };
}

export async function authorize(base: string): Promise<Session | null> {
  const scheme = z.string().min(1).parse(Constants.expoConfig?.scheme);
  const redirectUri = AuthSession.makeRedirectUri({ scheme, path: "auth/oauth" });
  const clientId = z.string().optional().parse(process.env.EXPO_PUBLIC_SHARED_AUTH_CLIENT_ID);

  if (!clientId) {
    throw new Error("EXPO_PUBLIC_SHARED_AUTH_CLIENT_ID is required");
  }

  const request = new AuthSession.AuthRequest({
    clientId,
    redirectUri,
    responseType: AuthSession.ResponseType.Code,
    usePKCE: true,
    scopes: ["workset", "offline_access"],
    extraParams: { resource: base + "/mcp" },
  });

  await request.makeAuthUrlAsync(discovery);
  const result = await request.promptAsync(discovery);

  if (result.type !== "success") {
    throw new Error("Sign-in cancelled");
  }

  if (!request.codeVerifier) {
    throw new Error("Could not verify sign-in");
  }

  const tokens = await sharedTokens({
    grant_type: "authorization_code",
    client_id: clientId,
    code: result.params.code,
    redirect_uri: redirectUri,
    code_verifier: request.codeVerifier,
    resource: base + "/mcp",
  });

  const identity = await fetch(base + "/api/native/me", {
    headers: { Authorization: `Bearer ${tokens.accessToken}` },
    signal: AbortSignal.timeout(30000),
  });

  if (!identity.ok) {
    throw new Error("Could not verify the signed-in account");
  }

  const { user } = z
    .object({ user: z.object({ id: z.string(), name: z.string(), admin: z.boolean().optional() }) })
    .parse(await identity.json());

  return {
    base,
    user,
    clientId,
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
    issuedAt: tokens.issuedAt,
    expiresIn: tokens.expiresIn,
  };
}

export async function restoreCredentials() {
  const raw = await SecureStore.getItemAsync(SESSION_KEY);

  return raw ? sessionSchema.parse(JSON.parse(raw)) : null;
}

export function storeCredentials(credentials: Session) {
  return SecureStore.setItemAsync(SESSION_KEY, JSON.stringify(credentials));
}

export function clearCredentials() {
  return SecureStore.deleteItemAsync(SESSION_KEY);
}

export function endBrowserSession() {
  return Promise.resolve();
}
