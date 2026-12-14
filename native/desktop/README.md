# KO CARD GAME PC 프로그램 (윈도우)

게임 서버(`config.js`의 `GAME_URL`)를 주소창·메뉴 없는 전용 게임 창으로 띄우는 프로그램이다.
카드·계정·대전은 서버에서 불러오므로, 게임 내용을 고쳐 배포하면 설치한 사람들에게도 바로 반영된다.
이 폴더는 pnpm 작업 공간 밖이라 웹·서버 빌드에 영향을 주지 않는다.

## 설치 파일 만들기 (리눅스에서도 가능, wine 필요 없음)

```sh
cd native/desktop
npm install                 # 처음 한 번
sudo apt-get install nsis   # makensis (처음 한 번)
npm run build:installer     # → out/KO-CARD-GAME-Setup-<버전>.exe
```

- 버전은 `package.json`의 `version`과 `installer/installer.nsi`의 `APP_VERSION`을 **둘 다** 바꾼다.
- 아이콘: `build/icon-multi.ico`(256·128·64는 'KO + CARD', 48 이하는 'KO'), 창·시작 화면용 `build/icon.png`.
- 설치 화면 왼쪽 그림: `build/installer-side.bmp` (164×314).

## 설치 프로그램이 하는 일

- 관리자 권한 없이 `%LOCALAPPDATA%\Programs\KO CARD GAME`에 설치, 바탕화면·시작 메뉴 바로가기.
- 윈도우 '설정 > 앱'에 등록(여기서 제거). 제거할 때 이 컴퓨터의 로그인·창 설정까지 지울지 묻는다.
- 게임이 켜져 있으면 끄라고 안내한다(창 제목이 늘 'KO CARD GAME'으로 고정돼 있어 찾을 수 있다).

## 프로그램 동작 (main.js)

- F11·Alt+Enter 전체 화면, 창 크기·위치 기억(모니터를 빼서 화면 밖이면 가운데로), 두 번 실행 방지.
- 창이 1920×1080보다 크면 화면 전체를 그 비율만큼 확대(최대 2배).
- 어두운 제목 막대, 창 제목 고정, 켜자마자 소리 재생 허용.
- 게임 밖 링크는 웹 주소(http·https)만 PC 기본 브라우저로 연다.
- 새로고침·개발자 도구·브라우저 확대 단축키는 막는다.
- 서명(코드 서명 인증서)은 아직 없다 → 처음 실행 때 윈도우 'PC 보호' 안내가 뜬다('추가 정보 → 실행').
