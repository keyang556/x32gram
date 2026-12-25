# Teepee bundled functional sound effects

Source: [Teepee by Seedy](https://github.com/seedy60/teepee), revision [8d79c6f11636d2bc4b2b82b7f6d60d6a57b1e417](https://github.com/seedy60/teepee/tree/8d79c6f11636d2bc4b2b82b7f6d60d6a57b1e417/sounds/default). The upstream README describes these ten files as the default application-event sound pack; the repository has an [MIT license](https://github.com/seedy60/teepee/blob/8d79c6f11636d2bc4b2b82b7f6d60d6a57b1e417/LICENSE) (copyright 2026 Seedy). The license is preserved in [Teepee-MIT.txt](Teepee-MIT.txt); no ownership of the recordings or upstream endorsement is claimed. No other Teepee code was copied.

x32gram transcodes the bundled WAV effects to browser-compatible MP3 at 128 kbps using FFmpeg/libmp3lame, preserving timing and the sounds themselves without composing replacements or applying gain. Files are loaded on demand; the original WAVs are available from the upstream revision.

| Source WAV | x32gram MP3 | SHA-256 of upstream WAV | SHA-256 of distributed MP3 |
| --- | --- | --- | --- |
| call_in.wav | call_in.mp3 | `4f50408d43ac1ecd7532c8b4aad8da2febfe49e5d138acfb2cc10214f7d00ea6` | `8e07e89032e1b5120c69aafdd61ea7e12988c828d32262c488dc6204bf742ebc` |
| call_out.wav | call_out.mp3 | `d949ea0cf5d35ad8120a4ef46b3fa58360e49c6a65d032ccaa4c54f23b6ec62f` | `1c818ac49db95e77a4a1744a4496d2789a86f566f9422254225e8eb46d52ddf8` |
| channel_received.wav | channel_received.mp3 | `f95163045b949682a758b2578d1704d117d96d678b0ee67716f8b8dae6e1a793` | `0baf547f67ad84a4cf7fb1a9cb9f8d1e1017c11b6daf86e3a9fe3012670f6869` |
| group_received.wav | group_received.mp3 | `5b608ac149ef446593fef87d9f737f36fe440b91569067af973fe96c74f139a6` | `760ffc58bdf5e49ff426853caf0803b4fd8ce30b8f85f1b444f6924cf9140c32` |
| received.wav | received.mp3 | `5849d8d5b02ec9ca773af11e644d3e856ec79183d59fa9802a0e20019093a7d3` | `af9d4f9e6abcc3d33cb48173a25e16ae4802cd5b50542bbd2c30c6aa187b4ca1` |
| reply_received.wav | reply_received.mp3 | `02542c4836197c6fd1ece4f69b5943d5d030254001a854559b454b7e452a3106` | `486303a47c725e2adeab005908ad6000d2878d76d22bd8a585b48be63c5f9da7` |
| reply_sent.wav | reply_sent.mp3 | `088a2f454017b75c636eea52186d28bae76861ff216cdf810207eaf23edc1c51` | `022f2a5ccc1febb44832ee3ec59c86b519f62c97ff687862774751b51f0103c4` |
| sent.wav | sent.mp3 | `c37c034ff0d44b12a1c4cb1cfb5fefc2dda947102d818e4899190e3f7710a76c` | `ce4ad95e36dfba8927719aef3e2e413b8cd2c8b7bc2e7925f92bb98690570eeb` |
| voice_start.wav | voice_start.mp3 | `898a5808f702bf01c760626f20c02f297de9a85785adc2fac44a12d267ec0eb7` | `bbd28bfe307a6bb3da2996d7067d899ec52487714d274ec937888f2ec5aad60f` |
| voice_stop.wav | voice_stop.mp3 | `de684a1e67049ac37f812d3703901ff209a7bb2491b0d417836907de59e71bf2` | `7bdaee055f9793cddeeff6b0d89e8e4ffb33d130103797c9893abb8ce67e6f57` |

The Teepee preset uses private-chat receive (also for generic new-message notification), send, group, channel, sent reply, received reply, recording start and stop, incoming call and outgoing call. Context precedence follows Teepee: group, then channel, then private reply. Recording cancellation, remote typing, call connecting, busy, end and failure have no matching bundled Teepee effects; the preset uses the existing Telegram defaults for these events (Off where no default exists). Existing preferences inherit ordinary message sounds for new context-specific events unless they are independently configured.
