# 開發與驗證

## 本機載入

需要 Chrome／Edge；manifest 設定最低 Chromium 122。Node 用於自動測試與本機預覽，建議使用 Node 22 或更新的相容版本。擴充功能本身沒有 npm runtime 相依或打包需求。

取得原始碼後，在瀏覽器擴充功能管理頁開啟開發人員模式，載入此專案根目錄。修改 manifest、背景服務或 content scripts 後，先重新載入擴充功能，再重新整理 Halo 頁面。

## 原始碼導覽

```text
manifest.json                 權限、頁面匹配與載入順序
src/
  core/                       編輯器介面、偵測、HTML 與圖片處理
  config/                     選擇器與功能定義
  background/                 MV3 背景服務
  page/                       Halo MAIN world bridges
  features/                   撰寫、閱讀、範本、聯絡人與工時
  ui/ + styles/               工具列、主題、預覽與樣式
  ultimate-mode/              可逆簡單模式與 SPA 協調
  options/ + onboarding/      設定、備份與導覽頁
  editor-window/              獨立編輯頁
assets/ + pet/                執行時圖像與寵物資源
tests/                        Node 測試與瀏覽器 fixtures
scripts/                      Manifest 檢查與品牌產生器
docs/                         架構、發佈與品牌文件
```

新增頁面模組時先選擇 `window.__HPX` 的責任層，再把 script 放入 manifest 中符合相依關係的位置。頁面原生元件 API 存取集中在 `src/page/`；背景 API 呼叫集中在 service worker，避免把金鑰傳入 MAIN world。

## 自動測試

```text
node scripts/verify-manifest.js
node --test tests/*.test.js
```

`verify-manifest.js` 檢查 MV3、所有資源引用、一般 content script 的命名空間／入口順序、MAIN bridge 群組與全網址權限。新增或刪除 manifest 引用時數量會自然變動。

Node suite 使用 `node:test`、`assert` 與 VM sandbox，涵蓋 設定匯入、編輯器偵測、簡單模式與 UI 接線。


## 預覽與瀏覽器回歸

```text
node tests/preview-server.js
```

服務只綁定 `http://127.0.0.1:4173`。首頁是工作台示範頁，預覽 storage 與正式擴充功能分開。設定頁可用 `/src/options/options.html?preview` 開啟；停止該前景程序即可關閉預覽服務。

| 路徑 | 檢查內容 |
| --- | --- |
| `/tests/workbench-browser-test.html` | 工具列、設定、選單、鍵盤焦點與操作對比 |
| `/tests/ticket-reader-browser-test.html` | 完整活動收集、HTML 清理與閱讀控制 |
| `/tests/sidebar-theme-browser-test.html` | 側欄、檢視／篩選浮層、主題、選取與對比 |
| `/tests/besties-toolbar-browser-test.html` | 聯絡人快捷工具列 |
| `/tests/glass-ui-preview.html` | 輕透主題的玻璃樣式與背景渲染；示範頁沿用 Halo 的 class 名稱，直接套用 `src/styles/glass.css` |

使用 browser-native、Playwright 或 DevTools 檢視頁面。專案環境禁止以 PowerShell 擷取畫面；測試與圖片產生流程不需要此做法。

實際 Halo 租戶的 DOM、編輯器套件或元件版本可能不同。修改 adapter、selector、bridge 或工時更新後，還需在已安裝擴充功能的 Halo 測試資料上，確認事件同步與保存邊界。單純 fixture 通過不代表所有租戶的實際保存流程都已通過。
