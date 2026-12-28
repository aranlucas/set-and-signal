import type { ConfigContext, ExpoConfig } from "expo/config";

// QA builds install alongside the regular app on both native platforms.
export default function appConfig({ config }: ConfigContext): ExpoConfig {
  const base = {
    ...config,
    name: config.name ?? "Set & Signal",
    slug: config.slug ?? "fivefold-5x5",
  };

  const qa = process.env.FITNESS_QA === "1";
  const scheme = qa ? "setandsignalqa" : "fivefold";

  return {
    ...base,
    name: qa ? "Set & Signal QA" : base.name,
    scheme,
    ios: { ...base.ios, bundleIdentifier: qa ? "app.fivefold.lifts.qa" : "app.fivefold.lifts" },
    android: {
      ...base.android,
      package: qa ? "app.fivefold.lifts.qa" : "app.fivefold.lifts",
      intentFilters: [
        ...(base.android?.intentFilters ?? []),
        {
          action: "VIEW",
          category: ["BROWSABLE", "DEFAULT"],
          data: [{ scheme, host: "auth", path: "/oauth" }],
        },
      ],
    },
  };
}
