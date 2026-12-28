<img src="assets/icon.svg" width="64" height="64" alt="App icon">

# Set & Signal

One React Native package serves [Set & Signal](../README.md) on Android, iOS and web. Expo supplies the native builds. Vite builds the browser entry for the Go server. Without an account you can plan and record custom workouts and 5×5 sessions offline.
Signed in to a Set & Signal server, it also records and syncs planned routines and can
publish Garmin workouts. Design rules are in [DESIGN.md](DESIGN.md).

## Workout screens

The five tabs and planner use [Expo UI](https://docs.expo.dev/versions/latest/sdk/ui/universal/).
The Android entry sets the Compose theme. iOS and web share the universal
controls in `src/native/controls.tsx`. The iOS stack applies SwiftUI layout
and accessibility modifiers, and the web stack supplies browser semantics.
Each platform has one Host at the root. Keep screen content in the same tree
so the timer, editors and sheets use the same theme as the workout.

Color roles live in `src/components/palette.ts`. New profiles default to Dark.
Existing Light, Dark and System preferences carry over.

## Develop

Use Node 24+ and pnpm 12. Android needs JDK 17 and Android SDK 37. iOS needs macOS, Xcode and CocoaPods. Run these commands from this directory.

```sh
pnpm install --frozen-lockfile
pnpm run check      # lint, types, format, tests, perf gate
pnpm web            # browser with Vite
pnpm android        # build, install and start Metro
pnpm ios            # build and run on an iOS simulator
pnpm build          # production browser assets for Go
pnpm build:ios      # export the iOS JavaScript bundle
pnpm build:android  # export the Android JavaScript bundle
pnpm start          # Metro only, for later JS changes
```

Sign-in needs `EXPO_PUBLIC_API_URL` (the server's browser origin) and
`EXPO_PUBLIC_SHARED_AUTH_CLIENT_ID` in the build environment. The client is a public
native Auth client with PKCE, redirect `fivefold://auth/oauth` and scopes
`workset offline_access`.

## Installed-app tests

Installed-app tests **clear the QA app’s data** (`app.fivefold.lifts.qa`). Use a
disposable emulator and a clean native build directory. Set `ANDROID_SERIAL`
and run these commands from the repository root.

```sh
pnpm install --frozen-lockfile
cd app
export FITNESS_QA=1
pnpm exec expo prebuild --platform android --no-install
abi="$(adb -s "$ANDROID_SERIAL" shell getprop ro.product.cpu.abi | tr -d '\r')"
(cd android && ./gradlew :app:assembleRelease "-PreactNativeArchitectures=$abi" --build-cache)
adb -s "$ANDROID_SERIAL" install -r android/app/build/outputs/apk/release/app-release.apk
E2E_DEVICE="$ANDROID_SERIAL" E2E_TELEMETRY_DISABLED=1 pnpm exec e2e run --config e2e.mobile.config.ts tests/e2e/offline-session.e2e.ts tests/e2e/reps.e2e.ts --target android
```

For an upgrade test, set `FIVEFOLD_PREVIOUS_APK` and `FIVEFOLD_APK` to QA builds
signed with the same key. Put a matching `.sha256` file beside the previous APK
and run `tests/e2e/upgrade.e2e.ts` with the same runner. The signed release
matrix uses the production package only on emulators it starts itself.

## Release APK

`pnpm run build:apk` writes a signed `artifacts/Fivefold.apk`; `pnpm run verify:apk`
checks it. The build needs an Expo account (`pnpm eas login`), and `ANDROID_HOME` if the
SDK is not in `~/Library/Android/sdk`.

Signing uses the git-ignored `credentials.json` in `app`, in
[Expo's local credentials format](https://docs.expo.dev/app-signing/local-credentials/).
Reuse the existing signing key and raise `android.versionCode` so updates install
over existing data. Never commit credentials, keystores or passwords.
