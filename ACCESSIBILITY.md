# Release checklist (compare against Web K a11y=1)

This is a test plan, not a validated claim of parity.
1. NVDA + Firefox and Chrome, Windows Narrator + Edge; on Android use TalkBack Chrome. Open demo, skip link, landmarks and headings. All controls must have name/role/state.
2. Tab to chat list. Up and Down read one chat including unread count. Enter opens, focuses newest loaded message, announces name/number. Up and Down read exactly one full message (sender, body, filename including suffix, reply context, time). Home/End and older pagination retain focus. Real test should include CJK, emoji and a file, quoted reply, service message and channel.
3. Test in NVDA browse mode and focus mode, and compare with Web K. NVDA+Space is an explicit fallback, not proof of equivalent interaction.
4. Shift+F10 and context menu key should open the actions of the focused message; Esc restores; reply focuses composer. Test Enter, ordinary arrow keys and IME composition (no accidental send), Ctrl+Enter.
5. Test incoming/edited/deleted updates with focus in old message, input or another dialogue. Older page/load and new message must not unexpectedly move focus. Confirm read states and no false announcements.
6. Test 2FA, logout, actual direct WebSocket login on test accounts only, attachment transfer reporting, protected content, and real channel ads. Verify every network destination. Do not publish a public login page before real account and security review.
7. Visible focus, 200/400% zoom, high contrast, touch targets, readable mobile layout, no horizontal clipping; test native dialogs and focus restoration. 
