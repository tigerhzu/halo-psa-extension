# 狀態文字自動帶入

在擴充功能設定頁選「狀態自動帶入」，可開關功能或修改八種文字；輸入後自動儲存，下一次開啟動作生效。單一欄位留白會停用該狀態。「恢復全部預設文字」會恢復八筆文字並重新啟用。

| 狀態／動作 | 預設文字 |
| --- | --- |
| Open / Opened | 案件進入受理階段。 |
| In Progress | 案件列為處理中。 |
| Awaiting Customer Reply | 案件列為等待客戶回覆。 |
| Pending | 案件列為暫緩處理。 |
| On Hold | 案件列為暫停處理。 |
| Postponed | 案件列為延後處理。 |
| Final Check with Customer/Sales | 案件進入客戶 / 業務最終確認階段。 |
| Closed | 案件列為已結案狀態。 |

Closed 也辨識 Resolved Ticket／Resolve Ticket；Open 辨識 Reopen／Re-open。其他自訂動作不會猜測對應狀態。

只處理目前案件的新狀態動作表單：空白或純 `$SERVICESTATUSNOTE` 佔位文字可以帶入，手動文字、圖片、表格、寄信表單及歷史動作不會覆寫。重複掃描不會重複插入；手動清空也不會強制填回。此功能不自行送出表單。

設定保存在既有 `hpx_settings.statusNotes`，沿用一般備份／匯入。文字以純文字轉義後寫入，支援多行，不會當作 HTML 執行。

## 驗證

- 單元測試：八種狀態、別名、未知動作、佔位文字、手動內容與媒體保護、開關／留白、儲存延遲、切換案件、編輯器失效、接續流程等待與中止。
- 內建瀏覽器：查看正式 Halo 的新狀態表單結構與佔位文字，未點 Save。以同樣的 DOM 結構在本機測試頁驗證實作與設定持久保存。
- 本機瀏覽器頁：`node tests/preview-server.js`，開啟 `http://127.0.0.1:4173/tests/status-notes-browser-test.html`。
- 本機模擬的 Froala bridge 驗證寫入與模型同步；正式 Edge 擴充功能重新載入後的實際送出仍需使用者日常操作確認。
