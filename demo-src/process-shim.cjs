"use strict";
// Minimal browser `process` shim for dependency code that imports it.
module.exports = {
  env: {},
  browser: true,
  version: "",
  versions: {},
  platform: "browser",
  nextTick: (fn, ...args) => setTimeout(() => fn(...args), 0),
  cwd: () => "/",
  on: () => {},
  removeListener: () => {},
};
