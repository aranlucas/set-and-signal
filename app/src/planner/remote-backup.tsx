import { useEffect, useState } from "react";
import { z } from "zod";
import { useCloudUser } from "../data/cloud";
import { backupConfig, healthName } from "./platform";
import type { AppState } from "@/shared/lib/types";
import { Button, Info, Input, Title, type ScreenProps } from "./ui";

const destination = z.object({ folder: z.url(), user: z.string(), password: z.string() });

async function upload(config: string, state: AppState) {
  const { folder, user, password } = destination.parse(JSON.parse(config));
  const url = new URL(folder);

  if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash) {
    throw new Error("Enter an HTTPS WebDAV folder without credentials or query parameters.");
  }

  url.pathname = url.pathname.replace(/\/?$/, "/") + "training-" + Date.now() + ".json";
  const headers = new Headers({ "Content-Type": "application/json" });

  if (user) {
    headers.set(
      "Authorization",
      "Basic " +
        btoa(
          Array.from(new TextEncoder().encode(user + ":" + password), (n) =>
            String.fromCodePoint(n),
          ).join(""),
        ),
    );
  }

  const response = await fetch(url.href, {
    method: "PUT",
    body: JSON.stringify({ ...state, active: null }),
    headers,
    credentials: "omit",
    redirect: "error",
  });

  if (!response.ok) {
    throw new Error("WebDAV upload failed (" + response.status + ").");
  }
}

export async function autoBackup(owner: string, state: AppState) {
  const config = await backupConfig(owner);

  if (config) {
    await upload(config, state);
  }
}

export function RemoteBackup({ state, fail }: Pick<ScreenProps, "state" | "fail">) {
  const owner = useCloudUser()?.id ?? "";
  const [folder, set] = useState("");
  const [user, login] = useState("");
  const [password, secret] = useState("");
  const [enabled, enable] = useState(false);
  const [busy, wait] = useState(false);
  useEffect(() => {
    void backupConfig(owner)
      .then((config) => enable(!!config))
      .catch(fail);
  }, [owner, fail]);

  async function connect() {
    wait(true);

    try {
      const config = JSON.stringify({ folder, user, password });
      await upload(config, state);
      await backupConfig(owner, config);
      enable(true);
      secret("");
    } catch (error) {
      fail(error);
    }

    wait(false);
  }

  return (
    <>
      <Title>WebDAV backups</Title>
      <Info>
        Send a planner backup now and after each completed planner workout. Includes synced training
        and measurements. Excludes photos and unfinished workouts.{" "}
        {healthName
          ? "Credentials stay in device secure storage."
          : "Enabled until this page reloads. The server must allow browser uploads."}
      </Info>
      {enabled ? (
        <Button
          onPress={() =>
            void backupConfig(owner, "")
              .then(() => enable(false))
              .catch(fail)
          }
        >
          Disable automatic backups
        </Button>
      ) : (
        <>
          <Input label="HTTPS WebDAV folder" value={folder} set={set} />
          <Input label="WebDAV username" value={user} set={login} />
          <Input label="App password" secure value={password} set={secret} />
          <Button disabled={!folder || busy} onPress={() => void connect().catch(fail)}>
            {busy ? "Uploading…" : "Back up and enable"}
          </Button>
        </>
      )}
    </>
  );
}
