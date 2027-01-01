# Privacy and security

[Home](../README.md) · [User guide](USER-GUIDE.md)

This experimental alpha is not independently security-audited. Do not connect sensitive conversations. Use an isolated test account for real Telegram testing.

## Connections and credentials

- Telegram authorization, messages and file contents travel directly from the browser to Telegram over its TLS WebSockets, not to the static host. The hosting provider can still receive normal connection logs. Telegram handles its own sponsored-message view/click reporting.
- Telegram API ID/hash are application credentials, **not** an account password, OTP or session token. They may be visible in a static deployed JavaScript bundle. Never publish a password, OTP, bot token, auth key or session string. For own deployments see [API configuration](DEVELOPMENT.md#telegram-application-credentials).
- Login uses a native country selector and normalizes local/full-form phone numbers to E.164. The country defaults from browser locale. API hash and two-step verification fields have independent show-password controls that reset at login/close.
- Default session state is in RAM. Refreshing loses the local session but may leave an authorized Telegram device session. Sign out or revoke through Telegram Devices.

## Optional automatic sign-in

The unchecked-by-default native checkbox authorizes local persistence of the Telegram `StringSession` bearer credential using AES-GCM with a nonextractable Web Crypto key in IndexedDB, scoped by deployment path. Custom deployment application credentials are encrypted with the session; the hosted application's public credentials need not be duplicated. No phone, OTP or two-step verification password is stored. Restoring calls connect/checkAuthorization, not an interactive sign-in. Disabling persistence or logging out clears stored data; remote revocation is attempted on logout. If local clearing or remote logout fails, the page explicitly warns the user to clear site data and revoke the old session in Telegram Devices. Encryption protects against accidental plaintext disclosure, **not** malicious same-origin code or someone who controls the device. GitHub Pages project paths share an origin, so only opt in on a trusted device with trusted same-origin deployments. Real account restore and independent security review are not established.

Live login and automatic restore use an exclusive browser Web Lock for this deployment, including its shared remembered-account storage. Only one tab can connect from a given deployment and browser storage context; the single-account UI intentionally also blocks simultaneous different-account connections within that deployment. A second tab cannot read, erase or replace the saved session, invoke Telegram, receive account notifications or establish calls until the owner disconnects or closes. Close the other tab after finishing your work, then press Retry automatic sign-in or sign in manually. No account IDs, phone numbers, credentials, messages or draft contents enter the lock name or a cross-tab broadcast. The lock is held through disconnect; if disconnection cannot be verified, close the tab. Browsers without the atomic Web Locks API cannot connect to Telegram but can use the offline demo. This coordination is not a security boundary and does not cover other browsers, profiles, separate storage partitions, deployment paths, or older client builds that lack this guard.

## Browser notifications and permissions

Notifications are optional and off by default. They require an explicit permission request and show a generic message (no chat name/content) only while the app stays connected and open in the background, for known unmuted chats and non-silent incoming messages. A narrowly scoped service worker handles notification clicks and passes the parts of a video you play from this page to the browser's player; no caching, Push subscription, backend or closed-page message delivery. Test notification works without an account when the browser allows it. OS notification is silent; the existing Telegram and simple custom short-sound schemes remain separately configurable. Actual OS rendering and live events remain unverified.

Microphone access and recording are initiated by explicit actions and separate from notifications. Closed-page push delivery is not provided. No own ad/analytics scripts or cookies. Settings store only the selected preferences, with sign-in data only if authorized.

## Optional cloud drafts

Settings → Privacy and security → Sync Telegram cloud drafts is off by default and applies only to the current login. If enabled, ordinary text, supported formatting and exact same-chat replies are read from and saved directly to Telegram's cloud after a short debounce; drafts are never sent as messages or written to browser storage. The server can synchronize drafts to other Telegram devices. Existing nonempty drafts that differ are not overwritten automatically: choose which draft to keep. Unsupported rich/media/quote/topic drafts are not overwritten. Logout or disabling stops future requests but cannot undo a request already in progress. A fresh read precedes a write, but the API has no atomic conflict check; simultaneous changes in the final network interval may race. Closing the page before a pending synchronization completes can still lose unsynced local input. No live-account synchronization test has been performed.

## Settings backup

Settings → Data and Storage: export/import a small versioned JSON file or explicitly back up to and restore from Telegram Saved Messages. Both destinations use exactly the same v4 document, including language, layout, entry focus, per-event sounds and volume, custom shortcuts, sponsor display preference and default buffered/streamed export limits. V1/v2/v3 remain accepted, and imports only replace settings (including individual sound choices and shortcut bindings) that are present in the backup. Missing settings retain their current values. A conflicting shortcut import is rejected before any settings change. Older app versions may not recognize v4.

No credentials, session keys, chat contents, local lock configuration, browser notification or experimental call opt-ins, cloud drafts, Telegram account settings or device permissions are included. General export limits are now portable preferences; the browser's actual streaming capability still governs what is available.

Saved Messages backups retain the stable `X32GRAM_SETTINGS_V1` caption marker and a localized description. Restore searches only your own unforwarded documents with the expected filename and marker, verifies the schema and a 16 KiB bound, and displays valid backups newest first in pages of up to 20 search results. Select a dated/message-numbered entry and confirm explicitly. Malformed or unsupported files are skipped; network failures are reported and do not silently restore another backup. There are no automatic uploads/background synchronization; delete old backup messages directly in Saved Messages. Unknown valid-form sound IDs are repaired to defaults for their own event; arbitrary fields, credentials and malformed values are rejected.

## Link review and protected content

Ordinary external message links open a confirmation showing the canonical URL, domain and local warnings for mismatched text/host, HTTP, internationalized hosts and invisible/directional characters. Cancel is the initial focus. No site is fetched or checked for reputation until explicit navigation; no claim of safety, malware scanning or redirect detection. Sponsored messages use the same confirmation, except for links to Telegram's own sites; the click is reported to Telegram when the link is activated. Native browser context menu actions are unchanged. Reference: [Web K changelog](https://github.com/morethanwords/tweb/blob/master/CHANGELOG.md). Do not mirror authenticated threat intelligence feeds without redistribution permission.

Protected/disappearing content is not offered for download/copy or forwarding; restricted messages are omitted from history exports. Telegram permissions are authoritative. A copy of a chat export sent to Saved Messages may contain other people's data; this requires separate explicit confirmation.

## Privacy notices

Read local storage notices before login or under Settings → Privacy and Security. Optional sign-in, notification, microphone and backups are initiated separately rather than a combined cookie prompt. The [EDPB FAQ](https://www.edpb.europa.eu/contact/frequently-asked-questions_en) and [2026 EDPB/EDPS Digital Omnibus opinion](https://www.edpb.europa.eu/system/files/documents/2026-02/edpb_edps_jointopinion_202602_digitalomnibus_en.pdf) informed this approach; the proposal is not assumed to be enacted law. This is not a GDPR compliance certification.

## Optional local screen lock

Settings → Privacy and Security → Local screen lock. Set a passcode of 6–128 characters; the browser stores a salted PBKDF2-SHA-256 verifier (310,000 iterations), never the passcode itself. It is local to this browser, not part of the settings export. Lock immediately, on reopening the page, or after 1/5/15/60 minutes of inactivity; Never auto-lock disables only the idle timer. Unlock with the passcode, or remove it by supplying the current passcode in settings. If forgotten, clear site data and revoke any old Telegram session using Telegram’s device settings. This is a privacy screen for this page, not encryption of chat/session storage, not OS authentication, and not protection against a person with developer tools or access to your browser profile. Other already-open tabs are not automatically locked.

### Official sponsored-message account setting and local display preference

Settings → My Account → Show sponsored messages reads the actual Telegram account state and uses the official `account.toggleSponsoredMessages` method after explicit activation by an eligible Premium user. Free accounts display the checked, disabled setting. The change applies across clients, not just x32gram.

Settings → Accessibility → Sponsored message display provides a local browser preference with three choices: load and include sponsored messages in message arrow-key navigation, load separately from arrow-key navigation (default), or do not load. When set to **Do not load**, x32gram skips Telegram sponsored-message API requests across channels, bots, global peer search, and channel video playback, and allows channels to open without fetching sponsored messages (matching Teepee). The offline demo simulates the account setting without network access. See [Telegram Business documentation](https://core.telegram.org/api/business) and [Telegram API Terms](https://core.telegram.org/api/terms). Live-account verification remains pending.

## Experimental secret-chat build only

The ordinary published build does not enable secret chats. An explicit development build uses a separate password-encrypted TDLib database and separate Telegram authorization; secret contents are excluded from cloud drafts, export, backups and notifications. Browser screenshot blocking and protection from same-origin scripts/extensions cannot be guaranteed. See [the experimental security and storage design](SECRET-CHATS.md), including the independent logout requirement and outstanding security reviews.
