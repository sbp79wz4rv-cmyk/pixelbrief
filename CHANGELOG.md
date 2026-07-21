# Changelog

All notable changes to PixelBrief are documented in this file.

The project follows [Semantic Versioning](https://semver.org/).

## [0.3.2] - 2026-07-21

### Fixed

- The hover action now stays bound to the image the user actually selected.
- Applying annotations now attaches the selected source image to the current ChatGPT message instead of referring to the previous conversation image.
- Generated instructions explicitly stop when the selected source image could not be attached, preventing edits from targeting the wrong image.

## [0.3.1] - 2026-07-17

### Added

- 100%, 120%, and 140% interface size controls.
- Automatic large-screen sizing on first use.
- Two-column tool layout at larger interface sizes.
- Persistent interface size preference for the current site.

### Changed

- Increased the base tool labels, glyphs, and click targets.
- Improved large-screen readability without changing the annotation workflow.

## [0.3.0] - 2026-07-16

### Added

- Edit and protected regions.
- Rectangle, lasso, brush, point, arrow, and click-to-erase tools.
- Red, yellow, blue, black, white, and green annotation colors.
- Structured prompts that lock protected and unmarked areas.
- Local draft recovery per image.

### Fixed

- Backspace and Delete now edit text normally while an input is focused.
