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
| `src/ui/` | 主題色、深色模式、圖示、Halo 元件標記、左側選單的控制按鈕 |
| `src/page/` | MAIN world 橋接，存取 Halo 的編輯器與 React 元件 |
| `src/options/` | 設定頁與備份 |
| `src/background/service-worker.js` | 安裝與更新時移轉設定、開啟設定頁 |

## 載入順序

`manifest.json` 的順序就是模組相依順序。

1. `document_start`：命名空間、選擇器、設定、監看器、主題色、深色模式、簡單模式，最後是 `src/start.js`。先套用顏色與簡單模式，避免畫面閃動。
2. `document_idle`（MAIN world）：兩個橋接。
3. `document_idle`：其餘功能，最後由 `src/content.js` 啟動。

## 監看頁面變動

整頁只有一個 `MutationObserver`（`src/core/watch.js`），只監看節點增減。功能以 `{ name, when, run }` 登記：同一批變動合併後，先用便宜的 `when()` 判斷目前頁面是否需要，需要時才執行 `run()`。Halo 有些面板只切換 class，因此點擊後會再檢查一次。

個別功能只在自己的範圍內另設觀察器：Category 視窗開啟期間觀察原生選單，Time Taken 只觀察時間欄位的屬性，深色模式只觀察自己換過主題的容器 class。

## 深色模式

Halo 的樣式表本身就有完整的 `theme-dark`。`src/ui/dark.js` 把 app 容器與對話框上的 `theme-light` 換成它，關閉時換回，不會修改 Halo 帳號的偏好設定。Halo 由程式決定顏色的部分另外處理：郵件 iframe 與編輯區整塊反轉，讓作者指定的顏色保持可讀，圖片再反轉一次還原。編輯中的那一筆會加上 Halo 的 `nocolouroverride`，避免原生深色規則蓋掉文字顏色。若 Halo 已使用原生深色主題，class、郵件與編輯區不會更動，只換下述的色階。

Halo 的深色規則把中性灰直接寫死，沒有變數可改。`src/ui/shades.js` 在樣式表載入時讀取一次含 `theme-dark` 的規則，依亮度把灰色換成帶藍的深色階，關閉時寫回原值。只處理接近無彩度的灰，有色彩的規則不動。直接改規則可保留 Halo 原本的優先順序，也不必在擴充功能裡維護一份 Halo 選擇器清單。跨來源而讀不到的樣式表會維持 Halo 的灰色。

## 寫入

| 操作 | 行為 |
| --- | --- |
| 範本、狀態備註、CC、Time Taken | 修改原生欄位並送出 `input`／`change` 事件，不會按儲存或送出 |
| Timesheet | 經橋接呼叫 Halo 的 `onEventDrop` 或 `moveEvent()`，可能由 Halo 直接保存 |

## 資料

設定全部存在 `chrome.storage.local.hpx_settings`。寫入一律先讀取再合併，並依序排隊。`src/config/settings-schema.js` 的欄位清單決定哪些設定會保留；2.x 的其他設定移到 `hpx_archive_v2`，連線與金鑰直接刪除。閱讀視窗的內容只存在該視窗的記憶體。

備份檔可能包含姓名、Email 與範本內容，不含工單內容。
