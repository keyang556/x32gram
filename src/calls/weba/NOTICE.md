# Telegram Web A call subsystem

Source adapted from [Telegram Web A](https://github.com/Ajaxy/telegram-tt), GPL-3.0, exact revision [ebbfd41d2f0836ab7667e011b20dcf4677ccf523](https://github.com/Ajaxy/telegram-tt/tree/ebbfd41d2f0836ab7667e011b20dcf4677ccf523/src/lib/calls). Original Telegram Web A contributors retain copyright; the GPL license is at the root of this project.

Original source paths: `src/lib/calls/p2p/*`, `src/lib/calls/sdp/*`, `src/lib/calls/signaling/{messageCodec,sctpAssociation,signalingChannel}.ts`, and `src/util/encoding/{buffer,crc32c}.ts`. The TypeScript files are the modifiable source, not an opaque binary.

Changes: explicit file extensions/import paths; compatibility helpers without debug logging; the equivalent tested x32gram/Web K WebCrypto packet cipher replaces the GramJS Crypto CTR dependency; existing Teleproto-validated DH code replaces Web A's callKeyExchange module. Audio is restricted to a pre-authorized user-selected microphone track without automatic recapture; camera/screen capture disabled. The upstream SDP/channel negotiation, message validation, gzip, SCTP, ICE & RTP negotiation remain intact. No UI, server, authentication, service worker, app logging or account persistence code was copied.
