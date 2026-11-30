// 윈도우용 게임 폴더(KO CARD GAME.exe 포함)를 만들고 아이콘·이름을 넣은 뒤 zip으로 묶는다. 리눅스에서도 wine 없이 동작.
import { packager } from '@electron/packager';
import { readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import pngToIco from 'png-to-ico';
import * as ResEdit from 'resedit';

const root = path.resolve(import.meta.dirname, '..');
const out = path.join(root, 'out');
const ico = path.join(root, 'build', 'icon.ico');
writeFileSync(ico, await pngToIco([path.join(root, 'build', 'icon-256.png')]));

const [dir] = await packager({
  dir: root, out, overwrite: true, platform: 'win32', arch: 'x64', asar: true, prune: true,
  name: 'KO CARD GAME', executableName: 'KO CARD GAME', appCopyright: 'KO CARD GAME',
  ignore: [/^\/out($|\/)/, /^\/scripts($|\/)/, /^\/build\/icon\.ico$/],
});

// exe 아이콘·파일 정보 교체(resedit: wine 없이 가능)
const exePath = path.join(dir, 'KO CARD GAME.exe');
const exe = ResEdit.NtExecutable.from(readFileSync(exePath));
const res = ResEdit.NtExecutableResource.from(exe);
const iconFile = ResEdit.Data.IconFile.from(readFileSync(ico));
ResEdit.Resource.IconGroupEntry.replaceIconsForResource(res.entries, 1, 1033, iconFile.icons.map(i => i.data));
const [vi] = ResEdit.Resource.VersionInfo.fromEntries(res.entries);
vi.setStringValues({ lang: 1033, codepage: 1200 }, { FileDescription: 'KO CARD GAME', ProductName: 'KO CARD GAME', CompanyName: 'KO CARD GAME', OriginalFilename: 'KO CARD GAME.exe' });
vi.outputToResourceEntries(res.entries);
res.outputResource(exe);
writeFileSync(exePath, Buffer.from(exe.generate()));

// 한국어·영어 외 언어 파일 삭제(용량 절약)
const { readdirSync, rmSync } = await import('node:fs');
for (const f of readdirSync(path.join(dir, 'locales'))) if (!['ko.pak', 'en-US.pak'].includes(f)) rmSync(path.join(dir, 'locales', f));
const zip = path.join(out, 'KO-CARD-GAME-windows.zip');
rmSync(zip, { force: true });
execFileSync('zip', ['-qr', zip, path.basename(dir)], { cwd: out });
console.log('완료:', zip);
