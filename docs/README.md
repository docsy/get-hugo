# Using @docsy/get-hugo

The package holds two scripts, which a project calls by path. It declares no
command and no install script.

- `get.mjs` fetches Hugo. Call it when dependencies are installed.
- `run-hugo.mjs` runs the Hugo that was fetched. Call it wherever a script would
  call `hugo`.

## Set up a project

With the package among the project's `devDependencies`, add two scripts to
`package.json`:

```json
"scripts": {
  "hugo": "node node_modules/@docsy/get-hugo/run-hugo.mjs",
  "install:safe": "npm ci --ignore-scripts && node node_modules/@docsy/get-hugo/get.mjs"
}
```

Other scripts then reach Hugo through the `hugo` script:

```json
"build": "npm run hugo -- --minify"
```

A path is relative to the folder that a script runs in. From a workspace whose
dependencies are in the root's `node_modules`, the path starts with `../`:

```json
"hugo": "node ../node_modules/@docsy/get-hugo/run-hugo.mjs"
```

## What `get.mjs` does

It takes no argument, and fetches the Hugo of the package's own version:

1. It reads the checksums file of that version's [release][] on GitHub, and
   finds the archive for the system that it runs on. On macOS, that is the
   archive for the machine's architecture when the release has one, else the
   universal one.
2. It downloads the archive, and refuses one that does not match its SHA-256 in
   the checksums file.
3. It unpacks Hugo into `node_modules/.cache/@docsy/get-hugo/X.Y.Z/`, in the
   `node_modules` folder that holds the package, and prints the binary's path.

When that Hugo is there already, it downloads nothing and prints the path. A
request that fails is made again, up to three times, after waits of 2, 5 and 10
seconds.

It fetches Hugo's standard edition, for any system that the release has a
`.tar.gz` or a `.zip` archive for; on macOS, an installer package too. To
unpack, it uses the system's `tar`, and on macOS `pkgutil`.

## What `run-hugo.mjs` does

It runs the Hugo that `get.mjs` fetched, with the arguments that it was given.
Hugo's exit status is its own, and a signal that it receives is passed on to
Hugo.

It never runs another Hugo: not one on `PATH`, and not one fetched for another
version of the package. When its Hugo is missing, it fails and says what to run:

```text
@docsy/get-hugo: Hugo 0.160.1 has not been fetched.
Missing: /site/node_modules/.cache/@docsy/get-hugo/0.160.1/hugo
To fetch it, run: node node_modules/@docsy/get-hugo/get.mjs
```

## Use a Hugo of your own

To run another Hugo for a while, such as one that you built, point the `hugo`
script at it:

```json
"hugo": "hugo"
```

## Versions

- A version of the package is a Hugo version: `@docsy/get-hugo` 0.160.1 fetches
  Hugo 0.160.1. To change a project's Hugo, change the version of the package.
- A fix to the package for a Hugo version that is still in use has a suffix: fix
  _`N`_ for Hugo _`X.Y.Z`_ is `X.Y.Z-patch.N`. To npm, that is a prerelease of
  `X.Y.Z`, which no version range selects: name it exactly.

## Requirements

Node.js 26 or later.

<!-- prettier-ignore-start -->
[release]: https://github.com/gohugoio/hugo/releases
<!-- prettier-ignore-end -->
