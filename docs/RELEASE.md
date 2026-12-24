# 發佈

1. 更新 `manifest.json` 版本，並在 `docs/CHANGELOG.md` 加入同版號段落。
2. 執行 `node scripts/verify-manifest.js` 與 `node --test tests/*.test.js`。
3. 提交後執行 `python scripts/build-release.py`。

腳本會在 `release/` 產生 `halo-psa-extension-版本號.zip` 與 SHA-256 檔，並解壓驗證。已存在的版本不會被覆蓋。安裝包只收錄 `manifest.json`、`src/`、`assets/`、安裝說明、更新摘要與效能文件；發現疑似金鑰或私人路徑時會停止。若工作目錄有未提交的修改，`release-info.json` 會標記。

1.1.16 至 2.x 的內建更新器會讀取 GitHub 最新正式版。要讓舊版直接更新，請使用標籤 `v版本號`，並上傳此腳本產生的 ZIP，不要重新壓縮。

`python scripts/build-release.py --compact` 會另外用 Terser 壓縮程式碼，需先讓 Node 能載入 `terser`。
