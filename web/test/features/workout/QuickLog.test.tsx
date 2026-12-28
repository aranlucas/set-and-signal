import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { QuickLog } from "../../../../apps/android/src/components/quick-log";

it("renders the native log on web with individual set labels and progress", () => {
  const html = renderToStaticMarkup(
    <QuickLog
      exercises={[
        {
          name: "Squat",
          sets: [
            { label: "60 kg × 5", done: true },
            { label: "65 kg × 5", done: false },
          ],
          onPress: vi.fn(),
        },
      ]}
    />,
  );

  expect(html).toContain("Squat, 1, 60 kg × 5");
  expect(html).toContain("Squat, 2, 65 kg × 5");
  expect(html).toContain("1 / 2");
});
