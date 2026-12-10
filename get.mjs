// @ts-check
// Usage: node get.mjs
//
// Fetches the Hugo of this package's version into the cache of the node_modules
// folder that holds the package, unless it is there already, and prints the
// binary's path.

import { getHugo, name } from './lib.mjs';

try {
  if (process.argv.length > 2) {
    throw new Error("get.mjs takes no argument: it gets the package's Hugo");
  }
  console.log(await getHugo());
} catch (error) {
  console.error(`${name}: ${/** @type {Error} */ (error).message}`);
  process.exitCode = 1;
}
