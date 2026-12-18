Unicode true
!include "MUI2.nsh"
!include "LogicLib.nsh"
!include "FileFunc.nsh"

; 版本由 scripts/build-installer.ps1 通过 /DAPP_VERSION=x.y.z 传入
!ifndef APP_VERSION
  !define APP_VERSION "0.0.0"
!endif

!ifndef OUT_FILE
  !define OUT_FILE "..\artifacts\release\ShangHao-RiftKit-${APP_VERSION}-x64-setup.exe"
!endif

!define APP_NAME "上号 · 峡谷工具箱"
!define APP_EN_NAME "ShangHao RiftKit"
!define APP_ID "com.shanghao.riftkit"
!define EXE_NAME "ShangHao-RiftKit.exe"
!define HELPER_NAME "riftkit-updater.exe"
!define UNINST_KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\ShangHaoRiftKit"
!define APP_REG_KEY "Software\ShangHao-RiftKit"
!define SOURCE_EXE "..\src-tauri\target\release\shanghao-lol.exe"
!define SOURCE_HELPER "..\src-tauri\target\release\riftkit-updater.exe"

Name "${APP_NAME}"
OutFile "${OUT_FILE}"
; 每用户安装：不需要管理员权限，也不污染 Program Files
InstallDir "$LOCALAPPDATA\Programs\ShangHao-RiftKit"
InstallDirRegKey HKCU "${APP_REG_KEY}" "InstallDir"
RequestExecutionLevel user
SetCompressor /SOLID lzma
; 加大 LZMA 字典（默认 8MB）让整份程序 + 辅助进程共享同一字典，进一步压缩安装包体积
SetCompressorDictSize 64

VIProductVersion "${APP_VERSION}.0"
VIAddVersionKey "ProductName" "${APP_NAME}"
VIAddVersionKey "ProductVersion" "${APP_VERSION}"
VIAddVersionKey "FileVersion" "${APP_VERSION}"
VIAddVersionKey "CompanyName" "ShangHao Tools"
VIAddVersionKey "LegalCopyright" "ShangHao Tools"
VIAddVersionKey "FileDescription" "${APP_NAME} 安装程序"

!define MUI_ICON "..\src-tauri\icons\icon.ico"
!define MUI_UNICON "..\src-tauri\icons\icon.ico"
!define MUI_ABORTWARNING
!define MUI_FINISHPAGE_RUN "$INSTDIR\${EXE_NAME}"
!define MUI_FINISHPAGE_RUN_TEXT "启动 ${APP_NAME}"

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH

!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES

!insertmacro MUI_LANGUAGE "SimpChinese"

; 程序正在运行时，exe 会被独占锁住。用「尝试以追加方式打开」探测，
; 失败就提示用户关闭，而不是装到一半报一个看不懂的拷贝错误。
Function CheckNotRunning
  ${IfNot} ${FileExists} "$INSTDIR\${EXE_NAME}"
    Return
  ${EndIf}
  
  ClearErrors
  FileOpen $0 "$INSTDIR\${EXE_NAME}" a
  ${IfNot} ${Errors}
    FileClose $0
    Return
  ${EndIf}
  ${If} ${Silent}
    ; 静默安装（自动升级）不允许弹窗：先尝试正常关闭，再继续
    ExecWait 'taskkill /IM "${EXE_NAME}" /T'
    Sleep 800
    Return
  ${EndIf}
  MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION \
    "${APP_NAME} 正在运行。请先退出（托盘右键 → 彻底退出），再点「重试」。" \
    IDRETRY check_not_running_retry
  Abort

  check_not_running_retry:
FunctionEnd

Function .onInit
  SetShellVarContext current
  ; 旧版本可能安装到别的目录，沿用注册表里的 InstallDir，升级不搬家
  ReadRegStr $0 HKCU "${APP_REG_KEY}" "InstallDir"
  ${If} $0 != ""
    StrCpy $INSTDIR $0
  ${EndIf}
FunctionEnd

Section "MainSection" SEC01
  Call CheckNotRunning
  SetOutPath "$INSTDIR"
  SetOverwrite on

  File "/oname=${EXE_NAME}" "${SOURCE_EXE}"
  File "/oname=${HELPER_NAME}" "${SOURCE_HELPER}"

  WriteUninstaller "$INSTDIR\Uninstall.exe"

  ; 安装位置与卸载项：DisplayVersion 必须与真实程序一致，
  ; 自更新（辅助进程直接替换 exe）后由程序启动时再次同步。
  WriteRegStr HKCU "${APP_REG_KEY}" "InstallDir" "$INSTDIR"
  WriteRegStr HKCU "${APP_REG_KEY}" "ProductId" "${APP_ID}"
  WriteRegStr HKCU "${APP_REG_KEY}" "Version" "${APP_VERSION}"

  WriteRegStr HKCU "${UNINST_KEY}" "DisplayName" "${APP_NAME} (${APP_EN_NAME})"
  WriteRegStr HKCU "${UNINST_KEY}" "DisplayVersion" "${APP_VERSION}"
  WriteRegStr HKCU "${UNINST_KEY}" "DisplayIcon" "$INSTDIR\${EXE_NAME}"
  WriteRegStr HKCU "${UNINST_KEY}" "Publisher" "ShangHao Tools"
  WriteRegStr HKCU "${UNINST_KEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNINST_KEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegStr HKCU "${UNINST_KEY}" "QuietUninstallString" '"$INSTDIR\Uninstall.exe" /S'
  WriteRegDWORD HKCU "${UNINST_KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNINST_KEY}" "NoRepair" 1

  CreateDirectory "$SMPROGRAMS\${APP_NAME}"
  CreateShortCut "$SMPROGRAMS\${APP_NAME}\${APP_NAME}.lnk" "$INSTDIR\${EXE_NAME}" "" "$INSTDIR\${EXE_NAME}" 0
  CreateShortCut "$SMPROGRAMS\${APP_NAME}\卸载 ${APP_NAME}.lnk" "$INSTDIR\Uninstall.exe"
  CreateShortCut "$DESKTOP\${APP_NAME}.lnk" "$INSTDIR\${EXE_NAME}" "" "$INSTDIR\${EXE_NAME}" 0
SectionEnd

Function un.onInit
  SetShellVarContext current
FunctionEnd

Section "Uninstall"
  Delete "$DESKTOP\${APP_NAME}.lnk"
  Delete "$SMPROGRAMS\${APP_NAME}\${APP_NAME}.lnk"
  Delete "$SMPROGRAMS\${APP_NAME}\卸载 ${APP_NAME}.lnk"
  RMDir "$SMPROGRAMS\${APP_NAME}"

  Delete "$INSTDIR\${EXE_NAME}"
  Delete "$INSTDIR\${EXE_NAME}.old"
  Delete "$INSTDIR\${HELPER_NAME}"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"

  DeleteRegKey HKCU "${UNINST_KEY}"
  DeleteRegKey HKCU "${APP_REG_KEY}"
  ; 用户数据（数据库、战绩缓存、设置、配对令牌）保留在
  ; %LOCALAPPDATA%\ShangHao-LoL，重装或升级继续沿用，卸载不删除。
SectionEnd
