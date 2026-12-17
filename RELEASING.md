# Releasing

Releases are deliberate. Merging to `main` runs the tests; it doesn't publish anything. A maintainer publishes a release by running the **Release** workflow by hand, once the changes for that release are merged.

## How a change becomes a release

```mermaid
flowchart TD
    PR["Pull request<br/>(conventional commit title)"] --> CI["Commit workflow<br/>tests, lint, conformance"]
    CI --> Merge["Squash-merged to main"]
    Merge --> Main["Main workflow<br/>the same tests, on main"]
    Main --> Wait(["Nothing is published.<br/>Changes collect on main."])
    Wait --> Plan["Maintainers agree the release<br/>(office hours, roadmap)"]
    Plan --> Dry["Run Release with dry run<br/>(shows what would publish)"]
    Dry --> Run["Run Release"]
    Run --> MSR["multi-semantic-release<br/>one pass per package in packages/*"]
    MSR --> NPM["npm, by trusted publishing"]
    MSR --> GH["Git tag and GitHub release<br/>per package"]
    MSR --> Back["chore(release) commit to main<br/>versions and CHANGELOG.md [skip ci]"]
```

## What gets released

The Release workflow ([`release.yml`](.github/workflows/release.yml)) runs the Commit workflow's tests, builds, then runs [multi-semantic-release](https://github.com/qiwi/multi-semantic-release) across `packages/*`. For each package, it reads the commits since that package's last tag that touched the package:

| Commit type                                           | Release                                                           |
| ----------------------------------------------------- | ----------------------------------------------------------------- |
| `fix:`                                                | patch (`1.3.0` → `1.3.1`)                                         |
| `feat:`                                               | minor (`1.3.0` → `1.4.0`; for a `0.x` package, `0.2.0` → `0.3.0`) |
| `BREAKING CHANGE:` in the body, or `!` after the type | major (for a `0.x` package, minor)                                |
| `chore:`, `docs:`, `ci:`, `test:`, `refactor:`        | none                                                              |

A package with no releasable commits isn't released. When a released package is a dependency of another, the dependent's range is only bumped if it no longer satisfies the new version (`--deps.bump=satisfy`); a dependent with a `0.x` range usually isn't re-released.

For each package it releases, it:

1. writes the version into `src/version.ts` (`scripts/inline-version.mjs`; the CLI prints it with `--version`)
2. publishes to npm with provenance, by [trusted publishing](https://docs.npmjs.com/trusted-publishers) from `release.yml`, with no npm token
3. tags `<package>@<version>` and creates a GitHub release with the notes
4. commits the new versions and `CHANGELOG.md` back to `main` as `chore(release): … [skip ci]`, with the release GitHub App's token

Our patch to `@semantic-release/github` (`patches/`) limits its success comments to pull requests and issues whose commits are scoped to the package being released, such as `feat(core):`, so releasing one package doesn't comment on another's pull requests. A `resolutions` entry keeps a single copy of the plugin, so the patched one is the one `semantic-release` loads (#64). When upgrading the plugin, update both and regenerate the patch.

## Cutting a release

1. Check what's on `main` since the last release: `git log <package>@<version>..main -- packages/<name>`.
2. In **Actions → Release → Run workflow**, tick **dry run** and run it. The log lists each package's next version, or "no relevant changes".
3. If that's the release you planned, run it again without dry run.
4. Check npm (`npm view <package> version`) and its GitHub release, and note the release in the changelog on openlint.org.

## Keep in mind

- **Don't rename `release.yml`.** npm's trusted publishing is configured for that file.
- **The `openlint` package (the CLI) belongs to a personal npm account, not the `openlint` npm organization.** Trusted publishing works, but only that account can deprecate a version or change who can publish.
- **The pull request title is the commit.** Merges are squash-only, so the title decides the release type. It's checked by `scripts/lint-commit-messages.mjs`.
