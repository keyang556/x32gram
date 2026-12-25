# Build, deployment and contribution

[Home](../README.md) · [User guide](USER-GUIDE.md)

## Design principles

- **Usability:** familiar, complete everyday chat workflows; clear state, predictable actions, minimal interruption.
- **Accessibility:** native semantics and keyboard-first navigation; screen readers and touch are first-class, not a reduced alternative interface.
- **Browser compatibility:** verify multiple browser engines, detect capabilities, keep dependencies patched; gracefully disable unsupported capabilities rather than blocking basic chat.
- **Static deployment:** maintain deployability on GitHub Pages and other static HTTPS hosts. Account traffic goes directly to Telegram; avoid requiring an app server, paid storage or third-party trackers.
- **Performance:** lazy-load optional features, page and bound large data, preserve focus and drafts, avoid unnecessary network calls or repeated announcements.

## Local build

```sh
npm ci
npm test
npm run build
python3 -m http.server 8080 --directory dist
```

This serves a local preview at http://localhost:8080. For public deployment use a trustworthy HTTPS static host, not a development server.

## Static deployment

All paths are relative, including dynamic chunks; supports root or subpath hosting without an app server or database.

- GitHub Pages: enable GitHub Actions in Pages settings. Included workflow runs manually on forks and on package.json changes on the official main branch.
- Cloudflare Workers static assets: use `npx wrangler deploy` with the included configuration, or upload dist to Pages. D1 and R2 are not required.
- Other static platforms: publish dist. ChatGPT Sites can use dist, but its platform creates its own hosting manifest.
- Versioned assets and content hashes prevent stale JavaScript/CSS mixups. Startup checks a version manifest before optional auto-login; newer versions load the versioned URL on the same path. No polling/reloading of live chats, drafts, recordings or calls. Bound cache recovery to avoid reload loops.

## Telegram application credentials

Official GitHub Pages deployment: set the repository Actions secrets `TELEGRAM_API_ID` and `TELEGRAM_API_HASH`. The Pages workflow generates a browser-visible `dist/deployment-config.<version>.js` at build time. These are Telegram application credentials, **not** a user session or account password. Anyone who loads the published static JavaScript can read them, even though the inputs came from Actions Secrets. Never use this mechanism for account passwords, verification codes, bot tokens, session strings or other private data. The default site does not ask for the API ID/hash when they have been embedded, but it still accepts an independent application ID/hash if entered in the settings. A real user's authorization goes directly to Telegram.

Independent deployment: create your own application at my.telegram.org. Either set your own two Actions secrets in your fork/build environment or leave them unset to have the page prompt the user for their own. Forks do not inherit this project's secrets. A configuration missing one credential or containing an invalid value fails the build without logging the values. The official repo's build requires both. This project's source contains neither real app credential. Use your own app identifier, not someone else's.

Never use another project's API ID/hash without permission; use your own application identifier and review the [Telegram API terms](https://core.telegram.org/api/terms).

## Browser compatibility

Keep patched dependencies and Telegram protocol implementation current. Legacy-browser support should use capability detection, graceful degradation, and if necessary a separately targeted build from the same maintained source rather than an insecure historical release. Firefox ESR 115 on Windows 7/8.1 is a candidate for basic-chat verification, not yet a confirmed supported platform. Large streaming file downloads require the native save picker, and media functionality depends on browser codecs and permissions.

## Testing and contributing

Before changing UI, follow [AGENTS.md](../AGENTS.md) and the [release checklist and verification records](../ACCESSIBILITY.md). Use an offline synthetic demo, not private chats or real credentials, in automated scans.

- Run `npm test`, `npm run build`, and inspect the diff.
- `npm run audit:prepare` adds a local-only axe harness; serve dist and open accessibility-audit.html. Rebuild normally before publishing.
- Check keyboard, modal focus wrap/restore, selection across pages, RTL/CJK/IME, narrow layouts and accessible names across available Chromium, Firefox and WebKit.
- Actual NVDA, Narrator, TalkBack and mobile-device tests still need doing. Automated accessibility results are not conformance percentages.
- Test live Telegram features only with isolated test accounts. Keep implementation current and dependencies patched; do not advertise parity or security certification without evidence.

## Implementation references

- [Web K accessibility baseline](https://github.com/morethanwords/tweb) (a11y=1); no Web K source copied.
- [Web A](https://github.com/Ajaxy/telegram-tt) for the P2P engine; [transferred-source notice](../src/calls/weba/NOTICE.md).
- [Telegram Desktop keyboard shortcuts](https://github.com/telegramdesktop/tdesktop/blob/dev/Telegram/SourceFiles/core/shortcuts.cpp), [folder membership](https://github.com/telegramdesktop/tdesktop/blob/dev/Telegram/SourceFiles/data/data_chat_filters.cpp), [export settings](https://github.com/telegramdesktop/tdesktop/blob/dev/Telegram/SourceFiles/export/export_settings.h).
- [Telegram Android accessibility provider](https://github.com/TelegramMessenger/Telegram-Android/blob/4a0740dc2a41e53bbb563eee9dafdcf3999bb8d7/TMessagesProj/src/main/java/org/telegram/ui/Cells/ChatMessageAccessibilityNodeProvider.java) and [dispatch](https://github.com/TelegramMessenger/Telegram-Android/blob/4a0740dc2a41e53bbb563eee9dafdcf3999bb8d7/TMessagesProj/src/main/java/org/telegram/ui/Cells/ChatMessageCell.java).
- [Google Chat](https://support.google.com/chat/answer/7652236), [Discord](https://support.discord.com/hc/en-us/articles/31232432266647-Discord-Commands-Shortcuts-and-Navigation-Guide), [Signal](https://support.signal.org/hc/en-us/articles/360036517511-Signal-Desktop-Keyboard-Shortcuts), Unigram/UnigramPlus and LINE MR informed keyboard/accessibility design.
- [Telegram file API](https://core.telegram.org/api/files), [folders](https://core.telegram.org/api/folders), [calls](https://core.telegram.org/api/calls), [Takeout](https://core.telegram.org/api/takeout), [Import/Export format](https://core.telegram.org/import-export).

## Localization

The country picker uses the simple Country title in all six supported languages, matching the [Telegram Android login terminology](https://translations.telegram.org/zh-hant/android/login/) and [Web A Country label](https://translations.telegram.org/zh-hant/weba/general/). Hong Kong (+852) and Macau (+853) use short localized country names rather than CLDR's long SAR names. The English spelling and calling codes match [Telegram Android countries.txt](https://github.com/TelegramMessenger/Telegram-Android/blob/4a0740dc2a41e53bbb563eee9dafdcf3999bb8d7/TMessagesProj/src/main/assets/countries.txt); the other calling codes and general country names are still maintained by libphonenumber-js/Intl. Traditional Chinese uses 聊天室清單 in UI and help, consistent with [Telegram's applied View Chat List translation](https://translations.telegram.org/zh-hant/android/private_chats/ViewChatList). Document and photo labels follow [Web K terminology](https://translations.telegram.org/zh-hant/webk/general/). x32gram-specific accessibility instructions and warnings remain independently translated. Matching simple terms may still be updated from Telegram's language pack after login; the generic message label is not replaced with Web K's “New Message” action translation.

Six fallback languages: English, Traditional Chinese, Simplified Chinese, Spanish, Russian and Ukrainian. Where semantically matching official language-pack terms are available and validated online, the client may use them; all other strings must remain complete, locally translated and safe to display.

GPL-3.0 project; third-party licenses and source notices are retained under [static/licenses](../static/licenses/).
