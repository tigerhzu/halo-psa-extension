"""Build a shareable, credential-free local release using an explicit file allowlist."""
import argparse
import hashlib
import json
import re
import shutil
import subprocess
import tempfile
import zipfile
from datetime import datetime, timezone, timedelta
from pathlib import Path

parser = argparse.ArgumentParser()
parser.add_argument('--compact', action='store_true', help='Minify staged JavaScript with Terser')
args = parser.parse_args()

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
    for folder in ('src', 'assets'):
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
    for name in ('docs/PERFORMANCE.md',):
        target = stage / name
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(ROOT / name, target)
    for pattern in ('LICENSE*', 'NOTICE*', 'COPYING*'):
        for source in ROOT.glob(pattern):
            if source.is_file():
                shutil.copy2(source, stage / source.name)

    readme = f'''# Halo Companion {version}

Chrome / Edge 的 HaloPSA 工單、撰寫與工時快捷工具。

## 安裝

1. 將 ZIP 完整解壓縮到固定資料夾；不要直接在 ZIP 內開啟檔案。
2. Chrome 開啟 chrome://extensions；Edge 開啟 edge://extensions。
3. 開啟「開發人員模式」，選「載入未封裝項目」，選取含 manifest.json 的解壓資料夾。
4. 重新整理 Halo 網頁。左側選單下方可切換簡單模式與深色模式、選擇顏色與開啟設定。範本在設定頁建立。

## 更新

1. 先儲存 Halo 草稿，並在設定頁匯出備份。
2. 把新版解壓覆蓋到同一個資料夾。
3. 在擴充功能頁按「重新載入」，再重新整理 Halo。

從 2.x 升級時，仍在使用的設定會保留；已移除功能的設定可從設定頁的「備份」下載。

## 說明

- 需要 Chromium 122 以上；支援 halopsa.com、haloitsm.com、halocrm.com、haloservicedesk.com 子網域。
- 範本、CC、狀態備註與 Time Taken 只修改草稿。Timesheet 的「套用時間調整」可能由 Halo 直接保存。
- 公司管理的瀏覽器可能限制載入未封裝項目。版本與來源 commit 請見 release-info.json。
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
    if args.compact:
        subprocess.run(['node', str(ROOT / 'scripts/compact-release.cjs'), str(stage / 'src')], check=True)
    metadata = {'compact': args.compact, 'version': version, 'builtAt': datetime.now(timezone(timedelta(hours=8))).isoformat(),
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
    (OUTPUT / (archive.name + '.sha256')).write_text(f'{digest}  {archive.name}\n', encoding='ascii', newline='\n')
    print(json.dumps({'archive': str(archive), 'bytes': archive.stat().st_size, 'files': len(files), 'sha256': digest}, ensure_ascii=False))
finally:
    # Only remove the fresh temporary staging directories proven to be under release/.
    for folder in (stage, verify):
        assert folder.parent == OUTPUT and folder.name.startswith(('stage-', 'verify-'))
        shutil.rmtree(folder)
