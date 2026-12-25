// Functional application cues; independent assets and source notices are in static/licenses/Signal-Element-sounds.md.
export const CLIENT_SOUND_OPTIONS=Object.freeze({
 "sent": {
  "signal-desktop": "sounds/signal/whoosh.mp3",
  "signal-ios": "sounds/signal/ios_sent.mp3"
 },
 "received": {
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
  "signal-desktop": "sounds/signal/voice_start.mp3"
 },
 "voice_end": {
  "signal-desktop": "sounds/signal/voice_end.mp3"
 },
 "call_incoming": {
  "signal-desktop": "sounds/signal/ringtone.mp3",
  "element-web": "sounds/element/ring.mp3"
 },
 "call_outgoing": {
  "element-web": "sounds/element/ringback.mp3"
 },
 "call_connecting": {
  "signal-ios": "sounds/ios/voip_ringback.mp3"
 },
 "call_connected": {
  "signal-android": "sounds/signal/android_connected.mp3"
 },
 "call_busy": {
  "element-web": "sounds/element/busy.mp3"
 },
 "call_end": {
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
 "element": {
  "notification": "element-web",
  "call_incoming": "element-web",
  "call_outgoing": "element-web",
  "call_busy": "element-web"
 }
});
export const CLIENT_SOUND_LABELS=Object.freeze({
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
  "signal-ios": "Signal iOS · Classic"
 },
 "received": {
  "signal-ios": "Signal iOS · Classic"
 },
 "call_outgoing": {
  "ios": "Telegram iOS / Telegram X / Signal iOS"
 },
 "call_busy": {
  "ios": "Telegram iOS / Telegram X / Signal iOS"
 },
 "call_end": {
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
  "element-android": "element-mobile",
  "element-ios": "element-mobile",
  "element-android-fade": "element-mobile-fade",
  "element-ios-fade": "element-mobile-fade"
 },
 "call_outgoing": {
  "tgx": "ios",
  "signal-ios": "ios"
 },
 "call_busy": {
  "tgx": "ios",
  "signal-ios": "ios"
 },
 "call_end": {
  "tgx": "ios",
  "signal-ios": "ios"
 }
});
