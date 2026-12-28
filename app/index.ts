/* oxlint-disable import/no-unassigned-import -- Install Hermes polyfills and the startup clock before application imports. */
// Hermes lacks the immutable array helpers used by the shared planner.
import "core-js/actual/array/to-sorted";
import "core-js/actual/array/to-reversed";
import "core-js/actual/array/with";
import "core-js/actual/array/find-last";
import "core-js/actual/array/find-last-index";
import "core-js/actual/structured-clone";
// Initialize the opt-in startup clock before the app is loaded.
import "./src/perf";
/* oxlint-enable import/no-unassigned-import */
import { registerRootComponent } from "expo";

import App from "./app";

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
registerRootComponent(App);
