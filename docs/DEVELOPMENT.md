# 開發

在瀏覽器擴充功能頁載入專案根目錄。修改後先重新載入擴充功能，再重新整理 Halo。Halo 專用選擇器集中在 `src/config/selectors.js`。新增模組時，依相依關係放進 `manifest.json`。

## 測試

需要 Node 22 以上，以及已安裝的 Chrome 或 Edge。

```text
node scripts/verify-manifest.js
node --test tests/*.test.js
```

| 檔案 | 內容 |
| --- | --- |
| `settings-schema.test.js` | 設定移轉、封存與備份驗證 |
| `status-notes.test.js` | 狀態備註的判斷與寫入保護 |
| `lean.test.js` | 精簡後的結構限制 |
| `browser.test.js` | 在無介面瀏覽器執行下列頁面 |
| `time-taken-browser-test.html` | Time Taken 操作與版面 |
| `tools-browser-test.html` | 範本、CC、Timesheet、Category、閱讀視窗 |
| `simple-mode-browser-test.html` | 簡單模式與主題色 |
| `dark-mode-browser-test.html` | 深色模式的套用、還原與對比 |
| `options-browser-test.html` | 設定頁 |

測試頁使用模擬的 Halo 結構。修改選擇器或橋接後，仍需在實際 Halo 的測試資料上確認。效能比較見[效能](PERFORMANCE.md)。
