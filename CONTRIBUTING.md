# Contributing to PixelBrief

Thanks for helping improve PixelBrief. Small, focused contributions are easiest to review.

## Before you start

- Search existing issues before opening a new one.
- Use an issue to discuss large features or changes to the extension permissions.
- Never include private conversations, customer images, access tokens, cookies, or account data in an issue.

## Local setup

PixelBrief has no build dependencies.

1. Clone the repository.
2. Open `edge://extensions` or `chrome://extensions`.
3. Enable Developer mode.
4. Choose **Load unpacked** and select the repository directory.
5. Open `demo/index.html` to test the annotation interface locally.

## Validation

Run the checks before submitting a pull request:

```bash
node --check content.js
node tests/smoke.mjs
```

Also verify the affected flow manually in the latest stable Edge or Chrome release.

## Pull requests

- Keep each pull request focused on one problem.
- Explain the user-facing impact and how you tested it.
- Update `CHANGELOG.md` for visible behavior changes.
- Do not add persistent host permissions, analytics, network requests, or automatic message sending without prior discussion.
- Preserve keyboard accessibility and reduced-motion behavior.

By contributing, you agree that your contribution will be licensed under the MIT License.
