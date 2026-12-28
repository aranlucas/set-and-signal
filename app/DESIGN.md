# Workout screens

## Priorities

Make the next StrongLifts workout and its starting loads visible on Train.
Keep start, set logging, corrections and rest controls within reach. Offer
custom and AI planning beside the workout without adding a step to start it.
Keep an unfinished session easy to resume.

## Controls and color

Use Expo UI for all five tabs, the plan editor and workout sheets. Use
Jetpack Compose on Android and the universal components on iOS and web.
Use Material Symbols, SF Symbols and Lucide on their respective platforms.

Start with a graphite background, slightly lighter surfaces and warm orange
for the main action, today and logged sets. Use the darker orange on light
surfaces. Preserve the user's Light, Dark or System setting. Show progress
with numbers and selected states as well as color.

Use 16 dp phone gutters and an 8 dp spacing rhythm. Leave room for five
numbered set targets per row at standard text sizes. Aim for at least 48 dp
per target. Respect native font scaling and let longer rows wrap and scroll.
On wide screens keep the workout and weekly overview side by side.

## Workout hierarchy

Show workout identity and reachable Finish/Undo actions in the app bar. Lead each exercise with its name, editable load, numbered counters and previous result. Unlogged counters show +; partial results include the target, such as 0/5. Put secondary warm-up and plate tools in a native sheet.

Keep a compact rest dock with the upcoming exercise/set, deadline-based countdown, adjustment and Skip. Use aligned results in history, all five lift records before detailed trends, and grouped settings with native editors. Avoid motivational hero copy above workout data.
