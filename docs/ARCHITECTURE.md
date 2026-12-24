# 架構

原生 JavaScript 的 Manifest V3 擴充功能，沒有框架、打包器或執行期相依套件。

```mermaid
flowchart LR
  Halo["Halo 頁面"]
  subgraph Extension["Halo Companion"]
    Content["隔離環境<br/>window.__HPX"]
    Bridge["MAIN world 橋接<br/>編輯器・Timesheet"]
    Options["設定頁"]
    Worker["Service Worker<br/>設定移轉"]
    Local[("storage.local")]
  end
  Halo <--> Content
  Content <-->|CustomEvent| Bridge
  Bridge <--> Halo
  Content <--> Local
  Options <--> Local
  Worker <--> Local
```

## 模組

| 路徑 | 責任 |
| --- | --- |
| `src/core/` | 命名空間與設定存取、頁面監看、編輯器讀寫、HTML 清理 |
| `src/config/` | Halo 選擇器、設定欄位與移轉規則、狀態備註 |
| `src/features/` | 範本、狀態備註、CC、Time Taken、Timesheet、閱讀視窗、Category、簡單模式 |
| `src/ui/` | 主題色、圖示、Halo 元件標記、左側選單的控制按鈕 |
| `src/page/` | MAIN world 橋接，存取 Halo 的編輯器與 React 元件 |
| `src/options/` | 設定頁與備份 |
| `src/background/service-worker.js` | 安裝與更新時移轉設定、開啟設定頁 |

## 載入順序

`manifest.json` 的順序就是模組相依順序。

1. `document_start`：命名空間、選擇器、設定、監看器、主題色、簡單模式，最後是 `src/start.js`。先套用顏色與簡單模式，避免畫面閃動。
2. `document_idle`（MAIN world）：兩個橋接。
3. `document_idle`：其餘功能，最後由 `src/content.js` 啟動。

## 監看頁面變動

整頁只有一個 `MutationObserver`（`src/core/watch.js`），只監看節點增減。功能以 `{ name, when, run }` 登記：同一批變動合併後，先用便宜的 `when()` 判斷目前頁面是否需要，需要時才執行 `run()`。Halo 有些面板只切換 class，因此點擊後會再檢查一次。

個別功能只在自己的範圍內另設觀察器：Category 視窗開啟期間觀察原生選單，Time Taken 只觀察時間欄位的屬性。

## 寫入

| 操作 | 行為 |
| --- | --- |
| 範本、狀態備註、CC、Time Taken | 修改原生欄位並送出 `input`／`change` 事件，不會按儲存或送出 |
| Timesheet | 經橋接呼叫 Halo 的 `onEventDrop` 或 `moveEvent()`，可能由 Halo 直接保存 |

## 資料

設定全部存在 `chrome.storage.local.hpx_settings`。寫入一律先讀取再合併，並依序排隊。`src/config/settings-schema.js` 的欄位清單決定哪些設定會保留；2.x 的其他設定移到 `hpx_archive_v2`，連線與金鑰直接刪除。閱讀視窗的內容只存在該視窗的記憶體。

備份檔可能包含姓名與 Email，不含工單內容。
