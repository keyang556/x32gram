# Local synthetic call loopback fixture

This is not part of the production build. The fake RPC server never connects to Telegram; it exchanges the real Teleproto call objects and uses the actual x32gram signaling and WebRTC engine.

Use a separate synthetic Chromium profile launched with fake media devices and fake permission UI; **do not run the fixture against real microphones**. For a loopback-only test environment the test-only `--allow-loopback-in-peer-connection` and `--disable-features=WebRtcHideLocalIpsWithMdns` flags may be needed. They are not production configuration.

Bundle `tests/browser/call-loopback.mjs` using the repository's Webpack config with a separate temporary output directory and load it on a local HTTP origin. Call `window.testLocalCall(false)` for SCTP or `window.testLocalCall(true)` for raw encrypted signaling, from a test-initiated click. Check `connected`, `bidirectional`, `mutePreserved` and `window.localCallTracksReleased` after completion. These checks verify local RTP packets, not intelligible speech or any external Telegram interoperability.
