# x32gram — 0.1.0 alpha 6

Experimental, keyboard-first Telegram web client. Independently developed; not affiliated with Telegram. Uses **Teleproto**, the maintained GramJS-compatible successor; the original GramJS package is archived. Native HTML, no app server, no external CDN for the UI, no persisted session or analytics. This is not a security-audited release; use an isolated test account first.

## Try it

Open the offline demo first. It demonstrates three chat dialogs, chronological messages, older-page loading, a file with its extension, a reply and editing, sending, downloading and deleting synthetic messages. Nothing is sent to Telegram in demo mode.

For real use, obtain your own application API ID and hash at https://my.telegram.org/ (never share them with other people), and enter them **in your own trusted locally hosted copy**. Connect only to your own test account. API authorization and all message traffic are performed directly in the browser over Telegram's TLS WebSockets. No login information is sent to the web host. Session state is kept in RAM; refreshing loses the local session, but may leave a Telegram device session on the server. Use the logout button or Telegram Devices settings to revoke it. Telegram account login, 2FA, and file transfers have not been verified with an actual account yet. Do not treat this as a secure daily driver; do not use sensitive chats.

## Navigation

- Chat list: Up/Down, Home/End, Enter or Right.
- Message list: chronological older to newer. Up/Down moves **exactly one message**; Home/End and PageUp/PageDown jump; focus remains on the same message ID when older or new messages are added. Enter, Shift+F10 or context menu opens actions. Left returns to chats; Right or Escape enters composer.
- Composer: Escape returns to the selected message. Ctrl+Enter sends; Enter inserts a line break; composition events do not submit.
- Chat list has a single tab stop; message history is an ordered list with one native level-3 heading and a separate message-options button per message. Tab goes from that heading to its own options button, then to the next heading. NVDA browse mode can navigate headings with H or 3. Each heading exposes sender where relevant, reply recipient, current text/file, original message, edit state and send/receive time. Additional visible previous/next controls support touch and screen reader users who prefer not to switch to focus mode. No global application role.
- NVDA in focus mode should pass arrow keys to the page; use NVDA+Space if the browser's virtual cursor intercepts them. Manual NVDA / Narrator / TalkBack tests are still required.
- No focus stealing on incoming messages; status text, visible focus styles, native modal restoration. Contrast checked against stated palette; not a WCAG certification.

## Build and deploy

```sh
npm ci
npm test
npm run build
# serve the production directory using any HTTPS static host
python3 -m http.server 8080 --directory dist
```

All paths are relative (including dynamic code chunks); root and subpath hosting supported. GitHub Pages: enable GitHub Actions in Pages settings. The included workflow runs manually on any fork, and on package.json changes to the official main branch. Cloudflare Workers static assets: `npx wrangler deploy` with included config, or upload dist to Pages. No D1/R2. No hosted user secrets. For Sites the static directory is dist and the platform creates its own hosting manifest. No API id/hash is committed. The official site intentionally embeds the application credentials via the build process, not login details; use separate credentials for forks. Never copy real auth keys/session strings into repo, workflow logs or environment settings. Review upstream Telegram API terms before distribution.

## Scope and release gates

Version 0.1 covers the demo navigation and experimental Telegram client adapter: authentication, list/open dialogs, message fetch/read acknowledgements, new-message events, send, attach, reply, edit, delete, download, and sponsored-message retrieval for broadcast channels (a channel is not opened if retrieval fails). Protected or disappearing content is not offered in the download/copy actions. These implementations require live testing. Still missing: QR, multi-account, full search, folders, voice/video calls, message reactions/full formatting and polls, threads/topics, message forwarding, large media/streaming, full channel ads compliance review, all Web K functionality. Do not advertise accessibility parity before comparing both applications on real desktop and mobile screen readers.

## References

- Web K baseline: https://github.com/morethanwords/tweb (a11y=1).
- Google Chat: https://support.google.com/chat/answer/7652236
- Discord: https://support.discord.com/hc/en-us/articles/31232432266647-Discord-Commands-Shortcuts-and-Navigation-Guide
- Signal: https://support.signal.org/hc/en-us/articles/360036517511-Signal-Desktop-Keyboard-Shortcuts
- Telegram API rules: https://core.telegram.org/api/terms
- Teleproto: https://www.npmjs.com/package/teleproto
- No Web K source was copied into this project.

## Verification (alpha 1)

Chrome local preview: opened offline demo with Enter; keyboard focus moved 36 → 35 → 34 → 35, one tab stop in the message list; Home gave oldest loaded message #17, Up automatically loaded the previous page and focused #16 (36 messages total), Down returned to #17. Shift+F10 exposed a named action dialog, Esc/close restored focus. File report.txt and reply metadata were present in accessible names. Reply set focus to composer; ordinary arrow did not change message selection; Ctrl+Enter sent a simulated reply. Node tests passed for navigation, selection, demo operations. npm audit --omit=dev returned zero known vulnerabilities at check time. No actual Telegram account, Windows NVDA, Narrator, JAWS or Android TalkBack session has been tested. Web K HEAD e37907d uses the a11y flag and contains accessibility tests for many full-app features not implemented in this alpha.

## 繁體中文快速開始

x32gram 是以鍵盤優先設計的非官方 Telegram 網頁客戶端，使用持續維護的 GramJS 相容 fork Teleproto。先執行離線示範：聊天列表可按 Enter 開啟，訊息以↑↓逐則導覽，按到目前最舊一則時再按↑自動載入較舊訊息，Shift+F10 開啟操作。正式登入仍需測試帳號實測。GitHub Pages 與 Cloudflare Workers 靜態資源部署均不需要資料庫。
本專案採 GPL-3.0 授權，Teleproto 等第三方依賴維持各自的授權。

## Alpha 2 accessibility review

See [AGENTS.md](AGENTS.md) for the repository-wide development contract using Community-Access/accessibility-agents and [ACCESSIBILITY.md](ACCESSIBILITY.md) for the actual findings, browser checks, and axe-core results. Alpha 2 fixes accessible name/visible label mismatches, modal focus loops, form errors and polite status updates. Run `npm run audit:prepare` for a local-only, synthetic-demo scan; use `npm run build` again before publishing. No formal WCAG or Web K parity claim is made.

## Alpha 3: application credentials and login

Official GitHub Pages deployment: set the repository Actions secrets `TELEGRAM_API_ID` and `TELEGRAM_API_HASH`. The Pages workflow generates a browser-visible `dist/deployment-config.<version>.js` at build time. These are Telegram application credentials, **not** a user session or account password. Anyone who loads the published static JavaScript can read them, even though the inputs came from Actions Secrets. Never use this mechanism for account passwords, verification codes, bot tokens, session strings or other private data. The default site does not ask for the API ID/hash when they have been embedded, but it still accepts an independent application ID/hash if entered in the settings. A real user's authorization goes directly to Telegram.

Independent deployment: create your own application at my.telegram.org. Either set your own two Actions secrets in your fork/build environment or leave them unset to have the page prompt the user for their own. Forks do not inherit this project's secrets. A configuration missing one credential or containing an invalid value fails the build without logging the values. The official repo's build requires both. This project's source contains neither real app credential. Use your own app identifier, not someone else's.

The country/region code selector has 245 options from libphonenumber-js metadata, accessible via a native select. The initial selection follows browser locale; local and full-form international numbers are normalized to E.164. For actual login use an isolated test account until the release is verified.

Alpha 3 used a single-select listbox with options, not individual buttons. This was superseded by the native list/heading structure in Alpha 4. The summary follows the design of Unigram ChatHistoryViewItem and MessageBubble.GetAutomationName (sender in incoming groups, reply/forward, file and body, edited state, sent/received time, confirmed read state only where available). The selected row provides position within the loaded history; action buttons stay outside the listbox. The native role is more similar to a desktop list item but the exact NVDA speech and focus mode behavior still require real NVDA testing. Click selects a row; Enter or Shift+F10 opens its actions.

## Alpha 4: Messenger-style message navigation

Native list items contain a focusable level-3 heading (the complete message) followed by a labelled message-options button. Tab reaches the message-specific button, then the next heading; Shift+Tab returns. Arrow keys on headings retain chronological navigation and older pagination. The layout supports NVDA H/3 heading navigation in browse mode; actual NVDA testing remains pending. Reply text is read in the order: reply recipient → current message → original message, then status/time. If the original message is not loaded, we announce that instead of guessing its content.

Alpha 4.1: versioned static assets and content-hashed JavaScript chunks prevent browsers from mixing new HTML with stale JavaScript/CSS during Pages updates.

## Alpha 5: interface languages and sound schemes

- First visit follows the browser language, with English fallback. Choose English, Traditional Chinese, Simplified Chinese, Spanish, Russian or Ukrainian using the language dropdown. Preferences are kept only in local browser storage; changing language does not log out or erase input. Message text, names and files are not machine-translated. x32gram's own complete fallback catalog works before login and in the offline demo.
- When connected to Telegram, the client attempts to get a small allowlist of semantically matching terms from the official Web K/shared web language pack via [langpack.getStrings](https://core.telegram.org/method/langpack.getStrings), using the existing authorized Teleproto connection. It accepts only expected plain strings, rejects formatter/control markup, and keeps the local translation for missing or unavailable terms. The complete crowdsourced packs are not bundled. Actual server-side language retrieval still needs live account testing.
- Default Telegram sound profile uses Android send/in-chat receive and Desktop notification sounds, unmodified and attributed in [static/licenses/Telegram-sounds.md](static/licenses/Telegram-sounds.md). Sent cues play only after a successful send; new incoming sounds respect Telegram mute/silent metadata and are throttled. No sound for history retrieval or message edits.
- Alternative Simple alerts profile uses three independent, short non-musical single-tone PCM cues. Run `python scripts/generate-cues.py` with music21 9.7.1 to regenerate; WAVs are checked in, so Python/music21 is **not** a deployment dependency.
- Under Interface settings, change scheme/volume, preview send/receive/notification, or turn all sounds off. Audio is same-origin and plays only after browser interaction permits it. Live screen-reader, actual Telegram event and autoplay behavior testing remain necessary.

## Alpha 6: mobile navigation

- Layout setting: Automatic (compact viewport or coarse-pointer device), Desktop, or Mobile. Mobile shows either the chat list or the current conversation with a Back button, not both at once. Desktop keeps native level-three message headings and the separate Tab options button.
- Mobile presents each message as one labelled native button with a dialog popup. Screen-reader activation (TalkBack double-tap), touch long-press and keyboard context-menu commands all open the same actions. The web has no standard way to register Android's custom AccessibilityNodeInfo actions; this is a web-equivalent design, not a claim to expose the identical TalkBack actions menu.
- Downloadable attachments and jumping to an already loaded original reply are separate sibling buttons. Protected/oversize attachments remain unavailable. Returning to the same chat preserves its draft and position.
- Reference: Telegram Android [ChatMessageAccessibilityNodeProvider.java](https://github.com/TelegramMessenger/Telegram-Android/blob/4a0740dc2a41e53bbb563eee9dafdcf3999bb8d7/TMessagesProj/src/main/java/org/telegram/ui/Cells/ChatMessageAccessibilityNodeProvider.java#L122), which exposes the main message node, custom message-options/download actions, virtual children for replies, links and other controls. Its native long-click action enters selection mode; context options use the explicit custom action. [ChatMessageCell.java](https://github.com/TelegramMessenger/Telegram-Android/blob/4a0740dc2a41e53bbb563eee9dafdcf3999bb8d7/TMessagesProj/src/main/java/org/telegram/ui/Cells/ChatMessageCell.java#L23526) dispatches these actions. No native Android source was copied.
- Real TalkBack and mobile browsers must still be tested; the browser accessibility tree and keyboard behavior do not prove physical-device gesture behavior.
