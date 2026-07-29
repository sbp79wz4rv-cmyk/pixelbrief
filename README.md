# PixelBrief

[简体中文](README.zh-CN.md)

PixelBrief is an open-source browser extension for annotating AI-generated images and turning visual feedback into structured local-edit instructions.

It adds a focused annotation workspace to images on the ChatGPT website. Designers can mark editable regions, explicitly protect sensitive regions, and describe each requested change without uploading images or annotation data to another service.

> PixelBrief is an independent project and is not affiliated with or endorsed by OpenAI.

![PixelBrief annotation workspace](docs/editor-preview.png)

## Features

- Rectangle, freehand lasso, brush, point, arrow, and click-to-erase tools.
- Separate **Edit** and **Protect** regions.
- Unmarked content is locked by default in the generated instruction.
- Red, yellow, blue, black, white, and green annotation colors.
- Four line widths, duplicate, delete, undo, redo, and keyboard nudging.
- Canvas zoom, fit, and pan controls.
- A dedicated canvas expansion mode that keeps the complete source image centered and locked while generating only the added canvas area.
- Nine common ecommerce ratios: 1:1, 2:3, 3:2, 3:4, 4:3, 4:5, 5:4, 9:16, and 16:9.
- A live target-canvas preview with calculated output dimensions and expansion direction.
- 100%, 120%, and 140% interface sizes with a two-column large-screen toolbar.
- Per-image local draft recovery.
- The selected source image is attached to the current message, so an older conversation image can be edited without falling back to the most recent image.
- Copy a structured instruction or an annotated reference image.
- Fill the instruction into ChatGPT without automatically sending it.

## Privacy and permissions

PixelBrief performs image detection, annotation, prompt generation, and export locally in the browser.

- No accounts or analytics.
- No image or annotation uploads.
- No persistent host permissions.
- No access to ChatGPT cookies, credentials, or private APIs.
- No automatic message sending.

The extension requests only `activeTab`, `scripting`, and `clipboardWrite`. See the full [privacy statement](PRIVACY.md).

## Install

### Release package

1. Download the `PixelBrief-*.zip` package from the [latest release](https://github.com/sbp79wz4rv-cmyk/pixelbrief/releases/latest).
2. Extract the ZIP file.
3. Open `edge://extensions` or `chrome://extensions`.
4. Enable **Developer mode**.
5. Choose **Load unpacked** and select the extracted folder.
6. Pin PixelBrief to the browser toolbar.

### Source checkout

Clone this repository and load the repository directory as an unpacked extension.

## Usage

1. Open `https://chatgpt.com/`.
2. Click the PixelBrief browser action to enable it for the current tab.
3. Hover over a generated image and choose **Annotate changes**.
4. For a local edit, add editable or protected regions and describe each requested result.
5. For outpainting, switch to **Expand canvas**, choose a target ratio, and review the calculated dimensions.
6. Fill the instruction and selected source image into ChatGPT, review them, and send the message yourself.

Use the `A-` and `A+` controls in the top bar to adjust the interface size. PixelBrief remembers the preference for the site.

## Keyboard shortcuts

| Key | Action |
| --- | --- |
| `V` | Select |
| `H` | Pan |
| `R` | Rectangle |
| `L` | Lasso |
| `B` | Brush |
| `E` | Eraser |
| `M` | Point |
| `A` | Arrow |
| `Delete` / `Backspace` | Delete the selected annotation when no input is focused |
| `Ctrl/Cmd + Z` | Undo |
| `Ctrl/Cmd + Shift + Z` | Redo |
| `Alt + Shift + A` | Toggle PixelBrief for the current tab |

## Development

PixelBrief has no build dependencies. Load the repository directly as an unpacked Manifest V3 extension.

Run the local test page:

```bash
python3 -m http.server 4173
```

Then open `http://127.0.0.1:4173/demo/`.

Run the automated checks:

```bash
node --check content.js
node tests/smoke.mjs
```

## Project structure

```text
pixelbrief/
├── manifest.json
├── background.js
├── content.js
├── icons/
├── demo/
├── docs/
├── scripts/
├── tests/
├── PRIVACY.md
└── README.md
```

## Known limitations

- ChatGPT page structure can change, so image detection and prompt filling may require compatibility updates.
- Cross-origin image restrictions can prevent direct export. PixelBrief uses the visible page capture as a fallback.
- An unpacked extension does not automatically sync its files between computers.

## Contributing

Bug reports and focused pull requests are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) and report security issues according to [SECURITY.md](SECURITY.md).

## Trademark notice

ChatGPT, GPT, OpenAI, and related marks are trademarks of OpenAI. PixelBrief uses these names only to describe compatibility. PixelBrief is not sponsored, certified, or endorsed by OpenAI.

## License

[MIT](LICENSE)
