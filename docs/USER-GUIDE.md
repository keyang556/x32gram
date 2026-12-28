# User guide

[Home](../README.md) · [繁體中文首頁](../README.zh-Hant.md)

This is the current user-facing guide. Try the offline demo before connecting a test account. The [privacy guide](PRIVACY.md) describes account and storage risks.

## Navigation and layout

- Chat list: Up/Down, Home/End, Enter or Right. While a chat row has focus, press a chat name’s first letter to jump to the next matching loaded chat in the current folder/filter; repeat to cycle. The filter field remains available for full-name search and IME input.
- Message and chat action dialogs: Up/Down cycle through enabled visible buttons, including Close; Home/End move to the first/last button. Enter/Space activates the focused button, Escape closes the dialog. Tab remains available.
- Message list: chronological older to newer. Up/Down moves **exactly one message**; Home/End and PageUp/PageDown jump; focus remains on the same message ID when older or new messages are added. Enter, Shift+F10 or context menu opens actions. Left returns to chats; Right or Escape enters composer.
- Composer: Escape first cancels a reply/edit, restoring the ordinary draft; otherwise it returns to the selected message. Ctrl+Enter sends; Enter inserts a line break; composition events do not submit.
- Chat list has a single tab stop; message history uses level-three section headings and native level-four desktop message headings. On desktop, only the selected message and its independent download, link, original-message and final options controls participate in sequential keyboard focus. Arrow keys change the selected message; Tab leaves the list after its selected row controls. On mobile, all messages and their relevant independent controls remain accessible by swipe. NVDA browse mode can use 3 for sections and unread dividers, 4 for individual messages, or H for any heading. Each heading exposes sender where relevant, reply recipient, current text/file, original message, edit state and send/receive time. Additional visible previous/next controls support touch and screen reader users who prefer not to switch to focus mode. No global application role.
- NVDA in focus mode should pass arrow keys to the page; use NVDA+Space if the browser's virtual cursor intercepts them. Manual NVDA / Narrator / TalkBack tests are still required.
- No focus stealing on incoming messages; status text, visible focus styles, native modal restoration. Contrast checked against stated palette; not a WCAG certification.
- Presentation is configurable: Automatic (compact viewport or coarse pointer), Desktop or Mobile. Mobile displays one pane at a time with a Back button. Screen-reader activation, touch long-press or keyboard menu keys open the same message-action dialog. The browser does not expose native Android custom accessibility actions.
- Settings → General Settings → Focus when opening a chat: unread divider (default), last message, or message input. Empty chats fall back to the composer. The unread boundary uses a pre-read snapshot, with explicit partial-backlog notices if older unread messages are not loaded. Merely opening a chat does not mark the latest read; deliberate focus advances the watermark. Historical windows never acknowledge reads.
- Replies announce recipient, then current message, then original message and status/time. Unloaded same-chat originals can open a bounded historical window without losing the draft; cross-chat or unavailable originals are not guessed.
- The composer label adapts to normal sending, editing or replying; replies name the original author rather than the group. Original text remains a separate preview.
- Rich Message content retains authored H1–H6, lists, quotes, selected inline formatting and preformatted text in a bounded DOM renderer. Desktop starts expanded; mobile offers a separate disclosure. Unsupported blocks are identified; no remote media or raw HTML is loaded. Rich content cannot be flattened by plain text editing.
- Shortcut guidance is consolidated in Keyboard Help, avoiding repeated shortcut announcements; browser and physical screen-reader behavior must still be tested.

## Keyboard shortcuts

The table lists the defaults. Settings → Keyboard shortcut settings lets you search, disable or change the ten chat navigation shortcuts from a bounded set of combinations, with conflicts prevented and a reset button. The in-app Keyboard Help shows the current bindings. Recording, calling and editing shortcuts remain fixed. These settings are local to the current browser.

For country selection, type a name, ISO country code or calling code in the optional search field; Down selects the first matching country and focuses the native list. Filtering alone never changes your selected country.

In global search, chat search, new chat discovery and shared media, Up/Down and Home/End move among primary result buttons (Tab still reaches independent controls). From the search box, Up/Down reaches results when ready. Forward and batch-forward destination fields move into the native list by Up/Down. A separate confirmation button is still required to forward. Topic-specific forwarding is not yet implemented.

| Shortcut | Action |
| --- | --- |
| Up / Down | Move by one chat or one message. |
| Home / End | Move to first / last loaded item. |
| PageUp / PageDown | Jump within message history. |
| Enter / Right (chat list) | Open selected chat. |
| Left (message list) | Return to chats. |
| Right / Escape (message list) | Focus composer. |
| Escape (composer) | Cancel reply/edit first, otherwise return to selected message. |
| Enter / Shift+F10 / Menu key (message) | Open message actions. |
| Shift+F10 / Menu key (chat) | Open chat actions. |
| Delete (message) | Open deletion confirmation. |
| Ctrl+Enter | Send message. |
| Ctrl/Cmd+0 | Saved Messages. |
| Ctrl/Cmd+9 | Toggle archived chats. |
| Ctrl/Cmd+F | Filter loaded chats. |
| Ctrl/Cmd+Shift+F | Search within current chat. |
| Alt+Up / Down | Previous / next chat. |
| Ctrl/Cmd+Alt+Home / End | First / last chat. |
| Ctrl/Cmd+backslash | Chat menu. |
| Ctrl/Cmd+Shift+Up / Down | Cycle folder choices. |
| Ctrl+R | Begin recording; second press stops and sends after preparation. |
| Ctrl+D | Cancel a pending or prepared recording. |
| Alt+Y / Alt+N / Alt+A / Alt+V | Accept / decline or hang up / toggle microphone mute / turn the camera on or off (experimental calls). |

Browser or operating-system shortcuts may take precedence. Native buttons remain available. Ctrl+Enter honors disabled send state; composition events must not submit. Text fields and other native controls keep their expected behavior.

## Chats and messages

- Chats announce pinned, muted, archived, verified, scam/fake, third-party verification, Premium, bot, forum and unread/mention/reaction states when returned by Telegram. Open **Browse forum topics** in a forum chat menu for bounded topic-name search, topic list, and read-only topic message browsing. The topic viewer marks deliberate message focus as read in that topic only. Forum parent unread counts refresh from Telegram, rather than guessing from incoming messages. The existing mixed message view continues sending ordinary messages to General; replies to other topics and topic-specific composing/search/media operations are not yet supported. Outgoing read status is shown only where supported by an authoritative server watermark.
- Saved Messages, chat pin/archive/mute and read/unread actions are available in chat menus. Folders use actual server definitions, in server order; membership loading is bounded, supports explicit includes/excludes and pins, and announces incomplete scans. This is a read-only folder view, not folder creation/editing/reordering.
- **Play video** next to a video message plays it without downloading all of it first, whatever its size. If your browser cannot do that, for example in some private windows, the video plays once all of it is loaded.
- Open Global Search for server-backed search with file, photo/video, link, audio and voice filters. Current-chat search uses pages of up to 30 results; choose a result to open its exact historical context. New chat can find by username/name or browse contacts, without automatically creating contacts or joining groups. Shared media provides exact message jumps and eligible direct downloads.
- Reply, edit, pin/unpin messages, separately show latest 50 pinned messages (truncation announced), and delete only with applicable scope after confirmation. Cancel starts focused. Success is verified against the same peer; uncertain network outcomes are explicit. Draft text remains when switching chats or performing operations. Optional cloud draft sync in Privacy and security synchronizes ordinary text, supported formatting and same-chat replies with Telegram while logged in; it defaults off, does not persist chat content in browser storage, and requires a choice when local and remote drafts conflict. Forum/topic, media and unsupported formatted drafts are not synchronized; actual Telegram interoperability is unverified.
- Forward to an explicit chosen recipient; filter loaded ordinary/archived chats or Saved Messages, load more when necessary, then confirm. Protected or service messages are not forwarded.
- Spoiler text and overlapping link destinations stay concealed in summaries, searches, reply previews and exports until explicitly revealed. Eligible messages have an independent reveal/hide control.
- New/edit/pin/folder updates are reconciled in bounded windows; unknown peers are resolved authoritatively. Reconnect reconciles the loaded window; an offline gap can require reopening newest history explicitly. No focus stealing on incoming messages.

## Recovering uncertain text and voice sends

A failed text or voice operation is not automatically retried. Before the server send request begins, an upload or other failure leaves the content available for a normal retry. After the send request begins, a timeout or missing confirmation opens a peer-bound recovery section. The original text or recording and random identifier are retained in memory, and additional sends in that chat are blocked until the attempt is resolved. A voice recording can be previewed again.

Refresh and check chat history before choosing an action. If Telegram returned an exact message ID but retrieval failed, x32gram requests that exact ID and will not retry the send. Otherwise, after you check the chat, the retry button resubmits the original payload with the same Telegram random ID (not whatever is now in the composer). Telegram may still reject a retry or return an unclear result; no matching by identical text, time, or most recent message is used. Choosing discard removes the local pending content without sending anything or deleting a remote message. A changed draft or a different edit is not erased. Up to four chats may have outstanding pending attempts; resolve them before sending more. These records are not persisted across logout or page reload; the browser may warn before leaving, but it is not a durable outbox. Real account behavior remains unverified.

Basic anonymous poll creation and ordinary single/multi-choice voting use native forms. See [Polls](POLLS.md) for permissions and limitations. Settings → My Account provides Telegram’s official Premium sponsored-message account toggle; free accounts cannot turn it off. Settings → Accessibility → Sponsored message display lets you choose between loading sponsored messages inside arrow-key message navigation, loading them separately from arrow-key navigation (default), or not loading them at all. When set to Do not load, no sponsored-message API requests are made for channels, bots, global search, or channel videos. x32gram has no News Feed or own advertising.

## Attachments and batch operations

- Up to ten attachments, removable individually. Default sends documents separately with caption on the first; experimental native group sending verifies returned grouping IDs. Unattempted files remain available for retry, but attempted and unconfirmed files are not automatically retried.
- Upload size uses Telegram account configuration and Premium status; the fallback in Teleproto 1.237.0 is 4000/8000 parts of 512 KiB (2000/4000 MiB). The server is authoritative. Uploads above 10 MiB use sliced buffers; eligible downloads above 128 MiB require a supported native Save File Picker. Progress announces ten-percent increments; cancellation is supported until upload commit or download completion.
- Select multiple messages from chat/message menus; select up to 20 currently loaded messages (up to 200 displayed around focus). Download eligible attachments as one ZIP (32 MiB maximum); forward to an explicit recipient or delete with applicable scope. Operations refetch exact messages, honor restrictions, do not retry uncertain sends, and never label an incomplete ZIP complete.

## Voice messages and calls

Ctrl+R starts recording and a second Ctrl+R stops and explicitly sends it after successful preparation; Ctrl+D cancels a pending or prepared recording. These shortcuts are limited to the conversation and ignored during composition, held-key repeats, and modal dialogs; the browser may reserve them. Native Start/Stop, Cancel, Preview and Send controls remain available. Record only on explicit activation; live status and elapsed time are visible. Cancel on chat switch, backgrounding during microphone capture, a modal, call startup/acceptance, logout or page departure. Already captured audio is processed locally. Use a mono Ogg Opus voice note; if Chromium records WebM Opus, lazily remux with the pinned MPL-2.0 [Mediabunny](https://github.com/Vanilagy/mediabunny) dependency (see its license in static/licenses). Never just rename WebM to Ogg. Stereo is converted only when real browser codec support is available; unsupported formats fail closed. Maximum 10 minutes/16 MiB, actual Telegram limits and rights are authoritative. Teleproto sends the genuine voice attribute and duration; no invented waveform. Eligible non-restricted received voice notes have a separate Play control and temporary native player; no protected-content playback/download bypass. Stopping/logout/chat switch clears the player. Calls and message recording are mutually exclusive while using the microphone.

Experimental one-to-one voice and video calls are opt-in and require HTTPS, Web Crypto, WebRTC and microphone capability. Eligible private non-bot/non-self chats support dialing, answer/decline, mute/unmute and hang up. **Video call** calls with your camera on; in every call the **Camera** button or Alt+V turns it on and off. When somebody makes a video call to you, **Answer** keeps your camera off and **Answer with camera** does not. The camera opens only after the call is connected, a denied or missing camera leaves the voice call running, and a status line says whose camera is on. The browser chooses which camera is used. No screen sharing or group calls. Compare the four Telegram verification symbols with the other caller. The microphone is only requested on dial/answer; hang up before closing the page. If autoplay is blocked, use Play remote audio. See [Call implementation](../CALLS.md) for protocol design and limitations; actual live Telegram interoperability is still unverified.

## Export chat history

Open a conversation's chat menu and choose Export chat history. The native dialog offers HTML, JSON or both; optional inclusive local start and end dates; an own-message filter; photos, videos, voice messages, video messages, stickers, GIFs and other files; and an adjustable per-file limit (default 8 MiB) bounded by the chosen attachment aggregate limit. Choose direct streamed local saving when supported, or buffered download / Saved Messages. Selecting any attachment categories or both formats creates a ZIP archive with `messages.html` and/or `result.json` plus relative attachment paths, following the [Telegram Desktop settings design](https://github.com/telegramdesktop/tdesktop/blob/dev/Telegram/SourceFiles/export/export_settings.h) and the [single-chat JSON schema](https://core.telegram.org/import-export). Public groups/channels are always own-message-only. The HTML is escaped offline content, with no scripts, remote links or automatic media loads; untrusted attachment files are not executed or embedded.

This is a bounded, single-chat browser export, not Telegram Desktop's full account export. Each job checks at most 5,000 messages, includes at most 2,000 messages, and uses bounded metadata/archive sizes. Settings → Data and Storage lets you choose the device-local attachment aggregate limit: buffered download / Saved Messages 8, 16, 32 (default), or 64 MiB; direct streaming 32, 128, 512 (default), 1024, or 2048 MiB. The values can be overridden per export. These defaults are included in explicit settings backup and restore; actual streaming availability still depends on the browser. A hard limit marks the export partial in status and HTML/JSON metadata (buffered filenames also contain -partial); a streaming write/read error aborts the entire destination instead of producing a corrupt ZIP. Narrow and split the dates for larger histories. Protected, disappearing or otherwise restricted messages are omitted completely; selected unavailable/unknown-size/over-limit files are counted and never downloaded in violation of the selected size. Migrated-chat history, separate forum-topic exports, custom emoji referenced in text, reactions, full rich-text formatting, file-reference refresh and CDN redirects are not yet handled. JSON contains a documented subset of the Telegram schema, plus x32gram_export completeness metadata.

Live exports use Telegram's [Takeout API](https://core.telegram.org/api/takeout), with only the selected peer data flags, split ranges, takeout-wrapped history/search and media requests, and session finish on success or cancellation. Telegram may require a security waiting period or confirmation on another logged-in device. There is no fallback bulk download path when Takeout is blocked. Direct streaming uses the browser's native Save File Picker and transactional writable file, sequentially writes bounded 128 KiB Telegram file parts into a pass-through ZIP, then commits only on success. No full archive Blob is created in streaming mode. Unsupported browsers and Saved Messages use a bounded local in-memory artifact: download explicitly or separately confirm the upload. The actual account upload limit still applies. No file is uploaded automatically; a copy in Saved Messages may contain other people's chat data. Mocked Takeout TL serialization and the synthetic offline demo are tested; real-account permissions, actual transfer and physical screen-reader behavior remain unverified.

## Settings and interface languages

Settings centralizes Account, Notifications and Sounds, Privacy and Security, General Settings, Accessibility, Chat Folders, Call Settings, Language, Keyboard shortcut settings, and Data and Storage. Escape from a subsection returns to the category list; Close restores focus. Mobile settings are full-height. Logout is under Settings.

- First visit follows the browser language, with English fallback. Choose English, Traditional Chinese, Simplified Chinese, Spanish, Russian or Ukrainian using the language dropdown. Preferences are kept only in local browser storage; changing language does not log out or erase input. Message text, names and files are not machine-translated. x32gram's own complete fallback catalog works before login and in the offline demo.
- When connected to Telegram, the client attempts to get a small allowlist of semantically matching terms from the official Web K/shared web language pack via [langpack.getStrings](https://core.telegram.org/method/langpack.getStrings), using the existing authorized Teleproto connection. It accepts only expected plain strings, rejects formatter/control markup, and keeps the local translation for missing or unavailable terms. The complete crowdsourced packs are not bundled. Actual server-side language retrieval still needs live account testing.

[Privacy and settings backup](PRIVACY.md) · [Sound options](SOUNDS.md)

## Known limitations and release gates

The client implements experimental authentication, dialog list/open, fetch/send/attach/read acknowledgements, new-message events, and optional sponsored-message retrieval for broadcast channels, bots, search, and channel videos (configurable under Settings → Accessibility; when loading is enabled, a channel is not opened if retrieval fails). A live account has not yet been used to verify these capabilities; the project is not a secure daily driver.

Still missing or incomplete: QR login, multi-account, folder creation/editing/reordering, group calls and screen sharing, confirmed live voice and video interoperability, message reactions, advanced polls and full formatting, full topic composing/search, multiple-recipient forwarding, music playback and full channel advertising compliance review.

The [accessibility checklist and evidence](../ACCESSIBILITY.md) distinguish synthetic browser and automated checks from physical NVDA, Narrator, JAWS, TalkBack, Firefox and actual mobile browser testing. Do not advertise WCAG conformance or Web K parity without real comparisons.

### Editing and simple formatting

New-message text and reply drafts remain separate from edits. Save or cancel the edit to restore the original draft; Escape first cancels reply/edit, and a subsequent Escape returns to history. If the original message is outside the currently loaded history, the unfinished edit stays parked; reopen the original or explicitly discard the saved edit. A change to the original on another device requires canceling and reloading rather than overwriting blindly. Unknown entity types are not silently stripped. In **Text formatting**, select text in the normal textarea, choose a format and apply. Use **Clear ordinary formatting from selection** to clear ordinary visual styles; spoilers and explicit links are unchanged. The input remains native plain text, not WYSIWYG. Existing spoiler protection applies to the entire replacement when original spoiler-bearing text changes. Live Telegram tests remain required.
