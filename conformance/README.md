# Conformance

CI runs the [OpenLint specification](https://spec.openlint.org/)'s conformance tests against the CLI built from each pull request, using [`@openlint/conformance`](https://www.npmjs.com/package/@openlint/conformance). This is step 3 of the [spec-first pipeline](https://github.com/orgs/openlint/discussions/53).

- [`spec.json`](spec.json) pins the spec commit whose tests run, and the runner version.
- [`known-failures.json`](known-failures.json) lists tests OpenLint is known to fail. Only bugs belong on it, each with a reason and an issue. A test that's wrong gets fixed in the spec instead.

The job fails when OpenLint fails a test that isn't listed, or passes one that is, so the list can't go stale. Tests of proposed requirements are reported but don't count.

When spec `main` moves, the `Conformance pin` workflow updates `spec.json` in one open pull request. If that pull request fails, either fix OpenLint, or list the failing tests here with an issue for each.

To run it locally, after `yarn build`:

```bash
git clone https://github.com/openlint/spec /tmp/openlint-spec
git -C /tmp/openlint-spec checkout "$(node -p "require('./conformance/spec.json').commit")"
npx @openlint/conformance@0.1.0 /tmp/openlint-spec/v1/conformance \
  --linter "node $PWD/packages/cli/dist/index.js lint -r {ruleset} -f json {document}" \
  --known-failures conformance/known-failures.json \
  --registry https://spec.openlint.org/v1/draft/requirements.json
```
