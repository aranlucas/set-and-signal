import { useState } from "react";
import {
  adminUserResponse,
  adminUsersResponse,
  parsePayload,
  type AdminUserResponse,
  type AdminUsersResponse,
} from "@/shared/lib/schemas";
import { cloudApi } from "../data/cloud";
import { Card, Title, Info, Button, type ScreenProps } from "./ui";

export function Admin({ fail }: ScreenProps) {
  const [users, list] = useState<AdminUsersResponse>();
  const [detail, show] = useState<AdminUserResponse>();
  const [confirmed, confirm] = useState(false);

  async function select(id: string) {
    const payload = await cloudApi("/api/admin/user?id=" + encodeURIComponent(id));
    show(parsePayload(adminUserResponse, payload));
    confirm(false);
  }

  async function toggle() {
    if (!detail) {
      return;
    }

    if (!confirmed) {
      confirm(true);

      return;
    }

    const { id, disabled } = detail.user;
    await cloudApi("/api/admin/user/disable", {
      method: "POST",
      body: JSON.stringify({ id, disabled: !disabled }),
    });
    await select(id);
  }

  return (
    <>
      <Card>
        <Title>Administration</Title>
        <Button
          onPress={() =>
            void cloudApi("/api/admin/users")
              .then((data) => list(parsePayload(adminUsersResponse, data)))
              .catch(fail)
          }
        >
          Load accounts
        </Button>
        {users?.users.map((user) => (
          <Button key={user.id} onPress={() => void select(user.id).catch(fail)}>
            {user.name}
          </Button>
        ))}
      </Card>
      {detail ? (
        <Card>
          <Title>{detail.user.name}</Title>
          <Info>
            {detail.workouts.length} workouts · {detail.routines.length} routines ·{" "}
            {detail.bodyweight.length} weigh-ins
          </Info>
          {detail.workouts.slice(-10).map((w) => (
            <Info key={w.id}>
              {w.d} · {w.name} · {w.vol} {detail.unit}
            </Info>
          ))}
          <Button danger onPress={() => void toggle().catch(fail)}>
            {confirmed ? "Confirm " : ""}
            {detail.user.disabled ? "Enable account" : "Disable account"}
          </Button>
        </Card>
      ) : null}
    </>
  );
}
