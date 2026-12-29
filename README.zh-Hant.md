# x32gram

[English](README.md) · [開啟 x32gram](https://keyang556.github.io/x32gram/) · [回報問題](https://github.com/keyang556/x32gram/issues)

x32gram 是以鍵盤操作及無障礙為優先設計、一般使用者也能使用的實驗性 Telegram 網頁客戶端。採用原生 HTML 及持續維護的 GramJS 相容 fork [Teleproto](https://www.npmjs.com/package/teleproto)，不需要應用程式伺服器、外部 UI CDN 或分析追蹤工具。

**本專案獨立開發，並非 Telegram 官方客戶端。** 上述網址為作者維護的 x32gram 官方部署，已預先設定 Telegram 應用程式憑證。[目前版本](package.json)仍為 Alpha，尚未經過獨立資安稽核。

## 開始使用

1. 開啟 [x32gram](https://keyang556.github.io/x32gram/)，先使用離線示範。示範資料為模擬資料，不會傳送至 Telegram。
2. 使用上下方向鍵逐項導覽聊天室或逐則導覽訊息；Enter 開啟聊天室，Shift+F10 開啟操作選單。完整快捷鍵可從「鍵盤操作說明」查看。
3. 若要測試正式登入，請使用隔離的測試帳號，先閱讀[隱私和安全](docs/PRIVACY.md)。保持登入預設關閉。

## 目前功能

- 鍵盤與觸控導覽、原生訊息標題、可設定進入聊天室的焦點、完整的訊息及回覆朗讀資訊。
- 聊天室清單、資料夾、我的收藏、搜尋、聯絡人、共享媒體、回覆、編輯、置頂、刪除、轉傳及批次操作、基本投票、一般表情回應與論壇主題唯讀瀏覽。
- 有界限的檔案傳輸、聊天記錄匯出（HTML／JSON）、可暫停／繼續的語音訊息錄音，以及語音與音訊串流播放。
- 六種介面語言、可個別設定提示音、選用通知、設定備份，以及選用 Telegram 雲端草稿同步。
- 實驗性一對一語音及視訊通話（須自行啟用；尚未完成真實通話相容性驗證）。

實際 Telegram 帳號操作、實體裝置及螢幕閱讀器測試仍待驗證。

## 文件

- [使用者指南（英文）](docs/USER-GUIDE.md)：導覽、快捷鍵、聊天功能、設定、檔案及匯出。
- [隱私和安全（英文）](docs/PRIVACY.md)：登入、本機儲存、通知、連結確認、設定備份。
- [提示音（英文）](docs/SOUNDS.md)：音效方案、個別事件設定、相容性及來源授權。
- [建置、部署與貢獻（英文）](docs/DEVELOPMENT.md)：安裝、API 憑證、靜態部署、測試及設計原則。
- [無障礙檢查清單與測試紀錄（英文）](ACCESSIBILITY.md)。
- [通話實作細節（英文）](CALLS.md)。
- [版本紀錄（英文）](docs/RELEASE-HISTORY.md)。

## 參與專案

歡迎回報問題、協助翻譯、測試或提供 PR。修改 UI 前，請閱讀[開發準則](AGENTS.md)。核心原則：易用性、無障礙、跨瀏覽器相容性、純靜態部署、效能。

## 授權

[GPL-3.0](LICENSE)。第三方依賴及音效保留各自[授權與來源說明](static/licenses/)。
