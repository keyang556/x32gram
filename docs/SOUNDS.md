# Sounds

[Home](../README.md) · [User guide](USER-GUIDE.md)

Settings → Notifications and Sounds provides **Telegram, x32, Teepee, Signal, Element, NVGram, Sona Telegram, Off**, and custom combinations. Each supported event has a native labelled selector and preview; volume and settings backups apply across profiles. Preview requires browser audio permission through user interaction but not microphone/notification permission.

## Available events and presets

There are 18 separately configurable events: sent, received, notification, reply sent, reply received, group received, channel received, typing, voice recording start, voice recording stop, voice recording cancel, incoming call, outgoing call, connecting, connected, busy, call end and call failure. Missing cues fall back to Telegram defaults (Off if no default exists). Group/channel/reply events can inherit standard message alerts rather than making extra announcements.

- **Telegram:** Android send/in-chat receive, Desktop notification and five one-to-one call cues. Other choices include compatible bundled Android/Desktop, iOS / Telegram X, Web K and Unigram effects. Android uses OS notifications/ringtones in some cases, so those are not offered as app assets.
- **x32:** author's 13 original cues (including typing, recording and call failure), synthesized as mono WAV files. Contextual events inherit standard choices; connected is Off unless selected. The assets are checked in; Python is not a deployment dependency. Author cue sources can be maintained separately.
- **Teepee:** ten upstream functional cues, MIT-licensed, converted to MP3; context precedence is group, channel, then private reply. Standard receipt also serves generic notification. Other events use Telegram defaults.
- **Signal / Element:** sixteen unique app cues added at Alpha 24. The Signal preset selects the call-connected Android cue (only on actual transition to active). Element Web/Desktop and mobile notification cues are distinct; mobile Fade is also available. Duplicate telephone tones shared by Signal iOS, Telegram iOS and Telegram X reuse one asset/option. Element call-end is excluded because third-party permission is unverified; it falls back to the Telegram cue.
- **NVGram:** three locally synthesized action cues (sent, recording start, recording cancel). All six bundled MP3s were byte-identical to existing Telegram Desktop assets; reuse the same files instead of adding duplicates. The existing connect cue plays once when the call actually becomes active.
- **Sona Telegram:** five locally synthesized call cues (incoming, outgoing, connected, ended, busy); no new message sound because the desktop supplies it. Connecting is silent, as in Sona.
- **UnigramPlus:** four individual optional source cues, typing and recording start/stop/cancel. The source recording-send effect plays at local stop, not as confirmation of actual server send. These optional cues are Off by default.

## Playback behavior

New messages respect Telegram mute/silent metadata, and alerts are throttled. Sent sounds occur only after successful send; raw history retrieval and message edits are silent. Typing is current-chat-only and rate-limited. Ringing loops in corresponding call states, connected is a one-shot after active transition, connecting/busy use their source-specific timing, and call errors do not falsely report a busy peer. If autoplay is blocked, the call panel offers explicit sound playback. All audio resources are same-origin.

## Settings compatibility

Keep source IDs, per-event deduplication aliases and migration in the central sound modules ([sounds.mjs](../src/sounds.mjs), [client-sound-packs.mjs](../src/client-sound-packs.mjs)). The legacy preset ID `minimal` maps to `x32`; older open clients can still load former URLs via a build-only compatibility copy. Prior duplicate Telegram X selections map to the same iOS assets. Unknown/unavailable choices fall back for that event only. Explicit Off and volume preferences remain. Portable settings migrate prior v1/v2/v3 backups into the shared v4 format as described in [Privacy](PRIVACY.md).

To regenerate the initially generated author cues, the existing script `python scripts/generate-cues.py` requires music21 and numpy (10.5.3 and 2.5.5 were used); pass a separate output directory to avoid overwriting the author's updated files.

## Attribution and exclusions

- [Telegram sound sources](../static/licenses/Telegram-sounds.md)
- [UnigramPlus sound sources](../static/licenses/UnigramPlus-sounds.md)
- [Teepee source revisions and MIT license](../static/licenses/Teepee-sounds.md)
- [Signal and Element sources, hashes, licenses and deduplication](../static/licenses/Signal-Element-sounds.md)
- [NVGram and Sona Telegram sources, hashes, licenses and deduplication](../static/licenses/NVGram-Sona-sounds.md)

Do not add system/user tones, test media, unrelated track/group-call audio or assets with unverified redistribution rights. Actual audio quality, speech overlap and live call/notification behavior still need real device testing.
