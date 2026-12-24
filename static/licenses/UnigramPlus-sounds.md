# Independent UnigramPlus sound assets

Four unchanged functional feedback effects by the UnigramPlus project (Kostya Gladkiy), bundled as standalone data, not relicensed under x32gram GPL-3.0. Upstream build metadata declares GPL 2. See UnigramPlus-GPL-2.0.txt and [buildVars.py](https://github.com/Kostya-Gladkiy/UnigramPlus/blob/d9d6db1888503c8f0f6431837ba0857f1bcc75b5/buildVars.py). All four Git blob IDs were verified against the upstream pinned commit and match the local authorized source snapshot. No add-on implementation code is copied.

| Local source basename | Upstream Git blob |
| --- | --- |
| Typing.wav | 1de7ff8fb9daeb5edcff747ff17ad09269addfa2 |
| start_recording_voice_message.wav | 5ea572b96de24f08be806eead8ae9e34bf6e0012 |
| send_voice_message.wav | 81590130adf07ab694bf7f63fdc787c36db8ab8c |
| cancel_voice_message_recording.wav | ac005e6f47aa737949152ab0d84e9c15f4f7dff5 |

[Source directory](https://github.com/Kostya-Gladkiy/UnigramPlus/tree/d9d6db1888503c8f0f6431837ba0857f1bcc75b5/addon/appModules/media).
The original add-on plays Typing.wav for remote chat activity, its send recording cue on the second recording-button press, and separate start/cancel cues. x32gram uses the unchanged send recording cue for stopping capture (not claiming a server send), because x32gram has independent preview/send steps. Normal send feedback still acknowledges actual sending. New options are off by default.
