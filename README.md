# @docsy/get-hugo

Fetches [Hugo][] into a project's `node_modules`, and runs it. Each version of
the package fetches the Hugo of the same version.

The package is not on npm yet. Until it is, name a tag of this repo in
`devDependencies`, where _`X.Y.Z`_ is a Hugo version that the repo has a tag
for:

```json
"@docsy/get-hugo": "github:docsy/get-hugo#vX.Y.Z"
```

- To use the package, see [docs][].
- To work on it, see [\_docs][].

<!-- prettier-ignore-start -->
[\_docs]: _docs/README.md
[docs]: docs/README.md
[Hugo]: https://gohugo.io
<!-- prettier-ignore-end -->
