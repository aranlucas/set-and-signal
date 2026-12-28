const bundled = require("./app/node_modules/expo/bundledNativeModules.json");

module.exports = {
  // Expo resolves the matching React and native packages after installation.
  reject: [...Object.keys(bundled), "pnpm"], // pnpm is also pinned in railpack.json.
  target(name) {
    // Keep SDK and compiler migrations separate from routine updates.
    return /^(expo|typescript|@babel\/.*|@types\/react(-dom)?)$/.test(name) ? "minor" : "latest";
  },
};
