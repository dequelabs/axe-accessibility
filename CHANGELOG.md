# Changelog

All notable changes to this project will be documented in this file. See [commit-and-tag-version](https://github.com/absolute-version/commit-and-tag-version) for commit guidelines.

## [0.5.0](https://github.com/dequelabs/axe-accessibility/compare/v0.4.1...v0.5.0) (2026-12-23)

### Features

- Support Axe MCP Server 1.11.0 ([#80](https://github.com/dequelabs/axe-accessibility/issues/80)) ([629e905](https://github.com/dequelabs/axe-accessibility/commit/629e905ac58ba0611176f6cbba72d919599287bc))

## [0.4.1](https://github.com/dequelabs/axe-accessibility/compare/v0.4.0...v0.4.1) (2026-12-22)

### Bug Fixes

- Lock the packages the launch script runs with npx ([#65](https://github.com/dequelabs/axe-accessibility/issues/65)) ([7b5c008](https://github.com/dequelabs/axe-accessibility/commit/7b5c00825b4a1931d0c4da637190a28f5cbd5820))
- Publish the plugin to the directory from a built release branch ([#77](https://github.com/dequelabs/axe-accessibility/issues/77)) ([16c45d5](https://github.com/dequelabs/axe-accessibility/commit/16c45d5fa9e9d2a49023cfec1eb770a9a405018a)), closes [#76](https://github.com/dequelabs/axe-accessibility/issues/76) [#73](https://github.com/dequelabs/axe-accessibility/issues/73)
- Use npm so the plugin directory accepts the lockfile ([#71](https://github.com/dequelabs/axe-accessibility/issues/71)) ([3641988](https://github.com/dequelabs/axe-accessibility/commit/364198849706e16d9bb2dd49ca2ff6fb922336c5)), references [#65](https://github.com/dequelabs/axe-accessibility/issues/65) [#70](https://github.com/dequelabs/axe-accessibility/issues/70)

## [0.4.0](https://github.com/dequelabs/axe-accessibility/compare/v0.3.2...v0.4.0) (2026-12-03)

### Features

- Cut releases from GitHub and serve only released versions ([#31](https://github.com/dequelabs/axe-accessibility/issues/31)) ([5e59c4b](https://github.com/dequelabs/axe-accessibility/commit/5e59c4b81784c70398282a3f06e9e8d244add0a4)), closes [#15](https://github.com/dequelabs/axe-accessibility/issues/15)
- Pin the Docker image to the same server release as npm ([#24](https://github.com/dequelabs/axe-accessibility/issues/24)) ([6f19c04](https://github.com/dequelabs/axe-accessibility/commit/6f19c043c3fc6dd6a2e5a251010bcaab51cfff0c))
- Support Axe MCP Server 1.10.0 ([#53](https://github.com/dequelabs/axe-accessibility/issues/53)) ([d58e702](https://github.com/dequelabs/axe-accessibility/commit/d58e702dc3a617ca12eefa5886b97dc5ec976d1f))

### Bug Fixes

- Stop the live server check crashing when the server exits early ([#49](https://github.com/dequelabs/axe-accessibility/issues/49)) ([ca78e1a](https://github.com/dequelabs/axe-accessibility/commit/ca78e1a135806c9f81d21f07111be67e9b9f33ed)), references [#41](https://github.com/dequelabs/axe-accessibility/issues/41) [#46](https://github.com/dequelabs/axe-accessibility/issues/46) [#47](https://github.com/dequelabs/axe-accessibility/issues/47) [#44](https://github.com/dequelabs/axe-accessibility/issues/44)
- Use helpdesk@deque.com as the plugin's public contact ([#23](https://github.com/dequelabs/axe-accessibility/issues/23)) ([28c3182](https://github.com/dequelabs/axe-accessibility/commit/28c3182c966c2b877fd598e3ed3a57dd89956984))

## 0.3.2 (2026-11-19)

Baseline release of the plugin as published before tagged releases were introduced ([#15](https://github.com/dequelabs/axe-accessibility/issues/15)). Later releases are served to self-hosted marketplace users by tag.
