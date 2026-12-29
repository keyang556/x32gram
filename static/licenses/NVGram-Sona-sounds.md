# NVGram and Sona Telegram application sound effects

Source revisions, not endorsements:

- [NVGram 2.3.0, 499caf2](https://github.com/ashu-choudhury/NVGram/blob/499caf2bd1367b1e1bd75407b9bbd8488f900541/src/nvgram/media/audio_service.py) (MIT, copyright 2026 Ashu Choudhury; [license](NVGram-MIT.txt)). The five action patterns are synthesized by `play_earcon` and `_synthesize_notes_pcm` when local MP3 overrides are absent. Only three correspond to x32gram events: successful message send, recording start, and recording discard. Send failure and delete have no matching event here.
- [Sona Telegram, 643bf4f](https://github.com/serrebidev/sona-telegram/blob/643bf4fd2e3f7b8db4574264ab09e07b25ff0eb9/sona_telegram/callsounds.py) (GPL-3.0-or-later; [license](Sona-GPL-3.0.txt)). Its five bells/telephone-tone call alerts are synthesized locally. Notification sounds are provided by the Sona sound pack or desktop theme, not bundled by Sona Telegram; no system sound theme or test media is included here.

The [regeneration script](../../scripts/generate-client-earcons.py) adapts the upstream functional cue synthesis only. WAV assets are mono 48 kHz signed 16-bit PCM. No external media is needed and no new remote calls are made. The x32gram Sona preset uses the incoming ring, outgoing ringback, connected, ended and busy alerts. Connecting is silent because Sona stops ringback while exchanging keys. NVGram uses the existing Telegram Desktop notification/ringing/hangup assets, its own three action earcons, and the original connect sound only on active transition. Unavailable events use Telegram defaults (or Off if no default exists).

## Duplicate assets

NVGram's six bundled files matched x32gram byte for byte; no second copies were added. Five are recognizable existing Telegram Desktop call effects and the sixth is the existing Desktop notification.

| NVGram filename | Existing x32gram filename | SHA-256 |
| --- | --- | --- |
| call_busy.mp3 | telegram/call_busy.mp3 | `8a0e8892c526ae1cf217942e216158394b2ed1669a300b9617d72cb6d887284c` |
| call_connect.mp3 | telegram/call_connect.mp3 | `55c2971ea069fa44e585b164993e85361a177e4835702b7fbcc184cde5ca555d` |
| call_end.mp3 | telegram/call_end.mp3 | `182d87848a26c752e263d306d77dab96550aaf15e4ee47b01baad655ef72a511` |
| call_incoming.mp3 | telegram/call_incoming.mp3 | `4947040b18cb04625bbac3d649873173dd3ec2dcf8cb5fb0bb6fde6cd94e6097` |
| call_outgoing.mp3 | telegram/call_outgoing.mp3 | `188c54ce60d9f52a9fdf5ccca5e6a0936905d4e0c9d2cc119d06595d6ad9c478` |
| msg_incoming.mp3 | telegram/notification.mp3 | `b042883d8264409fe024a8d533d26d1aef5919c1eb6b96093eb07f8c001edd85` |

## Generated cues

| File | SHA-256 |
| --- | --- |
| nvgram/sent.wav | `c681ce09825bcda46c86c32f3a907ccd17ee10f2366d0eab4a3b257114db89d6` |
| nvgram/voice_cancel.wav | `9cf5c2eeddcefb0caad769080999d23c87d9fd9e14e3a6ccd5733d73790c29e9` |
| nvgram/voice_start.wav | `fa65e0d0f240866932d1c9ab2c320f5b580de4fa20218c6b60707ba95d5e469c` |
| sona/busy.wav | `027997c3cc71fa589f7087be2c0d36bec4eabfeaa82f0c373f57bbe31e181f7e` |
| sona/calling.wav | `e0bd65074a52374a6eca393c957736039bfc82ca6669cd359896ba1bfa46f39d` |
| sona/connected.wav | `300c89e5d184be7eb1b091b17c97d4728ce4172227f512e9e51f4915eae1da62` |
| sona/ended.wav | `1387babb7a98e17bc9730051afab5b48374a3224616ef0e1597a0d9ad5366401` |
| sona/ring.wav | `7b8f2f34adcc63c228f6c5b5e7ec19f5d339a090790fb56e9d10c052909f1eaf` |
