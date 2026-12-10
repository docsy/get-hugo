# Working on @docsy/get-hugo

For what the package does for a project, and why it works as it does, see
[docs][].

## Code

- `get.mjs` and `run-hugo.mjs` are what a project calls; `lib.mjs` holds what
  they share. The three are the whole package: `files` in `package.json` lists
  them.
- They are JavaScript, with types in JSDoc comments that an editor checks
  through `// @ts-check`. A project can take the package from a commit of this
  repo, so nothing is built.
- The package has no dependency, so nothing is installed before the tests.
  `.npmrc` and the lock file are there all the same, so that a first dependency
  comes in under the npm settings that Docsy's repos share; the header of
  `.npmrc` links their rationale.
- Format with Prettier, which reads `.prettierrc.json`. It is not a dependency:
  use an editor's.

## Tests

```sh
npm test
```

- `test/run-hugo.test.mjs` runs the launcher against a mock Hugo. For what the
  mock is, and why, see the header of [`test/mock-hugo.mjs`][mock].
- `test/consumer.test.mjs` packs the package and, in two scratch projects, runs
  the two scripts that [docs][] gives. It downloads Hugo, so it needs the
  network; the other tests do not. `npm ci` needs a lock file, which the test
  writes for each project.
- CI runs the tests on Linux and on Windows. On macOS, Hugo comes as an
  installer package, which only macOS unpacks: there, a maintainer runs the
  tests.

## Cut a version

The `version` in `package.json` names the Hugo version: both scripts read it.

1. Set it to the Hugo version, _`X.Y.Z`_, which sets it in the lock file too:

   ```sh
   npm version X.Y.Z --no-git-tag-version
   ```

   For fix _`N`_ of the package for a Hugo version that is still in use, the
   version is `X.Y.Z-patch.N`.

2. Once that change is on `main`, tag its commit with `v` and the version, and
   push the tag:

   ```sh
   git tag vX.Y.Z
   ```

   ```sh
   git push upstream vX.Y.Z
   ```

The tests fail for a pushed tag that is not `v` and the version in
`package.json`.

<!-- prettier-ignore-start -->
[docs]: ../docs/README.md
[mock]: ../test/mock-hugo.mjs
<!-- prettier-ignore-end -->
