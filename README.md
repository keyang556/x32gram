# x32gram

[繁體中文](README.zh-Hant.md) · [Open x32gram](https://keyang556.github.io/x32gram/) · [Report an issue](https://github.com/keyang556/x32gram/issues)

x32gram is an experimental, keyboard-first and screen-reader-friendly Telegram web client for everyone. It uses native HTML and [Teleproto](https://www.npmjs.com/package/teleproto), the maintained GramJS-compatible successor. It runs on a static HTTPS host without an app server, external UI CDN, or analytics.

**Independent project, not an official Telegram client.** The link above is the author's official x32gram deployment; Telegram application credentials are preconfigured there. Current status: [alpha version](package.json), not yet independently security-audited.

## Getting started

1. Open [x32gram](https://keyang556.github.io/x32gram/) and choose the offline demo to try the interface with synthetic data. Nothing is sent to Telegram.
2. Use Up/Down to move through chats and individual messages, Enter to open a chat, and Shift+F10 to open actions. The Keyboard Help dialog lists all shortcuts.
3. If you choose to test live sign-in, use only an isolated test account. Read [Privacy and security](docs/PRIVACY.md) first. Staying signed in is optional and off by default.

## What it offers

- Keyboard and touch navigation, native message headings, accessible names, configurable entry focus, and reader-friendly reply context.
- Chats, folders, Saved Messages, search, contacts, shared media, replies, editing, pinning, deletion, forwarding, batch actions, basic polls, ordinary emoji reactions, and read-only forum-topic browsing.
- Bounded file transfer, chat-history export (HTML/JSON), voice-message recording with pause/resume, and streaming voice/audio playback.
- Six interface languages, customizable sound events and presets, optional notifications and settings backup, optional Telegram cloud drafts with conflicts protected.
- Experimental one-to-one voice and video calls (opt-in; real interoperability not verified).

Live Telegram account workflows and real assistive-technology behavior still need validation.

## Documentation

- [User guide and feature scope](docs/USER-GUIDE.md): navigation, shortcuts, chat workflows, settings, transfers, and exports.
- [Privacy and security](docs/PRIVACY.md): sign-in, local storage, notifications, link review, and settings backup.
- [Sounds](docs/SOUNDS.md): presets, per-event choices, compatibility and source attribution.
- [Build, deployment and contribution](docs/DEVELOPMENT.md): installation, static hosting, API credentials, testing and development principles.
- [Accessibility checklist and test evidence](ACCESSIBILITY.md): documented browser tests, findings and pending real screen-reader tests.
- [Call implementation](CALLS.md): protocol design, verification and known limitations.
- [Release history](docs/RELEASE-HISTORY.md): chronological notes instead of accumulating them here.

## Contribute

Bug reports, translation improvements, tests and pull requests are welcome. Please read the [development contract](AGENTS.md) before changing the UI. Priorities are usability, accessibility, browser compatibility, static deployment, and performance.

## License

[GPL-3.0](LICENSE). Third-party dependencies and assets retain their own [notices and licenses](static/licenses/).
