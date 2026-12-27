# Release history

[Home](../README.md) · [Current user guide](USER-GUIDE.md) · [Accessibility test records](../ACCESSIBILITY.md)

Historical notes summarize changes at the time of release. Later versions may supersede earlier implementations or limits; use the current topic guides for instructions. The [previous complete alpha-24 README snapshot](https://github.com/keyang556/x32gram/blob/85fc621d3c14b9994f8857cfaeb6337dc0974941/README.md) remains available for detailed historical rationale and original links.

## Alpha 26–21

- **26:** Independent composer drafts/editing, Escape cancel, selection-based formatting and safe entity retention; optional Telegram cloud draft sync with explicit conflict choices; peer-bound text/voice uncertain-send recovery; single-tab live session ownership; read-only forum-topic browsing and topic-aware unread counts; basic poll viewing, voting and creation; official Premium sponsored-message toggle and separate accessible sponsor region. No News Feed or extra advertising.

- **25:** Native country search by name/calling code, arrow navigation in forward destination pickers and search results, configurable navigation shortcuts, optional local privacy screen lock with native auto-lock radio buttons, and reorganized documentation.

- **24:** Signal and Element sound presets, deduplicated app-specific cues, 18th configurable event (call connected). Older sound preferences retained.
- **23:** Teepee preset, 10 attributed cues plus independent contextual reply/group/channel events.
- **22:** Renamed minimal to x32, preserving old preferences and compatible asset URLs. The author subsequently extended the x32 pack to all 13 previously defined ordinary events.
- **21:** Native Save File Picker streaming export where supported, bounded buffered fallback, device-local export limits, and Unigram-style recording shortcuts.

## Alpha 20–16

- **20:** Bounded global search and new chat discovery, shared media, ten-file attachments, experimental document grouping, twenty-message batch operations, spoiler reveal, read-on-deliberate-focus and bounded event/reconnect synchronization.
- **19:** Authored RichMessage heading levels and allowlisted rendering, keyboard-origin context menu suppression only on owned rows.
- **18:** Configurable chat-entry focus and native H3 section/unread headings with H4 desktop message headings. Portable settings v3.
- **17:** Recipient-aware composer names, reply/edited state and separate quote preview.
- **16:** Quieter accessibility speech; shortcut metadata removed from controls and guidance centralized without removing keyboard functionality.

## Alpha 15–11

- **15:** Delete confirmation, applicable scope and stable post-delete focus; in-chat search; pin/unpin and bounded pinned list.
- **14:** Chat mute and mark read/unread, historical reply jump, local external-link confirmation, bounded chat history export and UnigramPlus optional sounds.
- **13:** Per-event sound configuration and migration-safe backup v2.
- **12:** One-to-one call state sounds and previews.
- **11:** Local settings import/export and optional Saved Messages backup/restore, privacy and local-storage notices.

## Alpha 10–1

- **10:** Full bounded folder membership sync, voice recording and playback, grouped settings, startup version manifest.
- **9:** Opt-in experimental one-to-one calls using Web A P2P signaling/media adaptation; live interoperability not verified.
- **8:** Selected-message desktop Tab focus, encrypted optional automatic sign-in, show-password controls, recipient picker, folder view, optional open-page browser notifications, call cryptography foundation.
- **7:** Telegram-matching terminology and chat-status flags, Saved Messages, chat operations, keyboard shortcuts and bounded transfers.
- **6:** Mobile layout and single-message activation/long-press with independent attachment actions.
- **5:** Six interface languages and optional online terminology overlay; original Telegram/x32 sounds.
- **4 / 4.1:** Native headings and separate message actions, replacing the earlier listbox; versioned static assets.
- **3:** Application credential configuration and native country selector; Unigram-informed single-message accessible names.
- **2:** Initial accessibility review and form/modal/focus/status improvements.
- **1:** Initial synthetic offline demo, chronological message navigation, paging and experimental adapter foundation.

For actual test evidence and limitations per release, see [ACCESSIBILITY.md](../ACCESSIBILITY.md). The historical alpha-24 source contains 181 passing unit tests with documented synthetic Chromium and Linux WPE WebKit checks; physical assistive technology, real Telegram account workflows and security review remain outstanding.
