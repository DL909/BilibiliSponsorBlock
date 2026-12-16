<p align="center">
  <img src="public/icons/IconSponsorBlocker256px.png" width="96" height="96" alt="空降助手 · 社群版" />
</p>

<h1 align="center">空降助手 · 社群版</h1>

<p align="center">
  觀看 B 站時自動跳過社群標記的贊助廣告、片頭片尾與三連提醒，支援倍速快轉、依 UP 主設定固定片頭片尾、一鍵復原和本機鏡像。
</p>

<p align="center">
  <a href="https://bsbc.pages.dev/ch"><img src="https://img.shields.io/badge/Chrome%20%E5%95%86%E5%BA%97-%E4%B8%80%E9%8D%B5%E5%AE%89%E8%A3%9D-215e50?style=flat-square&logo=googlechrome&logoColor=white" alt="Chrome 線上應用程式商店" /></a>
  <a href="https://bsbc.pages.dev/fx"><img src="https://img.shields.io/badge/Firefox%20AMO-%E4%B8%80%E9%8D%B5%E5%AE%89%E8%A3%9D-FF7139?style=flat-square&logo=firefoxbrowser&logoColor=white" alt="Firefox 附加元件商店" /></a>
  <a href="https://bsbc.pages.dev/ch"><img src="https://img.shields.io/badge/Microsoft%20Edge-%E4%B8%80%E9%8D%B5%E5%AE%89%E8%A3%9D-0078D7?style=flat-square&logo=microsoftedge&logoColor=white" alt="Microsoft Edge" /></a>
  <a href="https://yingluom.github.io/r/"><img src="https://img.shields.io/badge/%E9%9B%A2%E7%B7%9A%20ZIP-Chrome%20%2F%20Edge%20%2F%20Firefox-316c60?style=flat-square" alt="離線安裝包" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-GPL--3.0-486159?style=flat-square" alt="GPL-3.0" /></a>
</p>

<p align="center">
  <a href="README.md">简体中文</a> · <b>繁體中文</b> · <a href="README.en.md">English</a> · <a href="README.ja.md">日本語</a>
</p>

<p align="center">
  <a href="https://yingluom.github.io/zh-TW/">官網</a> ·
  <a href="https://bsbc.pages.dev/v">試播影片</a> ·
  <a href="https://yingluom.github.io/zh-TW/c/">社群數據</a> ·
  <a href="https://bsbc.pages.dev/s">貢獻排行</a> ·
  <a href="https://yingluom.github.io/zh-TW/n/">節點測速</a> ·
  <a href="https://yingluom.github.io/zh-TW/u/">服務狀態</a> ·
  <a href="https://bsbc.pages.dev/f">回報問題</a>
</p>

---

## 1. 安裝

| 瀏覽器 | 安裝方式 | 說明與更新 |
| --- | --- | --- |
| **Chrome** | [**加到 Chrome**][ch] | 商店自動更新；安裝後重新整理 B 站分頁即可。 |
| **Firefox** | [**加到 Firefox**][fx] | 支援桌面 140+ 與 Android 142+，商店自動更新。 |
| **Edge** | [**Chrome 商店一鍵安裝**][ch] · [Edge ZIP][release] | 桌面版 Edge 可直接從 Chrome 商店安裝；亦可至發行頁下載 `Edge-*.zip`。 |
| **離線 ZIP** | [Chrome ZIP][chrome] · [所有版本][release] | 解壓縮至固定資料夾載入；覆蓋同資料夾並按「重新載入」升級，切勿先移除。 |

商店版由瀏覽器自動更新。GitHub 發布後，商店仍需審核。手動版可在設定中選擇每天或每週檢查，也可以關閉提醒。更新時請下載與原安裝包相符的 Chrome 或 Edge ZIP。詳見[相容性說明][compat]。

> **已適配第三方用戶端**：由社群貢獻者獨立維護的 [yzhao-iop/PiliPlus](https://github.com/yzhao-iop/PiliPlus)（行動端 / Flutter）已串接社群版介面（非本倉庫官方建置）。

---

## 2. 介面與功能

> **開發分支預覽**（1.0.7.3 之後）　點選設定頁的放大鏡，輸入「離線」「測速」或「快捷鍵」。用 ↑ ↓ 選擇，按 Enter 跳轉，Esc 關閉。搜尋只在本機進行。匯入離線資料包後可查看移除的重複筆數，格式錯誤時會標示首個問題行並保留舊資料。

安裝後可開啟[試播範例影片][demo]（`0:47` 起播，約 `0:51` 自動跳至 `1:05`），或觀看[操作錄影][demo-mp4]（[本機檔案](docs/media/demo.mp4)）。

- **跳過提示列**：顯示分類、取消跳過（`Enter`）、倒數計時、讚／踩／微調與「不再顯示」，重疊片段自動堆疊。
  [![播放器跳過提示列](docs/media/skip-notice.png)](docs/media/skip-notice.png)
- **彈窗與 UP 主片頭／片尾**：檢視目前影片片段，展開「UP 片頭／片尾」可為目前 UP 主設定固定跳過的片頭、片尾秒數（僅存於本機，不上傳統計）。
  <p><img src="docs/media/popup.png" alt="擴充功能彈窗與 UP 主片頭片尾快捷設定" width="340" /></p>
- **設定頁**可依片段類型選擇自動跳過、倍速播放或手動跳過，調整進度條顏色，管理 UP 主規則、白名單和轉載綁定。
  [![擴充功能設定頁](docs/media/settings.png)](docs/media/settings.png)
- [社群資料](https://yingluom.github.io/zh-TW/c/)可查看今日與累計數據。選擇 7 天或 14 天，按「匯出每日資料 CSV」即可儲存每天的提交片段、提交者、跳過次數與節省分鐘。未收集的日期會留空。
- [服務狀態](https://yingluom.github.io/zh-TW/u/)分開顯示本機網路與最近 48 次伺服器自檢。[測速頁][speedtest]勾選本機鏡像後才會連線到預設的本機連接埠。
  [![專案官網](docs/media/website.png)](docs/media/website.png)

---

## 3. 節點測速與本機鏡像

- 在「設定 → 實驗功能 → 快取管理」匯入[匿名快照][archive]（389,978 筆）。斷線或受到流量限制時會自動使用。線上查詢確認沒有片段時，以線上結果為準。
- **節點測速與批次匯入**：於[測速頁][speedtest]實測延遲，或在「設定 → 其他 → 伺服器節點」貼上多行網址 / `.json` 清單批次匯入並一鍵切換。
- **本機 / NAS 唯讀鏡像**：下載[匿名標註快照][archive]並於專案根目錄執行 `python scripts/local_mirror.py "public-skip-segments-2026-12-12.zip"`；區網共用加上 `--host 0.0.0.0 --port 8765`，於首選伺服器填入 `http://<區網IP>:8765/readonly`。詳見[本機鏡像說明][mirror]。

---

## 4. 常見問題與隱私

- **Firefox 提交失敗**。遇到 403 時請先在彈出視窗啟用社群貢獻。舊版授權後仍可能誤報 502，請更新至 1.0.7.3 或更新版本，再重新整理影片頁面。
- **請勿分享設定備份**。備份可能包含社群身分和本機暱稱。若要分享片段，請使用匿名資料包。
- **覆蓋 ZIP 後版本號沒變？** 開啟 `chrome://extensions` 或 `edge://extensions`，在「詳細資訊」核對載入資料夾。覆蓋包含 `manifest.json` 的那一層，按「重新載入」，再重新整理已開啟的 B 站分頁。
- **換裝置後提交數變成 0？** 先保留仍可顯示貢獻的擴充功能。1.0.6 的主設定檔不含社群身分，請在原裝置匯出「其他資料」的 `OtherData` 檔案。從 1.0.7 開始，也能在保有原身分的裝置重新匯出主設定檔。先備份目標裝置，再到對應欄位匯入。
- **隱私說明**：查詢僅傳送 BV 號與分 P；本機 UP 主規則與斷線 1 小時分 P 快取皆不上傳；跳過回報僅傳送片段編號且可於設定關閉。詳見[隱私說明][privacy]。

### 只移轉社群身分或跳過紀錄

目前原始碼新增「設定 → 備份／復原 → 跨裝置移轉」。若安裝的版本尚無此功能，請依照上方步驟操作。

1. 在原裝置選擇「匯出社群身分」。在目標裝置先備份自己的身分，再點「檢查備份檔案」。也能直接檢查舊版的 `OtherData` 或 `Config` 檔案。檢查只在本機進行。
2. 確認兩端使用同一社群伺服器，比對檔案與原裝置的身分核對碼，再點「僅還原社群身分」。重新整理後，提交數、幫助他人跳過次數與節省時間來自同一份伺服器紀錄。不同身分的貢獻不會合併。
3. 自己的跳過次數來自瀏覽器紀錄。需要時從主設定檔選擇「僅還原跳過紀錄」，確認數值後覆寫，不會累加。專用身分檔案不含這項紀錄。

若只剩不含社群身分的備份，暱稱、核對碼與舊版使用者 ID 都無法找回原貢獻。請勿在 Issue 公開備份檔案或其中的內容。

---

## 5. 建置與致謝

需 **Node.js 20+**（鏡像單測需 Python 3）：

```sh
npm ci && npm run build:chrome && npm test
```

基於 [hanydd/BilibiliSponsorBlock](https://github.com/hanydd/BilibiliSponsorBlock) 與 [SponsorBlock](https://github.com/ajayyy/SponsorBlock) 開發，由獨立社群維護。
[GPL-3.0](LICENSE) · [後端授權](worker/LICENSE) · [資料授權](https://bsbc.pages.dev/l) · [維護清單](ROADMAP.md) · [相容性](COMPATIBILITY.md)

[ch]: https://bsbc.pages.dev/ch
[fx]: https://bsbc.pages.dev/fx
[release]: https://github.com/yingluom/BilibiliSponsorBlock/releases
[chrome]: https://yingluom.github.io/d/
[demo]: https://bsbc.pages.dev/v
[demo-mp4]: https://yingluom.github.io/demo.mp4
[speedtest]: https://yingluom.github.io/zh-TW/n/
[archive]: https://github.com/yingluom/BilibiliSponsorBlock/releases/tag/data-2026-12-12
[mirror]: https://bsbc.pages.dev/m
[compat]: https://bsbc.pages.dev/k
[privacy]: https://yingluom.github.io/zh-TW/privacy/
