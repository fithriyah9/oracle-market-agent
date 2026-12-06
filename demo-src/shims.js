// Browser shims for the esbuild bundle: Anchor + web3.js expect Node-ish
// globals. `buffer` ships in this repo's dependency tree.
import { Buffer } from "buffer";

const process = {
  env: {},
  browser: true,
  version: "",
  nextTick: (fn, ...args) => setTimeout(() => fn(...args), 0),
};

export { Buffer, process };
