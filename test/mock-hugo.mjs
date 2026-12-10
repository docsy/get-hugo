// This module gives the launcher's tests a mock Hugo: Node itself, under Hugo's
// name. A test says what the mock does through Node's own arguments, `-e` and a
// script.
//
// - mockHugo(file): puts the mock at `file`
// - say: arguments with which the mock prints `ran`
//
// It is Node for two reasons. The launcher starts an executable, which a script
// is not on Windows, and Node is the one that every run of the tests has. And a
// test needs a Hugo that ends as it is told to, with no download.

import fs from 'node:fs';
import path from 'node:path';

/** @param {string} file Where the launcher looks for Hugo. */
export function mockHugo(file) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  // A copy on Windows, where making a link can need a privilege.
  if (process.platform === 'win32') fs.copyFileSync(process.execPath, file);
  else fs.symlinkSync(process.execPath, file);
}

// A string, which Node prints as it is: in a terminal, it colours a number.
export const say = ['-e', "console.log('ran')"];
