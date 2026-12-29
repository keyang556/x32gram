// Functional application cues; independent assets and notices: static/licenses/{Signal-Element,NVGram-Sona}-sounds.md.
export const CLIENT_SOUND_OPTIONS=Object.freeze({
 "sent": {
  "nvgram": "sounds/nvgram/sent.wav",
  "signal-desktop": "sounds/signal/whoosh.mp3",
  "signal-ios": "sounds/signal/ios_sent.mp3"
 },
 "received": {
  "nvgram": "sounds/telegram/notification.mp3",
  "signal-desktop": "sounds/signal/pop.mp3",
  "signal-ios": "sounds/signal/ios_classic.mp3"
 },
 "notification": {
  "signal-desktop": "sounds/signal/pop.mp3",
  "signal-ios": "sounds/signal/ios_classic.mp3",
  "element-web": "sounds/element/web_message.mp3",
  "element-mobile": "sounds/element/mobile_message.mp3",
  "element-mobile-fade": "sounds/element/mobile_fade.mp3"
 },
 "voice_start": {
  "nvgram": "sounds/nvgram/voice_start.wav",
  "signal-desktop": "sounds/signal/voice_start.mp3"
 },
 "voice_end": {
  "signal-desktop": "sounds/signal/voice_end.mp3"
 },
 "voice_cancel": {"nvgram": "sounds/nvgram/voice_cancel.wav"},
 "call_incoming": {
  "sona": "sounds/sona/ring.wav",
  "signal-desktop": "sounds/signal/ringtone.mp3",
  "element-web": "sounds/element/ring.mp3"
 },
 "call_outgoing": {
  "sona": "sounds/sona/calling.wav",
  "element-web": "sounds/element/ringback.mp3"
 },
 "call_connecting": {
  "signal-ios": "sounds/ios/voip_ringback.mp3"
 },
 "call_connected": {
  "nvgram": "sounds/telegram/call_connect.mp3",
  "sona": "sounds/sona/connected.wav",
  "signal-android": "sounds/signal/android_connected.mp3"
 },
 "call_busy": {
  "sona": "sounds/sona/busy.wav",
  "element-web": "sounds/element/busy.mp3"
 },
 "call_end": {
  "sona": "sounds/sona/ended.wav",
  "signal-desktop": "sounds/signal/hangup.mp3",
  "signal-android": "sounds/signal/android_disconnected.mp3"
 }
});
export const CLIENT_SOUND_PRESETS=Object.freeze({
 "signal": {
  "sent": "signal-desktop",
  "received": "signal-desktop",
  "notification": "signal-desktop",
  "voice_start": "signal-desktop",
  "voice_end": "signal-desktop",
  "call_incoming": "signal-desktop",
  "call_outgoing": "ios",
  "call_connecting": "signal-ios",
  "call_connected": "signal-android",
  "call_busy": "ios",
  "call_end": "signal-desktop"
 },
 "nvgram": {
  "sent": "nvgram", "received": "nvgram", "notification": "desktop",
  "voice_start": "nvgram", "voice_cancel": "nvgram",
  "call_incoming": "desktop", "call_outgoing": "desktop", "call_connecting": "off",
  "call_connected": "nvgram", "call_busy": "desktop", "call_end": "desktop"
 },
 "sona": {
  "call_incoming": "sona", "call_outgoing": "sona", "call_connecting": "off",
  "call_connected": "sona", "call_busy": "sona", "call_end": "sona"
 },
 "element": {
  "notification": "element-web",
  "call_incoming": "element-web",
  "call_outgoing": "element-web",
  "call_busy": "element-web"
 }
});
export const CLIENT_SOUND_LABELS=Object.freeze({
 "nvgram": "NVGram",
 "sona": "Sona Telegram",
 "signal-desktop": "Signal Desktop",
 "signal-android": "Signal Android",
 "signal-ios": "Signal iOS",
 "element-web": "Element Web / Desktop",
 "element-mobile": "Element X Android / iOS",
 "element-mobile-fade": "Element X Android / iOS · Fade"
});
export const CLIENT_EVENT_LABELS=Object.freeze({
 "voice_start": {
  "signal-desktop": "Signal Desktop / Android"
 },
 "voice_end": {
  "signal-desktop": "Signal Desktop / Android"
 },
 "notification": {
  "desktop": "Telegram Desktop / NVGram",
  "signal-ios": "Signal iOS · Classic"
 },
 "received": {
  "nvgram": "NVGram / Telegram Desktop",
  "signal-ios": "Signal iOS · Classic"
 },
 "call_incoming": {"desktop": "Telegram Desktop / Web A / Web K / Unigram / NVGram"},
 "call_connected": {"nvgram": "NVGram (Telegram Desktop)"},
 "call_connecting": {"desktop": "Telegram Desktop / Web A / Web K"},
 "call_outgoing": {
  "desktop": "Telegram Desktop / Web A / Web K / NVGram",
  "ios": "Telegram iOS / Telegram X / Signal iOS"
 },
 "call_busy": {
  "desktop": "Telegram Desktop / Web A / Web K / NVGram",
  "ios": "Telegram iOS / Telegram X / Signal iOS"
 },
 "call_end": {
  "desktop": "Telegram Desktop / Web A / Web K / NVGram",
  "ios": "Telegram iOS / Telegram X / Signal iOS"
 }
});
export const CLIENT_EVENT_ALIASES=Object.freeze({
 "voice_start": {
  "signal-android": "signal-desktop"
 },
 "voice_end": {
  "signal-android": "signal-desktop"
 },
 "notification": {
  "nvgram": "desktop",
  "element-android": "element-mobile",
  "element-ios": "element-mobile",
  "element-android-fade": "element-mobile-fade",
  "element-ios-fade": "element-mobile-fade"
 },
 "call_incoming": {"nvgram": "desktop"},
 "call_outgoing": {
  "nvgram": "desktop",
  "tgx": "ios",
  "signal-ios": "ios"
 },
 "call_busy": {
  "nvgram": "desktop",
  "tgx": "ios",
  "signal-ios": "ios"
 },
 "call_end": {
  "nvgram": "desktop",
  "tgx": "ios",
  "signal-ios": "ios"
 }
});
