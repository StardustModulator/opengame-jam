# opengame-jam · private recovery · 2026-12-21

TEACH MODE and BLACKOUT source variants, playable builds, QA captures, clip and deployment notes. Machine-specific OpenGame project settings are omitted. This is not a deployment.

**352 stored paths** · 132,258,129 bytes in this folder’s payload · `backup/workspace-2026-12-21`

Preservation only. Do not merge these recovery directories into a product, publish their contents, or run historical commands without review. Test failures and alternative drafts can be intentional. File counts include repeated files in different places.

## Verify the downloaded copy

From this `recovery/2026-12-21` directory on Linux, run `sha256sum --quiet -c SHA256SUMS`. Exit status 0 means that every listed file matches. [PATHS.tsv](PATHS.tsv) records original relative paths, roles, byte sizes, file modes and Git blob IDs. [MANIFEST.json](MANIFEST.json) includes exact base commits, index state and target tree IDs.

## Contents

- [artifacts](workspace/artifacts/) — 2 paths
- [lab](workspace/lab/) — 261 paths
- [local-only](workspace/local-only/) — 14 paths
- [repos](workspace/repos/) — 2 paths
- [worktrees](workspace/worktrees/) — 73 paths

## Recover one worktree

Each row is a separate version, not a sequence of edits. Start from a **fresh, empty destination**. Clone the indicated project from GitHub, check out its exact base commit on a new local branch, then copy only the paths listed under `modified`, `untracked`, and `staged` in the manifest from the matching folder below. Keep relative paths and executable bits. Stage only `staged` to reconstruct the captured index. No path removal is needed. Do not overlay different rows or write over an active checkout.

To check the result in a disposable clone, temporarily stage the three file lists using `git add -f -- <listed paths>` and compare `git write-tree` to `restored_tree` in the manifest. Do not stage ignored output folders along with those files. No existing branch needs to be pushed or rewritten.

| Snapshot | Local branch | Base | File changes |
|---|---|---|---:|
| [lab/refine-artfx](workspace/lab/refine-artfx/) | `swarm/refine-artfx` | [ccbcd0902c](https://github.com/StardustModulator/opengame-jam/commit/ccbcd0902cffa7cfc1e4f4b93aad4bf08522ae37) | 23 |
| [lab/refine-map](workspace/lab/refine-map/) | `swarm/refine-map` | [ccbcd0902c](https://github.com/StardustModulator/opengame-jam/commit/ccbcd0902cffa7cfc1e4f4b93aad4bf08522ae37) | 23 |
| [lab/refine-qa](workspace/lab/refine-qa/) | `swarm/refine-qa` | [ccbcd0902c](https://github.com/StardustModulator/opengame-jam/commit/ccbcd0902cffa7cfc1e4f4b93aad4bf08522ae37) | 21 |
| [lab/teach-art](workspace/lab/teach-art/) | `swarm/blackout-art` | [ccbcd0902c](https://github.com/StardustModulator/opengame-jam/commit/ccbcd0902cffa7cfc1e4f4b93aad4bf08522ae37) | 2 |
| [lab/teach-audio](workspace/lab/teach-audio/) | `swarm/blackout-audio` | [ccbcd0902c](https://github.com/StardustModulator/opengame-jam/commit/ccbcd0902cffa7cfc1e4f4b93aad4bf08522ae37) | 2 |
| [lab/teach-ccbcd09](workspace/lab/teach-ccbcd09/) | `test/home-release` | [ccbcd0902c](https://github.com/StardustModulator/opengame-jam/commit/ccbcd0902cffa7cfc1e4f4b93aad4bf08522ae37) | 22 |
| [lab/teach-missions](workspace/lab/teach-missions/) | `swarm/blackout-missions` | [ccbcd0902c](https://github.com/StardustModulator/opengame-jam/commit/ccbcd0902cffa7cfc1e4f4b93aad4bf08522ae37) | 2 |
| [worktrees/opengame-jam-feat-offline-review](workspace/worktrees/opengame-jam-feat-offline-review/) | `feat/offline-review` | [25573be3be](https://github.com/StardustModulator/opengame-jam/commit/25573be3becf48038494ea229ee80423dcbe14fc) | 22 |
| [worktrees/opengame-jam-feat-run-analysis](workspace/worktrees/opengame-jam-feat-run-analysis/) | `feat/run-analysis` | [56f2300c81](https://github.com/StardustModulator/opengame-jam/commit/56f2300c81bb3da369060e5d28fbde0f34e4cccf) | 31 |

Standalone material is under its original path inside [workspace/](workspace/). A directory called `local-only` is its historical source name, not its present backup status. Some files hold old paths or instructions from other machines. A preserved draft or screenshot is not proof of a successful deployment, competition submission or functioning product.
