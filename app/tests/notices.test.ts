import { afterEach, expect, it, vi } from "vitest";
import type { SnackbarHostRef } from "@expo/ui/jetpack-compose";
import { bindSnackbar, notify } from "../src/data/notices";

afterEach(() => bindSnackbar(null));

const hostWith = (showSnackbar: SnackbarHostRef["showSnackbar"]): SnackbarHostRef => ({
  showSnackbar,
});

it("shows a long dismissible snackbar on the bound host", () => {
  const showSnackbar = vi.fn().mockResolvedValue(null);
  bindSnackbar(hostWith(showSnackbar));
  notify("Saved");
  expect(showSnackbar).toHaveBeenCalledWith({
    message: "Saved",
    withDismissAction: true,
    duration: "long",
  });
});

it("ignores empty messages and an unbound host", () => {
  const showSnackbar = vi.fn();
  bindSnackbar(hostWith(showSnackbar));
  notify("");
  expect(showSnackbar).not.toHaveBeenCalled();
  bindSnackbar(null);
  expect(() => notify("Saved")).not.toThrow();
});

it("swallows a rejected snackbar instead of leaking an unhandled rejection", async () => {
  const unhandled = vi.fn();
  process.on("unhandledRejection", unhandled);
  bindSnackbar(hostWith(vi.fn().mockRejectedValue(new Error("host gone"))));
  notify("Saved");
  await new Promise<void>((resolve) => {
    setTimeout(resolve, 10);
  });
  process.off("unhandledRejection", unhandled);
  expect(unhandled).not.toHaveBeenCalled();
});
