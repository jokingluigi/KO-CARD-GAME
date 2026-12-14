// 윈도우용 게임 폴더(KO CARD GAME.exe 포함)를 만들고 아이콘·이름·버전을 넣는다. 리눅스에서도 wine 없이 동작.
// 설치 파일(setup.exe)은 이 폴더를 installer/installer.nsi 로 묶어서 만든다: npm run build:installer
import { packager } from '@electron/packager';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import * as ResEdit from 'resedit';

const root = path.resolve(import.meta.dirname, '..');
const out = path.join(root, 'out');
// 큰 크기(256·128·64)는 'KO + CARD', 작은 크기(48 이하)는 'KO'만 들어 있는 아이콘 묶음 (게임 안 도트 로고와 같은 모양)
const ico = path.join(root, 'build', 'icon-multi.ico');
const version = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8')).version;

const [dir] = await packager({
  dir: root, out, overwrite: true, platform: 'win32', arch: 'x64', asar: true, prune: true,
  name: 'KO CARD GAME', executableName: 'KO CARD GAME', appCopyright: 'KO CARD GAME', appVersion: version, buildVersion: version,
  ignore: [/^\/out($|\/)/, /^\/scripts($|\/)/, /^\/installer($|\/)/, /^\/build\/icon.*\.ico$/],
});

// exe 아이콘·파일 정보 교체(resedit: wine 없이 가능)
const exePath = path.join(dir, 'KO CARD GAME.exe');
const exe = ResEdit.NtExecutable.from(readFileSync(exePath));
const res = ResEdit.NtExecutableResource.from(exe);
const iconFile = ResEdit.Data.IconFile.from(readFileSync(ico));
ResEdit.Resource.IconGroupEntry.replaceIconsForResource(res.entries, 1, 1033, iconFile.icons.map(i => i.data));
const [vi] = ResEdit.Resource.VersionInfo.fromEntries(res.entries);
vi.setStringValues({ lang: 1033, codepage: 1200 }, { FileDescription: 'KO CARD GAME', ProductName: 'KO CARD GAME', CompanyName: 'KO CARD GAME', OriginalFilename: 'KO CARD GAME.exe', ProductVersion: version, FileVersion: version });
const [a, b, c] = version.split('.').map(Number);
vi.setFileVersion(a, b, c, 0, 1033); vi.setProductVersion(a, b, c, 0, 1033);
vi.outputToResourceEntries(res.entries);
res.outputResource(exe);
writeFileSync(exePath, Buffer.from(exe.generate()));

// 한국어·영어 외 언어 파일 삭제(용량 절약)
const { readdirSync, rmSync } = await import('node:fs');
for (const f of readdirSync(path.join(dir, 'locales'))) if (!['ko.pak', 'en-US.pak'].includes(f)) rmSync(path.join(dir, 'locales', f));
console.log('완료:', dir);
