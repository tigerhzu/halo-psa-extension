# Halo Companion

在 HaloPSA 頁面上加入常用工具的 Chrome／Edge 擴充功能。

[下載最新版本](https://github.com/tigerhzu/halo-psa-extension/releases/latest)，操作方式見[使用說明](docs/HaloPSA使用說明.html)，各版差異見[更新紀錄](docs/CHANGELOG.md)。

## 功能

- 範本：在設定頁建立，編輯區上方會出現按鈕，按一下插入游標位置。
- 狀態備註：變更狀態時帶入對應文字，不會蓋掉已輸入的內容。文字可以改，見[狀態備註](docs/STATUS-NOTES.md)。
- CC：寄信時加入預設收件人，也可以整組或單人加入。重複的地址會略過。
- Time Taken：加減時間、重設，或直接輸入分鐘數。
- Timesheet：在同一個視窗調整多筆工時的起訖時間。
- 閱讀視窗：另開視窗看完整工單歷程，可搜尋、篩選、排序和列印。
- Category：放大的分類選擇器，可搜尋和加入最愛。
- 簡單模式：只留下 Op Team A、B、C 與 SecOp Team A、常用動作和必要欄位。
- 顏色與深色模式：用 Halo 左側選單下方的按鈕切換。

範本、CC、狀態備註和 Time Taken 只會改草稿，仍要自己按儲存或送出。Timesheet 的「套用時間調整」可能會由 Halo 直接保存。

## 安裝

1. 把 `halo-psa-extension-版本號.zip` 解壓縮到固定資料夾。
2. 開啟 `chrome://extensions` 或 `edge://extensions`，啟用「開發人員模式」。
3. 選「載入未封裝項目」，指定含有 `manifest.json` 的資料夾。
4. 重新整理 Halo 頁面。

需要 Chrome 或 Edge 122 以上。支援 `halopsa.com`、`haloitsm.com`、`halocrm.com` 和 `haloservicedesk.com` 的子網域，自訂網域要自行修改 `manifest.json`。

## 更新

1. 在設定頁匯出備份。
2. 把新版解壓縮，覆蓋原本的資料夾。
3. 在擴充功能頁按「重新載入」，再重新整理 Halo。

擴充功能不會自動檢查更新，可以在設定頁按「檢查新版本」。從 2.x 升級時，還在使用的設定會保留，其他設定可以從設定頁的「備份」下載。

## 開發

```text
node scripts/verify-manifest.js
node --test tests/*.test.js
```

其他說明：[架構](docs/ARCHITECTURE.md)、[開發](docs/DEVELOPMENT.md)、[效能](docs/PERFORMANCE.md)。

本專案是獨立的輔助工具，HaloPSA 與相關產品名稱屬於各自的權利人。
