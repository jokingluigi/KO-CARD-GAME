; KO CARD GAME 윈도우 설치 프로그램 (NSIS)
; 만드는 법: native/desktop 에서  npm run build:installer   (리눅스에서도 makensis 로 만들 수 있다, wine 필요 없음)
; - 관리자 권한 없이 내 사용자 폴더(%LOCALAPPDATA%\Programs\KO CARD GAME)에 설치한다.
; - 바탕화면·시작 메뉴 바로가기, 윈도우 '앱 제거'에 등록, 설치 끝나면 바로 실행.
; - 게임 내용(카드·계정)은 서버에서 불러오므로, 이 설치 파일은 '게임 창'만 설치한다.

Target amd64-unicode ; 게임이 64비트 전용이라 설치 프로그램도 64비트
SetCompressor /SOLID lzma
ManifestDPIAware true

!define APP_NAME "KO CARD GAME"
!define APP_EXE "KO CARD GAME.exe"
!define APP_ID "KOCARDGAME"
!define APP_VERSION "0.9.0"
!define PUBLISHER "KO CARD GAME"
!define SRC "..\out\KO CARD GAME-win32-x64"
!define UNINST_KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APP_ID}"

Name "${APP_NAME}"
OutFile "..\out\KO-CARD-GAME-Setup-${APP_VERSION}.exe"
InstallDir "$LOCALAPPDATA\Programs\${APP_NAME}"
InstallDirRegKey HKCU "${UNINST_KEY}" "InstallLocation"
RequestExecutionLevel user
BrandingText "${APP_NAME} ${APP_VERSION}"

VIProductVersion "${APP_VERSION}.0"
VIAddVersionKey /LANG=1042 "ProductName" "${APP_NAME}"
VIAddVersionKey /LANG=1042 "FileDescription" "${APP_NAME} 설치"
VIAddVersionKey /LANG=1042 "CompanyName" "${PUBLISHER}"
VIAddVersionKey /LANG=1042 "FileVersion" "${APP_VERSION}"
VIAddVersionKey /LANG=1042 "ProductVersion" "${APP_VERSION}"
VIAddVersionKey /LANG=1042 "LegalCopyright" "${PUBLISHER}"

!include "MUI2.nsh"
!include "LogicLib.nsh"

!define MUI_ICON "..\build\icon-multi.ico"
!define MUI_UNICON "..\build\icon-multi.ico"
!define MUI_WELCOMEFINISHPAGE_BITMAP "..\build\installer-side.bmp"
!define MUI_UNWELCOMEFINISHPAGE_BITMAP "..\build\installer-side.bmp"
!define MUI_ABORTWARNING
!define MUI_ABORTWARNING_TEXT "설치를 그만둘까요?"

!define MUI_WELCOMEPAGE_TITLE "${APP_NAME} 설치"
!define MUI_WELCOMEPAGE_TEXT "KO CARD GAME을 이 컴퓨터에 설치합니다.$\r$\n$\r$\n설치가 끝나면 바탕화면과 시작 메뉴에 게임 아이콘이 생겨요.$\r$\n$\r$\n카드·계정·대전 기록은 게임 서버에 저장되므로, 웹에서 하던 계정으로 그대로 이어서 할 수 있어요.$\r$\n$\r$\n계속하려면 [다음]을 누르세요."
!define MUI_FINISHPAGE_TITLE "설치가 끝났어요"
!define MUI_FINISHPAGE_TEXT "KO CARD GAME이 설치됐어요.$\r$\n바탕화면의 아이콘으로 언제든 실행할 수 있어요."
!define MUI_FINISHPAGE_RUN "$INSTDIR\${APP_EXE}"
!define MUI_FINISHPAGE_RUN_TEXT "지금 게임 실행"

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH

!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES

!insertmacro MUI_LANGUAGE "Korean"

; 게임이 켜져 있으면 파일을 덮어쓸 수 없으니 먼저 끄도록 안내한다 (창 제목이 늘 'KO CARD GAME'으로 고정돼 있어 찾을 수 있다)
!macro CLOSE_GAME_IF_RUNNING
  retry_close:
  FindWindow $0 "Chrome_WidgetWin_1" "${APP_NAME}"
  ${If} $0 <> 0
    MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "KO CARD GAME이 켜져 있어요.$\r$\n게임을 끈 뒤 [다시 시도]를 눌러 주세요." IDRETRY retry_close
    Abort
  ${EndIf}
!macroend

Function .onInit
  !insertmacro CLOSE_GAME_IF_RUNNING
FunctionEnd

Section "Install"
  SetOutPath "$INSTDIR"
  ; 예전 버전 파일이 섞이지 않게 게임 파일 폴더를 비우고 새로 복사 (저장된 로그인·창 설정은 다른 폴더라 그대로)
  RMDir /r "$INSTDIR\locales"
  RMDir /r "$INSTDIR\resources"
  File /r "${SRC}\*.*"

  WriteUninstaller "$INSTDIR\Uninstall ${APP_NAME}.exe"

  ; 바로가기: 바탕화면, 시작 메뉴
  CreateShortcut "$DESKTOP\${APP_NAME}.lnk" "$INSTDIR\${APP_EXE}" "" "$INSTDIR\${APP_EXE}" 0
  CreateShortcut "$SMPROGRAMS\${APP_NAME}.lnk" "$INSTDIR\${APP_EXE}" "" "$INSTDIR\${APP_EXE}" 0

  ; 윈도우 '설정 > 앱'에 등록 (여기서 지울 수 있게)
  WriteRegStr HKCU "${UNINST_KEY}" "DisplayName" "${APP_NAME}"
  WriteRegStr HKCU "${UNINST_KEY}" "DisplayVersion" "${APP_VERSION}"
  WriteRegStr HKCU "${UNINST_KEY}" "Publisher" "${PUBLISHER}"
  WriteRegStr HKCU "${UNINST_KEY}" "DisplayIcon" "$INSTDIR\${APP_EXE}"
  WriteRegStr HKCU "${UNINST_KEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNINST_KEY}" "UninstallString" '"$INSTDIR\Uninstall ${APP_NAME}.exe"'
  WriteRegStr HKCU "${UNINST_KEY}" "QuietUninstallString" '"$INSTDIR\Uninstall ${APP_NAME}.exe" /S'
  WriteRegDWORD HKCU "${UNINST_KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNINST_KEY}" "NoRepair" 1
  ; 설치 크기(KB) — '앱' 목록에 표시
  WriteRegDWORD HKCU "${UNINST_KEY}" "EstimatedSize" 320000
SectionEnd

Function un.onInit
  !insertmacro CLOSE_GAME_IF_RUNNING
FunctionEnd

Section "Uninstall"
  Delete "$DESKTOP\${APP_NAME}.lnk"
  Delete "$SMPROGRAMS\${APP_NAME}.lnk"
  RMDir /r "$INSTDIR"
  DeleteRegKey HKCU "${UNINST_KEY}"
  ; 이 컴퓨터에 저장된 로그인·창 크기 같은 설정도 지울지 묻는다 (계정·카드는 서버에 있어 지워지지 않음)
  MessageBox MB_YESNO|MB_ICONQUESTION "이 컴퓨터에 저장된 로그인 상태와 화면 설정도 지울까요?$\r$\n(계정과 카드는 게임 서버에 있어서 지워지지 않아요.)" /SD IDNO IDNO keep_data
    RMDir /r "$APPDATA\${APP_NAME}"
  keep_data:
SectionEnd
