<div align="center">
  <img src="docs/assets/hero-static.svg" alt="Halo Companion" width="100%">
  <h1>Halo Companion</h1>
  <p><strong>HaloPSA 的工單、撰寫與工時快捷工具。</strong></p>
  <p><a href="https://github.com/tigerhzu/halo-psa-extension/releases/latest">下載最新版本</a> · <a href="docs/HaloPSA使用說明.html">使用說明</a> · <a href="docs/ARCHITECTURE.md">架構</a> · <a href="docs/DEVELOPMENT.md">開發</a> · <a href="docs/PERFORMANCE.md">效能</a> · <a href="docs/CHANGELOG.md">更新紀錄</a></p>
</div>

Chrome／Edge 的 Manifest V3 擴充功能，直接在 HaloPSA 原生頁面上加入常用操作。沒有框架、不需建置，只要求 `storage` 權限。

## 功能

| 功能 | 說明 |
| --- | --- |
| 範本 | 在設定頁建立自己的範本，編輯區上方會出現對應按鈕，按一下插入游標位置。 |
| 狀態備註 | 變更狀態時自動帶入對應文字，不覆寫已輸入的內容。文字可自訂，見[狀態備註](docs/STATUS-NOTES.md)。 |
| CC | 寄信時自動加入預設 CC；群組可整組或單人加入，重複地址會略過。 |
| Time Taken | 快速加減、歸零，或直接輸入分鐘數。 |
| Timesheet | 在同一個視窗調整多筆工時的起訖時間。 |
| 閱讀視窗 | 工單完整歷程的唯讀快照，可搜尋、篩選、排序、縮放與列印。 |
| Category | 大型分類選擇器，支援搜尋與我的最愛。 |
| 簡單模式 | 只顯示 Op Team A、B、C 與 SecOp Team A、常用動作與必要欄位，關閉後立即恢復。 |
| 介面顏色 | 用左側選單的色塊選擇，套用到 Halo 的選單、工單列表與 New Ticket。 |
| 深色模式 | 一鍵套用以 Halo 內建深色主題為基礎、重新配色的深色介面，郵件內容、編輯器與閱讀視窗一起變暗。按左側選單的「深色」切換。 |

**寫入範圍：** 範本、CC、狀態備註與 Time Taken 只修改草稿欄位，儲存或送出由使用者執行。Timesheet 的「套用時間調整」會呼叫 Halo 原生更新流程，可能直接保存。

## 安裝與更新

1. 將 `halo-psa-extension-版本號.zip` 解壓縮到固定資料夾。
2. 開啟 `chrome://extensions` 或 `edge://extensions`，啟用「開發人員模式」。
3. 選「載入未封裝項目」，指定含有 `manifest.json` 的資料夾。
4. 重新整理 Halo 頁面。按左側選單下方的「設定」，或擴充功能圖示，開啟設定頁。

更新時先匯出設定備份，把新版解壓覆蓋原資料夾，在擴充功能頁按「重新載入」，再重新整理 Halo。保留同一個資料夾即可沿用設定。3.0 起不再自動檢查更新，需要時在設定頁按「檢查新版本」。

從 2.x 升級時，仍在使用的設定會保留。已移除功能的設定會封存在本機，可從「備份」下載。

需要 Chromium 122 以上。支援 `halopsa.com`、`haloitsm.com`、`halocrm.com` 與 `haloservicedesk.com` 子網域；自訂網域需調整 `manifest.json` 的頁面匹配範圍。

## 開發

```text
node scripts/verify-manifest.js
node --test tests/*.test.js
```

此專案為獨立輔助工具。HaloPSA 與相關產品名稱屬於各自的權利人。
