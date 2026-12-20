"""Build a shareable, credential-free local release using an explicit file allowlist."""
import hashlib
import json
import re
import shutil
import subprocess
import tempfile
import zipfile
from datetime import datetime, timezone, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUTPUT = (ROOT / 'release').resolve()
OUTPUT.mkdir(exist_ok=True)
manifest = json.loads((ROOT / 'manifest.json').read_text(encoding='utf-8'))
version = manifest['version']
assert re.fullmatch(r'\d+\.\d+\.\d+', version)
archive = OUTPUT / f'halo-psa-extension-{version}.zip'
if archive.exists():
    raise SystemExit(f'Release already exists; use a new version or move it aside: {archive.name}')

stage = Path(tempfile.mkdtemp(prefix='stage-', dir=OUTPUT)).resolve()
verify = Path(tempfile.mkdtemp(prefix='verify-', dir=OUTPUT)).resolve()
try:
    allowed_extensions = {'.js', '.html', '.css', '.svg', '.png', '.webp', '.jpg', '.jpeg', '.gif', '.json', '.md'}
    for folder in ('src', 'assets', 'pet'):
        for source in sorted((ROOT / folder).rglob('*')):
            if source.is_symlink():
                raise ValueError(f'Symlinks are not packaged: {source.relative_to(ROOT)}')
            if not source.is_file():
                continue
            if source.suffix.lower() not in allowed_extensions:
                raise ValueError(f'Unexpected runtime file: {source.relative_to(ROOT)}')
            target = stage / source.relative_to(ROOT)
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(source, target)
    (stage / 'manifest.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    for name in ('docs/HALO-WRITE-API.md', 'docs/PERFORMANCE.md'):
        target = stage / name
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(ROOT / name, target)
    for pattern in ('LICENSE*', 'NOTICE*', 'COPYING*'):
        for source in ROOT.glob(pattern):
            if source.is_file():
                shutil.copy2(source, stage / source.name)

    readme = f'''# Halo Companion {version}

Chrome / Edge 的 HaloPSA 輔助擴充功能，包含 編輯範本、工單閱讀、工時工具與 Halo API 直接開案。

## 安裝

1. 將 ZIP 完整解壓縮到固定資料夾；不要直接在 ZIP 內開啟檔案。
2. Chrome 開啟 chrome://extensions；Edge 開啟 edge://extensions。
3. 開啟「開發人員模式」，選「載入未封裝項目」，選取含 manifest.json 的解壓資料夾。
4. 重新整理 Halo 網頁，點擴充功能圖示進入後台。

若更新既有安裝，先備份舊程式及設定，再把新程式解壓覆蓋到原本安裝目錄，按擴充功能的「重新載入」。請保留原安裝位置以沿用瀏覽器本機設定。

從 1.1.16 起可在「設定 → 版本更新」檢查 GitHub 正式版。查詢與下載都不需要登入 GitHub。更新前先儲存草稿，按「下載並驗證」，選取原安裝資料夾授權寫入。完成後重新載入擴充功能並手動重新整理 Halo。請勿選擇開發用的 Git 工作目錄。

## 玻璃外觀

新安裝預設：輕透、橘色 #FF7A1A、海洋背景、渲染強度 42%、透明度 45%。可在 Halo 左下角「主題色」調整；既有安裝已保存的外觀選擇會保留。
從 1.1.9 起，匯入設定備份一律套用上述預設，不採用備份檔的主題、配色、透明度與背景；其他功能與 Pet 設定照常還原。
人員卡片、案件篩選與 Category 視窗使用玻璃樣式。背景渲染需搭配 Halo 淺色主題；系統若啟用「減少透明度」，會自動改成不透明介面。

在「主題色」選取「銀光」可切換黑鈦、霧銀、夜藍，並調整閃電強度與動效。動態閃電需要瀏覽器支援 WebGL 2。

## 頁面效能

在 Halo 左下控制列按「靜閱模式」，可立即關閉 Halo 原生畫面的主題配色、背景與特效，不需重新整理；控制列與所有工具照常運作。後台「外觀與 Team」也可切換。測試條件、量測結果及實際 Halo 比較方式見 docs/PERFORMANCE.md。

## Pet 與備份

把寵物資料夾放在 pet/ 下即可使用。設定備份包含目前及自訂 Pet 的設定與圖集，換電腦後匯入備份即可還原；整份 JSON 備份上限為 10 MB。

## Halo API 設定

到後台「Halo API 與案件」：

1. 填 Resource Server URL，例如 https://company.halopsa.com/api。
2. Halo 原生金鑰選「Halo 原生 API Key（X-Halo-Api-Key）」；Access Token 選 Bearer。若公司指定 X-API-Key，選公司閘道模式並確認公司提供的 API 位址。
3. 勾選「啟用 API 開案」，按「儲存連線設定」，允許存取指定主機。
4. 按「測試連線」。測試只讀取狀態，不會修改工單。

在後台下方填寫案件資料，按「建立案件」會直接提交。若遇額外必填自訂欄位，請使用 Halo 原生表單。

完整操作與限制請看 docs/HALO-WRITE-API.md。

## 分享包說明

- 不包含使用者的 API key、瀏覽器設定備份、正式工單資料與測試資料。每位使用者需自行設定憑證。
- Halo API 憑證存於瀏覽器擴充功能的本機儲存。現有設定備份不包含 Halo 連線。
- 需要 Chromium 122 以上；預設支援 halopsa.com、haloitsm.com、halocrm.com、haloservicedesk.com 子網域。自訂網域需調整 manifest 的頁面匹配範圍。
- 這是可載入的 ZIP，不是瀏覽器商店簽署套件。公司管理的瀏覽器可能限制載入未封裝項目。
- 版本與來源 commit 請見 release-info.json。
- 本機自動測試及模擬瀏覽器流程已驗證；沒有使用真實 API key 對正式 Halo 工單執行寫入。
'''
    (stage / 'README.md').write_text(readme, encoding='utf-8')
    (stage / '安裝說明.txt').write_text(readme, encoding='utf-8-sig')
    changelog = (ROOT / 'docs/CHANGELOG.md').read_text(encoding='utf-8')
    notes = re.search(rf'^## {re.escape(version)} · [^\n]+\n.*?(?=^## |\Z)', changelog, re.M | re.S)
    if not notes:
        raise ValueError(f'Missing changelog section for {version}')
    (stage / 'RELEASE-NOTES.md').write_text(notes.group().strip() + '\n', encoding='utf-8')
    head = subprocess.check_output(['git', 'rev-parse', 'HEAD'], cwd=ROOT, text=True).strip()
    dirty = subprocess.check_output(['git', 'status', '--porcelain'], cwd=ROOT).strip()
    metadata = {'version': version, 'builtAt': datetime.now(timezone(timedelta(hours=8))).isoformat(),
                'sourceCommit': head, 'sourceIncludesWorkingTreeChanges': bool(dirty),
                'personalHostPermissionsRemoved': True,
                'files': {p.relative_to(stage).as_posix(): hashlib.sha256(p.read_bytes()).hexdigest()
                          for p in sorted(stage.rglob('*')) if p.is_file()}}
    (stage / 'release-info.json').write_text(json.dumps(metadata, indent=2) + '\n', encoding='utf-8')

    # Fail closed on private endpoint markers and common embedded credential formats.
    forbidden = [r'[a-z0-9-]+(?:\.[a-z0-9-]+)*\.ts\.net', r'[A-Z]:[\\/]Users[\\/]', r'-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY',
                 r'\bAKIA[A-Z0-9]{16}\b', r'\bsk-[a-zA-Z0-9_-]{24,}',
                 r'\beyJ[a-zA-Z0-9_-]{15,}\.[a-zA-Z0-9_-]{15,}\.[a-zA-Z0-9_-]{15,}',
                 r'''\b\w*(?:apiKey|clientSecret|access_token)\w*\s*[:=]\s*['"][A-Za-z0-9_+/=-]{24,}['"]''']
    for candidate in stage.rglob('*'):
        if candidate.is_file() and candidate.suffix.lower() in {'.js', '.html', '.css', '.svg', '.json', '.md', '.txt', '.ps1'}:
            content = candidate.read_text(encoding='utf-8-sig')
            for pattern in forbidden:
                if re.search(pattern, content, re.IGNORECASE):
                    raise ValueError(f'Private data/credential marker in {candidate.relative_to(stage)} (value not printed)')

    files = sorted(p for p in stage.rglob('*') if p.is_file())
    with zipfile.ZipFile(archive, 'x', compression=zipfile.ZIP_DEFLATED, compresslevel=9) as bundle:
        for candidate in files:
            bundle.write(candidate, candidate.relative_to(stage).as_posix())
    with zipfile.ZipFile(archive) as bundle:
        assert bundle.testzip() is None, 'ZIP CRC verification failed'
        assert 'manifest.json' in bundle.namelist()
        assert not any(Path(name).is_absolute() or '..' in Path(name).parts for name in bundle.namelist())
        bundle.extractall(verify)
    for candidate in files:
        assert candidate.read_bytes() == (verify / candidate.relative_to(stage)).read_bytes(), 'Extraction mismatch'
    # Execute the existing manifest verifier against the actual extracted package.
    (verify / 'scripts').mkdir(exist_ok=True)
    shutil.copy2(ROOT / 'scripts/verify-manifest.js', verify / 'scripts/verify-manifest.js')
    subprocess.run(['node', str(verify / 'scripts/verify-manifest.js')], cwd=verify, check=True)
    assert json.loads((verify / 'manifest.json').read_text(encoding='utf-8'))['version'] == version
    digest = hashlib.sha256(archive.read_bytes()).hexdigest()
    (OUTPUT / (archive.name + '.sha256')).write_text(f'{digest}  {archive.name}\n', encoding='ascii')
    print(json.dumps({'archive': str(archive), 'bytes': archive.stat().st_size, 'files': len(files), 'sha256': digest}, ensure_ascii=False))
finally:
    # Only remove the fresh temporary staging directories proven to be under release/.
    for folder in (stage, verify):
        assert folder.parent == OUTPUT and folder.name.startswith(('stage-', 'verify-'))
        shutil.rmtree(folder)
