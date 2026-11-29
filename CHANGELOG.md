# Changelog

## [0.10.1](https://github.com/modelroom/modelroom/compare/modelroom-v0.10.0...modelroom-v0.10.1) (2026-11-29)


### Bug Fixes

* **security:** close the two code-scanning alerts, and gate main ([#72](https://github.com/modelroom/modelroom/issues/72)) ([7f7482e](https://github.com/modelroom/modelroom/commit/7f7482ed279deb68bb63a0e7e33730f80dbfa9f1))

## [0.10.0](https://github.com/modelroom/modelroom/compare/modelroom-v0.9.0...modelroom-v0.10.0) (2026-11-29)


### ⚠ BREAKING CHANGES

* the agent runtime, the chat, the session and the settings page are gone. modelroom is a viewer and a convention now: the agent is run by the project's own tooling against the layer's files.

### Features

* modelroom v2 — a room as a framed mock, with behaviour callouts ([#67](https://github.com/modelroom/modelroom/issues/67)) ([09d77ca](https://github.com/modelroom/modelroom/commit/09d77caf760e9ecffbbecd19664b865127d1e21a))
* the v2 follow-ups — convention, frames, callout a11y, flow nav, and modelroom over MCP ([#71](https://github.com/modelroom/modelroom/issues/71)) ([d0588e7](https://github.com/modelroom/modelroom/commit/d0588e7392d099d1aa0676273884f3cd30e84447))

## [0.9.0](https://github.com/modelroom/modelroom/compare/modelroom-v0.8.1...modelroom-v0.9.0) (2026-10-22)


### Features

* **room:** preview a room from the dashboard, and make the room one tabbed surface ([#49](https://github.com/modelroom/modelroom/issues/49)) ([3c53199](https://github.com/modelroom/modelroom/commit/3c53199ad8d04dcf0795146169eeb5fb5d390271))

## [0.8.1](https://github.com/modelroom/modelroom/compare/modelroom-v0.8.0...modelroom-v0.8.1) (2026-10-22)


### Bug Fixes

* **dashboard:** draw the flow's wires in a colour of their own ([#46](https://github.com/modelroom/modelroom/issues/46)) ([80d3c6e](https://github.com/modelroom/modelroom/commit/80d3c6eff6a44f10d4a754e01213132f7036d453))
* **serve:** a render that wrote nothing settles, and the watcher ignores it ([#47](https://github.com/modelroom/modelroom/issues/47)) ([ad4b167](https://github.com/modelroom/modelroom/commit/ad4b167f7ce26a3a65b5f93b7147b94b46432876))

## [0.8.0](https://github.com/modelroom/modelroom/compare/modelroom-v0.7.0...modelroom-v0.8.0) (2026-10-22)


### Features

* **dashboard:** remember the view, sort rooms, and draw the flow ([#42](https://github.com/modelroom/modelroom/issues/42)) ([a72b5a7](https://github.com/modelroom/modelroom/commit/a72b5a76a55069bf9887a301bedeba30f5d4c75e))

## [0.7.0](https://github.com/modelroom/modelroom/compare/modelroom-v0.6.0...modelroom-v0.7.0) (2026-10-21)


### Features

* **update:** say when a newer modelroom exists ([#40](https://github.com/modelroom/modelroom/issues/40)) ([b41565d](https://github.com/modelroom/modelroom/commit/b41565dc3370b46cb916a6756889851320be666a))

## [0.6.0](https://github.com/modelroom/modelroom/compare/modelroom-v0.5.0...modelroom-v0.6.0) (2026-10-21)


### Features

* **render:** a device per room, not per project ([#37](https://github.com/modelroom/modelroom/issues/37)) ([843ce93](https://github.com/modelroom/modelroom/commit/843ce93116907550401f562f65353972f85cb3e3))


### Bug Fixes

* **cli:** name the project's package manager in the generated files ([#36](https://github.com/modelroom/modelroom/issues/36)) ([5f8beb3](https://github.com/modelroom/modelroom/commit/5f8beb32f0c667467989d95a4a347199e842ef7c))
* **session:** read the MCP list from the server the agent runs on ([#39](https://github.com/modelroom/modelroom/issues/39)) ([1fbde73](https://github.com/modelroom/modelroom/commit/1fbde734808ff4fe9979e3ebb43f60d588a57337))

## [0.5.0](https://github.com/modelroom/modelroom/compare/modelroom-v0.4.0...modelroom-v0.5.0) (2026-10-20)


### Features

* **cli:** ask which language in init ([#29](https://github.com/modelroom/modelroom/issues/29)) ([85f82c4](https://github.com/modelroom/modelroom/commit/85f82c4942deb95645ff157037fb758111c2811d))

## [0.4.0](https://github.com/modelroom/modelroom/compare/modelroom-v0.3.0...modelroom-v0.4.0) (2026-10-20)


### Features

* **init:** a DESIGN.md, and skills under .agents/ ([#27](https://github.com/modelroom/modelroom/issues/27)) ([23db229](https://github.com/modelroom/modelroom/commit/23db229cd281b69c49e09623d14424ac0b4f1d77))

## [0.3.0](https://github.com/modelroom/modelroom/compare/modelroom-v0.2.0...modelroom-v0.3.0) (2026-10-20)


### Features

* **ui:** add, rename and delete a room from the tool ([#25](https://github.com/modelroom/modelroom/issues/25)) ([0035125](https://github.com/modelroom/modelroom/commit/0035125a978c705d7c93fc70bd7d14c37ebbab5b))

## [0.2.0](https://github.com/modelroom/modelroom/compare/modelroom-v0.1.0...modelroom-v0.2.0) (2026-10-20)


### Features

* a room's snapshot is a deliverable, not a cache ([#21](https://github.com/modelroom/modelroom/issues/21)) ([e6a8d71](https://github.com/modelroom/modelroom/commit/e6a8d7140b600b8cb3c9d4623570b407f5ca89ea))
* **chat:** answer the agent's question in the chat ([#23](https://github.com/modelroom/modelroom/issues/23)) ([d2d00dc](https://github.com/modelroom/modelroom/commit/d2d00dc27f7dd5d810b641d95c5521484e2fe7a5))

## [0.1.0](https://github.com/modelroom/modelroom/compare/modelroom-v0.0.6...modelroom-v0.1.0) (2026-10-19)


### Features

* install into modelroom/ and localize the tool in en/ja ([#14](https://github.com/modelroom/modelroom/issues/14)) ([074205c](https://github.com/modelroom/modelroom/commit/074205c91509d8d4b951450c7a71759f799d25e4))
* **ui:** rebuild the tool UI on Mantine v9 ([#12](https://github.com/modelroom/modelroom/issues/12)) ([d7b5844](https://github.com/modelroom/modelroom/commit/d7b5844c47932353cabfe98e63dfaf1926f65135))

## [0.0.6](https://github.com/modelroom/modelroom/compare/modelroom-v0.0.5...modelroom-v0.0.6) (2026-10-18)


### Features

* **chat:** follow a structured turn while the agent works ([#10](https://github.com/modelroom/modelroom/issues/10)) ([4ad661a](https://github.com/modelroom/modelroom/commit/4ad661a06c15502d257b7cc48d14cee283376e32))

## [0.0.5](https://github.com/modelroom/modelroom/compare/modelroom-v0.0.4...modelroom-v0.0.5) (2026-10-18)


### Features

* **chat:** show a turn as parts — tool cards, diffs, reasoning ([#8](https://github.com/modelroom/modelroom/issues/8)) ([398847b](https://github.com/modelroom/modelroom/commit/398847b833af40d3cccc1a676e87fbaade70eb7c))

## [0.0.4](https://github.com/modelroom/modelroom/compare/modelroom-v0.0.3...modelroom-v0.0.4) (2026-10-18)


### Features

* **ui:** one design system — dashboard and settings are shadcn too ([#5](https://github.com/modelroom/modelroom/issues/5)) ([83b8256](https://github.com/modelroom/modelroom/commit/83b8256226f388a51f51dfe2aed6c12dfce7ec44))

## [0.0.3](https://github.com/modelroom/modelroom/compare/modelroom-v0.0.2...modelroom-v0.0.3) (2026-10-18)


### Features

* **ui:** make the room React + shadcn/ui ([#3](https://github.com/modelroom/modelroom/issues/3)) ([ef27fdf](https://github.com/modelroom/modelroom/commit/ef27fdf9314049e16a15595dad6b4167035c85d5))

## [0.0.2](https://github.com/modelroom/modelroom/compare/modelroom-v0.0.1...modelroom-v0.0.2) (2026-10-18)


### Bug Fixes

* bin の先頭の ./ を外し、publish 時のマニフェスト補正をなくす ([f1ba67e](https://github.com/modelroom/modelroom/commit/f1ba67e8d6d91affb5f542c13b46fe620e92aab4))


### Miscellaneous Chores

* npm の説明文とキーワードを直す ([5fa6ade](https://github.com/modelroom/modelroom/commit/5fa6ade94fdbcdf236a4ab0157dce76552d02305))

## 0.0.1 (2026-10-18)


### Features

* frontmatter as the record — derived facets, search, and check
* room session panel — transcript, context and usage (opencode)
* room のセッションパネル（履歴・コンテキスト・使用量, opencode）
* the modelroom workspace — server, CLI, agent adapters and UI
* `modelroom` with no command now serves; `npm run modelroom` is the documented start


### Bug Fixes

* セッションIDを推測不能にし、残るTOCTOUとエラー露出を解消
* ファイル生成の競合とエラー文言の露出をなくす
* ファイル読み書きのTOCTOUとスタック情報の露出を解消
* 設定を永続化し、拒否したリクエストの副作用と spawn の二重通知をなくす
