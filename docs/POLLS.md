# Basic poll support (Alpha 26)

The message heading identifies polls by question. On desktop, the selected
message's **View poll** button is an independent Tab stop after the heading
and before the message options. Mobile screen readers can reach the button
by swiping. The message action dialog also offers View poll.

Opening a poll retrieves the exact message from Telegram. A native radio
group (single choice) or checkbox group (multiple choices) lets you choose
answers. Choosing an answer does not send anything; activate **Confirm
vote** explicitly. Non-anonymous polls display a notice before voting.
The dialog displays actual server-provided answer counts, your choices and
total voters. Missing counts are not shown as zero, and hidden results are
respected. Votes are confirmed only after exact-peer, exact-message and
matching-option readback; an uncertain result is announced, never reported
as success. Refresh to check the state. Existing votes are view-only;
changing or retracting a vote is not yet supported.

**Create poll** in the composer opens a separate native form, preserving
the ordinary message/reply draft. It creates anonymous single-choice or
multiple-choice polls with a question and two to ten distinct answers.
The button is available in eligible groups and channels with posting
rights; forum/topic creation, paid or restricted chats, and other advanced
posting modes are not supported. Telegram can still reject the operation.
If the operation cannot be verified, the dialog warns to refresh the chat
before attempting another new poll. The demo uses synthetic local polls
and does not contact Telegram.

Limitations: no open-answer editing, subscriber/country-restricted voting,
poll media, quiz creation/solution display, result voter identities,
re-voting/retraction, poll closing, or poll history export. Advanced polls
with unsupported option content are view-only when possible. Server
eligibility and readback remain authoritative. Live Telegram polling and
physical NVDA/TalkBack tests have not been performed.

Protocol references: [Telegram poll API](https://core.telegram.org/api/poll)
and the installed Teleproto 1.237.0 generated TL definitions
(`Poll`, `PollAnswer`, `MessageMediaPoll`, `messages.SendVote`,
`messages.SendMedia`).
