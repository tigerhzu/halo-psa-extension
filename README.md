<div align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/assets/hero-static.svg">
    <img src="docs/assets/hero.svg" alt="Halo Companion — 更順手的 HaloPSA 工作台" width="100%">
  </picture>

  <h1>Halo Companion</h1>
  <p><strong>把撰寫、閱讀與工時操作，收進一個熟悉的工作台。</strong></p>
  <p>HaloPSA Assistant · 原生頁面整合 · 快速範本 · 本機偏好</p>

  <a href="https://github.com/tigerhzu/halo-psa-extension/releases/latest"><img alt="下載最新版本" src="https://img.shields.io/github/v/release/tigerhzu/halo-psa-extension?style=flat-square&label=Download&color=6454d8"></a>
  <img alt="Manifest V3" src="https://img.shields.io/badge/Chrome_Extension-Manifest_V3-6978ff?style=flat-square">
  <img alt="Vanilla JavaScript" src="https://img.shields.io/badge/Vanilla-JavaScript-f2ce54?style=flat-square">
  <img alt="繁體中文" src="https://img.shields.io/badge/Language-繁體中文-52b7b0?style=flat-square">

  <p><a href="#安裝與更新">開始使用</a> · <a href="docs/ARCHITECTURE.md">架構與資料流</a> · <a href="docs/TOOLKIT.md">三工具架構全景</a> · <a href="docs/DEVELOPMENT.md">開發指南</a> · <a href="docs/CHANGELOG.md">更新紀錄</a></p>
</div>

## 在 Halo 裡完成工作

Halo Companion 是 Chrome／Edge 的 Manifest V3 擴充功能。它在 HaloPSA 原生頁面上加入工具列、獨立撰寫視窗、工單閱讀器與工時快捷控制，讓常用操作更容易找到。專案也包含個人主題、快捷連結、寵物和可逆的簡單模式。

| 工作情境 | Companion 提供的協助 |
| --- | --- |
| 重複輸入 | 範本插入游標位置，聯絡人群組、預設 CC 與地址去重。 |
| 長篇筆記 | 獨立編輯視窗、格式工具、圖片與表格處理；寫回前檢查來源編輯器與內容衝突。 |
| 閱讀工單 | 完整活動歷程的唯讀快照，支援搜尋、類型篩選、排序、收合、縮放及列印。 |
| 調整工時 | Time Taken 快速加減、重設與分鐘輸入；Timesheet 可明確套用新的時間範圍。 |
| 整理工作台 | Team 顯示與排序、簡單模式、主題色、快捷入口及寵物開關。 |
| 換一台電腦 | JSON 設定匯出／匯入；還原功能與 Pet 設定，外觀統一套用橘色透明玻璃預設。 |

**操作邊界：** 範本和獨立編輯視窗套用到 Halo 草稿；工單的儲存或送出仍由使用者執行。啟用後台 **Halo API 與案件** 後，可直接開案；按下「建立案件」即送出至 Halo，詳見 [Halo 寫入 API 設定](docs/HALO-WRITE-API.md)。Time Taken 修改原生輸入欄位。Timesheet 的「套用」則會呼叫 Halo 原生更新流程，可能直接保存該筆工時，使用前請確認時間範圍。

**只想快速瀏覽列表？** 在 Halo 左下控制列按「靜閱模式」，即可立即關閉 Halo 原生畫面的主題配色、背景與特效，不需重新整理；控制列與所有工具在兩種模式下都照常運作。再按一次即恢復，後台「外觀與 Team」也可切換。

## 安裝與更新

圖解操作請見[使用者指南](docs/使用者指南.html)。

1. 將本機安裝包或 [GitHub Releases](https://github.com/tigerhzu/halo-psa-extension/releases/latest) 的 `halo-psa-extension-版本號.zip` 解壓縮到固定資料夾。
2. 在 Chrome 開啟 `chrome://extensions`，或在 Edge 開啟 `edge://extensions`，啟用「開發人員模式」。
3. 選擇「載入未封裝項目」，指定含有 `manifest.json` 的資料夾。
4. 重新整理 Halo 頁面，點擊擴充功能圖示開啟設定中心。初始導覽中的每個步驟都可以略過。

Manifest 的最低 Chromium 版本為 **122**。頁面整合範圍為 Halo 的 `halopsa.com`、`haloitsm.com`、`halocrm.com` 與 `haloservicedesk.com` 子網域。使用自訂 Halo 網域時，需要在本機調整 manifest 的頁面匹配範圍。

從 1.1.15 或更早版本升級時，先匯出設定備份，將 1.1.16 安裝包完整解壓覆蓋原安裝資料夾，在擴充功能管理頁按「重新載入」，最後重新整理 Halo。保留同一安裝資料夾與擴充功能 ID 可沿用設定。

### 從 1.1.16 開始更新

在「設定 → 版本更新」按「檢查更新」，即可查詢 GitHub 最新正式版。查詢與下載都不需要登入 GitHub。

「新版本通知」預設開啟。使用 Halo 時約每六小時查一次正式版，失敗後約一小時再試。按左下角的 × 可略過該版。關閉通知會停止背景檢查，仍可手動檢查。未發行的提交與預發行版不會通知。

有新版時，先儲存工單草稿，按「下載並驗證」，允許存取 GitHub API 與附件下載主機，再選取當初載入的安裝資料夾，授權寫入。完成後按「重新載入擴充功能」，自行重新整理 Halo 分頁。更新期間請勿關閉設定頁。若瀏覽器限制資料夾寫入、使用 Git 工作目錄或自行改過安裝檔，請改用手動更新並保留自訂內容。

## 架構一覽

```mermaid
flowchart TB
  User["使用者"] --> Halo["Halo 原生頁面與草稿"]
  subgraph Extension["Halo Companion · Manifest V3"]
    Content["隔離環境 Content Scripts\nwindow.__HPX"]
    UI["工具列・閱讀器\n設定與獨立編輯視窗"]
    Bridge["MAIN world 橋接\n原生編輯器 / Timesheet"]
    Worker["Background Service Worker\n訊息轉送・視窗 session"]
    Local[("storage.local\n偏好・金鑰・收件人")]
    Session[("storage.session\n暫時編輯內容")]
    Content <--> UI
    Content <--> Bridge
    Content <--> Worker
    UI <--> Local
    Worker <--> Local
    Worker <--> Session
  end
  Halo <--> Content
  Bridge <--> Halo
  Worker --> API["已授權的 Halo API"]
```

專案使用 **Vanilla JavaScript、HTML、CSS 與 Chrome Extension APIs**，執行時不需要前端框架或打包器。一般 content script 透過 `window.__HPX` 共用介面，manifest 中的載入順序就是模組依賴順序；背景服務則以 `importScripts()` 載入 Halo API 模組。

原生編輯器橋接辨識頁面上的 Froala、CKEditor、TinyMCE 或可用的原生控制項，Timesheet 橋接則使用 Halo 頁面上的更新入口。這些整合依賴 Halo 實際 DOM 與元件行為，需搭配 SPA 偵測與實機回歸。更多細節見 [完整架構](docs/ARCHITECTURE.md)。

## 資料存放與套用流程

設定、主題、快捷連結、收件人與 API Key 保存在該擴充功能的 `chrome.storage.local`。獨立編輯工作階段使用 `chrome.storage.session`，不把暫時的工單內容寫進本機設定備份。

設定備份包含偏好、收件人、快捷連結和 Pet 資料。Halo API 連線與憑證獨立儲存，換電腦需重新設定。匯入舊版備份時會忽略已退出使用的撰寫服務設定。

## 開發與驗證

```text
node scripts/verify-manifest.js
node --test tests/*.test.js
node tests/preview-server.js
```

預覽服務只監聽 `http://127.0.0.1:4173`，使用獨立的示範瀏覽器 API，不會寫入正式 Halo 。測試與預覽檔不放入安裝 ZIP。

1.1.10 改善啟動排程、側欄與寄信偵測、Time Taken 增量掃描及簡單模式的 DOM 處理。量測方法、修改前後結果與實機比較步驟見 [效能驗證](docs/PERFORMANCE.md)。

程式路徑、瀏覽器回歸頁、測試限制與發佈步驟分別記錄於 [開發指南](docs/DEVELOPMENT.md) 和 [發佈指南](docs/RELEASE.md)。

## Tiger 工具系列

<table>
  <tr><th>工具</th><th>專注的工作</th></tr>
  <tr><td><a href="https://github.com/tigerhzu/freedom-wiki-assistant">Wiki Studio</a></td><td>知識文件與 Wiki 操作輔助</td></tr>
  <tr><td><img src="docs/assets/logo.svg" width="24" alt="Halo Companion logo"> <strong>Halo Companion</strong></td><td>工單、撰寫與工時工作台</td></tr>
  <tr><td><a href="https://github.com/tigerhzu/clarity-clipboard">Clarity Clipboard</a></td><td>桌面剪貼簿整理與重複使用</td></tr>
</table>

此專案為獨立輔助工具。HaloPSA 與相關產品名稱屬於各自的權利人。

## 設計素材

[Logo SVG](docs/assets/logo.svg) · [Logo PNG](docs/assets/logo.png) · [動態封面](docs/assets/hero.svg) · [靜態封面](docs/assets/hero-static.svg) · [架構圖 SVG](docs/assets/architecture.svg)。原始圖形與配色資料一起收錄在 Release 的品牌素材包；首頁動畫尊重減少動態效果偏好。
