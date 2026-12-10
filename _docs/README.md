# Working on @docsy/get-hugo

For what the package does for a project, see [docs][].

## Code

- `get.mjs` and `run-hugo.mjs` are what a project calls; `lib.mjs` holds what
  they share. The three are the whole package: `files` in `package.json` lists
  them.
- They are JavaScript, with types in JSDoc comments that an editor checks
  through `// @ts-check`. A project can take the package from a commit of this
  repo, so nothing is built.
- The package has no dependency.

## Tests

```sh
npm test
```

`test/consumer.test.mjs` packs the package, installs the tarball in two scratch
projects, and fetches and runs Hugo in each. It needs npm and the network. The
other tests need neither.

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
<!-- prettier-ignore-end -->
