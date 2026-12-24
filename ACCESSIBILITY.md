# Release checklist (compare against Web K a11y=1)

This is a test plan, not a validated claim of parity.
1. NVDA + Firefox and Chrome, Windows Narrator + Edge; on Android use TalkBack Chrome. Open demo, skip link, landmarks and headings. All controls must have name/role/state.
2. Tab to chat list. Up and Down read one chat including unread count. Enter opens, focuses newest loaded message, announces name/number. Up and Down read exactly one full message (sender, body, filename including suffix, reply context, time). Home/End and older pagination retain focus. Real test should include CJK, emoji and a file, quoted reply, service message and channel.
3. Test in NVDA browse mode and focus mode, and compare with Web K. NVDA+Space is an explicit fallback, not proof of equivalent interaction.
4. In message history, each item has a level-3 heading and its own button immediately after it. H/3 in browse mode finds each heading; Tab from that heading lands on its own options button. Shift+F10 and context menu key should open the actions of the focused message; Esc restores; reply focuses composer. Test Enter, ordinary arrow keys and IME composition (no accidental send), Ctrl+Enter.
5. Test incoming/edited/deleted updates with focus in old message, input or another dialogue. Older page/load and new message must not unexpectedly move focus. Confirm read states and no false announcements.
6. Test 2FA, logout, actual direct WebSocket login on test accounts only, attachment transfer reporting, protected content, and real channel ads. Verify every network destination. Do not publish a public login page before real account and security review.
7. Visible focus, 200/400% zoom, high contrast, touch targets, readable mobile layout, no horizontal clipping; test native dialogs and focus restoration. 

## Alpha 2 review — 2026-12-24

Guidance: [Community-Access/accessibility-agents](https://github.com/Community-Access/accessibility-agents), revision `a538edc9edfb98cdd8bae96d6b79542874b478f7`. Applied the accessibility-lead decision matrix and ARIA, keyboard, headings, forms, contrast, modal, and live-region checklists directly. This is a targeted manual review with axe-core evidence, not a separate specialist-agent audit or certification.

### Findings and fixes

| Criterion | Finding | Change |
| --- | --- | --- |
| 2.5.3 AA | Axe serious: the previous chat/message `aria-label` contained the text in a different order than the visible label (21 nodes in the first demo scan). | Native button content now supplies the accessible name in identical reading order, including sender, text, file name and size, reply context, time and edit state. |
| 2.4.3 A, 2.1.2 A | Tab at the last modal action moved to browser chrome instead of wrapping. | Explicit Tab and Shift+Tab wrapping only inside the active native modal; Escape restores the original trigger. |
| 3.3.1 A, 3.3.2 A, 3.3.3 AA | Form validation errors weren't associated with the invalid control. | Visible required indicators, inline error messages, `aria-describedby` and `aria-invalid`; focus the first error. |
| 4.1.3 AA | Chat filter result counts lacked an announcement; high-frequency transfer callbacks could repeatedly speak the same percent. | Debounced count and incoming-message announcements; transfer reports only new ten-percent buckets and retains named native progress. |
| 2.4.3 A | Refreshing the chat list recreated focused rows despite unchanged IDs. | Stable DOM rows and roving focus; preserve current chat and selected message. |
| 2.5.8 AA, 1.4.10 AA | Small controls and long content can make narrow layouts difficult. | Apply 44px-equivalent minimum button height, wrapping and shrinking, visible focus styles. Reflow/zoom still need manual testing. |

### Automated scans and interaction evidence

Used axe-core 4.14.1 on local Chrome with the WCAG 2.0, 2.1, 2.2 level A/AA rules. All scans used synthetic demo data only. After remediation: initial page 0 violations / 23 passed rules; login error state 0 / 26; chat conversation 0 / 27 (also after loading 36 messages); message action modal 0 / 14; delete confirmation 0 / 17; help modal 0 / 16. Incomplete automated rules: 0 for these scans. Counts are applicable rules, not WCAG criteria or conformance percentages.

Manual browser checks: empty form focuses API ID with associated error description; blank composer does not send; focus moves from message 17 to message 16 across older-page boundary; native accessible names include report.txt and quoted sender; cancel-confirm defaults to Cancel and preserves the original message and focus; Tab/Shift+Tab wraps inside the actions dialog; help dialog opens on title and returns to help button. Actual NVDA, Narrator, JAWS and TalkBack testing, mobile reflow and live account tests are outstanding. Web K parity has not been established.

### Repeat the scan locally

Run `npm ci`, then `npm run audit:prepare`, and serve dist as described in README. Open accessibility-audit.html, start the offline demo, and choose the scan button; modal opening automatically scans its visible dialog. Do not enter real credentials or scan actual user chats in the harness. The ordinary `npm run build` recreates dist without the audit harness; always use the regular build for publishing. Automated checks supplement but do not replace assistive technology testing.

## Alpha 3 review (2026-12-24)

Compared Unigram source revision eefe739, namely [ChatHistoryViewItem.cs](https://github.com/TelegramMessenger/Unigram/blob/eefe739/Telegram/Controls/Chats/ChatHistoryViewItem.cs) and [MessageBubble.xaml.cs](https://github.com/TelegramMessenger/Unigram/blob/eefe739/Telegram/Controls/Messages/MessageBubble.xaml.cs). Implemented listbox/options to preserve a one-tab-stop desktop-like list, using semantic content for accessible names, position/size of the loaded page, selection and keyboard focus. No source code from Unigram was copied. Native country select is labelled; national numbers and formatted international numbers normalize locally.

Scan evidence in local Chrome: login screen with 245 options selected Taiwan (+886), 0 axe-core violations / 27 passing applicable rules; history after older pagination with 36 messages, 0 violations / 29 passing rules. Up/Down moved #36 → #35 → #36, Home + Up moved #17 → #16 after older pagination, Down returned #17; one tab stop throughout. Enter opened the selected message action dialog; Escape restored item #17. Accessibility tree showed option roles rather than buttons and full report.txt plus reply sender. Six Node unit tests passed. Actual NVDA/TalkBack speech, real Telegram login and Web K parity are not established.

## Alpha 4 review (2026-12-24)

The Alpha 3 listbox hid message heading semantics and made individual action triggers inaccessible by Tab. Replace it with an ordered list, native H3 headings (full visible text, focusable), and adjacent native buttons. The explicit label starts with the visible text “訊息選項”; no interactive descendants inside the heading. Keep selection by message ID, arrows, older pagination, modal focus restoration, and IME-safe composer. Reply order: recipient, current message, original message (including original attachment), then metadata. Missing originals are explicitly marked. Seven Node tests cover summary ordering, attachments, unloaded quotes, navigation and demo actions. Local browser preview was unavailable; verify production offline demo separately and test actual NVDA before claiming conformance.

## Alpha 5 review (2026-12-24)
Use native labelled language and sound scheme selects, a labelled native volume range and three keyboard-accessible preview buttons. The document language, country names, dates, visible text and ARIA labels update without replacing the focused control, draft or authenticated session. All sound cues are optional, have a separate volume setting and do not replace visible status announcements. Incoming sounds are throttled; no sound for pagination or automatic message history. Real content is left unchanged. Test each language, keyboard control, preference persistence and the mute option; actual NVDA/TalkBack and Telegram account testing remain outstanding.

## Alpha 6 mobile review (2026-12-24)

Separate layout choice from chat data. Render native per-message activation buttons on mobile instead of adjacent heading and options controls, removing duplicate stops. Retain separate sibling controls for eligible attachment downloads and already-loaded reply targets; the desktop heading/Tab workflow and modal action controls remain intact. No custom ARIA action can reproduce Android AccessibilityNodeInfo exactly; browser-native activation, contextmenu and touch/pen long-press open the same reversible menu. Moving a pointer beyond a small threshold cancels the gesture; scrolling and touch exploration are not globally intercepted. Resize or change layout while preserving selected message IDs, draft and focused pane where possible.

References: Telegram Android at 4a0740dc2a41e53bbb563eee9dafdcf3999bb8d7, ChatMessageAccessibilityNodeProvider.java HOST_VIEW_ID and performAction, ChatMessageCell.java performAccessibilityAction; use both desktop NVDA and physical Android TalkBack in the release checklist.

## Alpha 7 review (2026-12-24)

Reviewed the existing Community-Access/accessibility-agents contract and selected keyboard, modal, native semantics, live-region, reflow and status checks. Chat names expose server-supplied status text directly in the native chat buttons without overriding their visible accessible names. Archive has a native pressed-state toggle. Chat menu and per-message actions are native dialogs with Escape and Tab containment. The application avoids hijacking unmodified screen-reader commands, browser tab switching and IME composition; native buttons provide alternatives when the browser consumes Ctrl+0 or Ctrl+9. Message links, downloads and loaded original links remain independent focus stops on mobile. Account-specific transfer limit is programmatically associated with the attachment field; a named progress and Cancel transfer control supplement status announcements. Sources: Telegram Desktop shortcut definitions, Android DialogCell and official Dialog/User/Channel TL schemas (see README).

Local Chromium headless, synthetic demo only: all six login labels and short Hong Kong/Macau names verified; Ctrl+0, Alt+Up, chat draft restoration, Shift+F10 forward to Saved Messages, Ctrl+backslash chat menu, pin/unpin, archive toggle and scam/read flags passed. A 26 MiB synthetic file uploaded and downloaded in demo (size and filename verified). Mobile layout preserved one native main action button per message, separate file/URL controls, and Escape focus restoration. axe-core 4.14.1: login zero violations / 28 passing rules, conversation zero / 31, chat menu zero / 14, mobile action dialog zero / 14, mobile conversation zero / 29. 27 automated unit tests pass. No JavaScript errors during the browser checks. All tests used synthetic data, not live Telegram. Real NVDA, TalkBack, calls, actual server upload/streaming/limits and keyboard behavior in browser/AT combinations remain unverified; this is not full WCAG certification or Web K parity.
