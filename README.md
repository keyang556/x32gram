# x32gram — 0.1.0 alpha 2

Experimental, keyboard-first Telegram web client. Independently developed; not affiliated with Telegram. Uses **Teleproto**, the maintained GramJS-compatible successor; the original GramJS package is archived. Native HTML, no app server, no external CDN for the UI, no persisted session or analytics. This is not a security-audited release; use an isolated test account first.

## Try it

Open the offline demo first. It demonstrates three chat dialogs, chronological messages, older-page loading, a file with its extension, a reply and editing, sending, downloading and deleting synthetic messages. Nothing is sent to Telegram in demo mode.

For real use, obtain your own application API ID and hash at https://my.telegram.org/ (never share them with other people), and enter them **in your own trusted locally hosted copy**. Connect only to your own test account. API authorization and all message traffic are performed directly in the browser over Telegram's TLS WebSockets. No login information is sent to the web host. Session state is kept in RAM; refreshing loses the local session, but may leave a Telegram device session on the server. Use the logout button or Telegram Devices settings to revoke it. Telegram account login, 2FA, and file transfers have not been verified with an actual account yet. Do not treat this as a secure daily driver; do not use sensitive chats.

## Navigation

- Chat list: Up/Down, Home/End, Enter or Right.
- Message list: chronological older to newer. Up/Down moves **exactly one message**; Home/End and PageUp/PageDown jump; focus remains on the same message ID when older or new messages are added. Enter, Shift+F10 or context menu opens actions. Left returns to chats; Right or Escape enters composer.
- Composer: Escape returns to the selected message. Ctrl+Enter sends; Enter inserts a line break; composition events do not submit.
- A single tab stop per list; individual native buttons expose sender, text, time, file name/size, reply preview, edit state. Additional visible previous/next controls support touch and screen reader users who prefer not to switch to focus mode. No global application role.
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

All paths are relative (including dynamic code chunks); root and subpath hosting supported. GitHub Pages: enable GitHub Actions in Pages settings, run the included manual workflow. Cloudflare Workers static assets: `npx wrangler deploy` with included config, or upload dist to Pages. No D1/R2. No hosted user secrets. For Sites the static directory is dist and the platform creates its own hosting manifest. No API id/hash is committed. Never copy real auth keys/session strings into repo, workflow logs or environment settings. Review upstream Telegram API terms before distribution.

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
