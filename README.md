# ChatGPT Answer to Image

ChatGPT Answer to Image is a Chrome extension that turns one ChatGPT answer into a PNG image directly in your browser.

It adds an image button next to the native Copy button on each completed assistant answer. Click it to export that answer locally—without uploading your conversation or using a server.

## Install

1. Open `chrome://extensions` in Chrome.
2. Enable **Developer mode**.
3. Click **Load unpacked** and select `build/chrome-mv3-prod`.
4. Open or refresh a ChatGPT conversation.

You can also unpack `chatgpt-answer-to-image-0.1.0.zip` and load the directory containing `manifest.json`.

## Use

1. Find a completed ChatGPT answer.
2. Click the image button next to **Copy**.
3. The answer is rendered and downloaded as a PNG.

Only the selected assistant answer is exported. Questions, other answers, and ChatGPT controls are excluded.

## Supported content

The extension supports paragraphs, headings, lists, code, tables, quotes, links, formulas, images, emoji, and light or dark themes when they can be safely rendered by the browser.

All processing happens locally in the browser. The extension does not upload conversation content, use a remote API, or store chat data.

## Limitations

- The extension currently runs on `https://chatgpt.com/*`.
- Some images, SVG graphics, canvases, iframes, backgrounds, and interactive components may be omitted or reported as unsupported.
- Very large answers may exceed browser canvas limits.
- The result is a DOM-based rendering, so it may differ slightly from a native screenshot.

## Development

Requirements: Node.js 24+ and the pinned pnpm version in `package.json`.

```sh
pnpm install --frozen-lockfile --ignore-scripts
pnpm build
pnpm typecheck
pnpm lint
pnpm test
```

See [PRIVACY.md](PRIVACY.md) for data handling and [SECURITY.md](SECURITY.md) for security requirements.

## License

MIT. See [LICENSE](LICENSE). Third-party components are listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
