; ABUD OS patch for Windows: swaps resources\app.asar of an installed ABUD for the new one.
; Keeps the previous file as app.asar.sebelum-patch. Build: makensis -DVERSION=.. -DBUILD=.. -DASAR=.. -DOUT=.. windows-patch.nsi
Unicode true
SetCompressor /SOLID lzma
RequestExecutionLevel user
!include "MUI2.nsh"
!include "LogicLib.nsh"

Name "ABUD OS patch ${VERSION}"
OutFile "${OUT}"
InstallDir "$LOCALAPPDATA\Programs\ABUD OS"
BrandingText "ABUD OS ${VERSION} (${BUILD})"
!define MUI_ICON "${ICON}"
!define MUI_WELCOMEPAGE_TITLE "Patch ABUD OS ${VERSION}"
!define MUI_WELCOMEPAGE_TEXT "Patch ini memperbarui ABUD OS yang sudah terpasang tanpa memasang ulang. Data, chat, memori dan pengaturanmu tidak disentuh.$\r$\n$\r$\nABUD akan ditutup sebentar selama patch dipasang."
!define MUI_DIRECTORYPAGE_TEXT_TOP "Folder tempat ABUD OS terpasang. Biasanya sudah terisi otomatis."
!define MUI_FINISHPAGE_RUN "$INSTDIR\ABUD OS.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Buka ABUD OS sekarang"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_LANGUAGE "Indonesian"

Var i
Var key
Var name
Var loc

; Find the folder from the uninstall entry electron-builder wrote (per-user first, then per-machine).
!macro FindIn ROOT
  StrCpy $i 0
  ${Do}
    EnumRegKey $key ${ROOT} "Software\Microsoft\Windows\CurrentVersion\Uninstall" $i
    ${IfThen} $key == "" ${|} ${ExitDo} ${|}
    ReadRegStr $name ${ROOT} "Software\Microsoft\Windows\CurrentVersion\Uninstall\$key" "DisplayName"
    StrCpy $name $name 7
    ${If} $name == "ABUD OS"
      ReadRegStr $loc ${ROOT} "Software\Microsoft\Windows\CurrentVersion\Uninstall\$key" "InstallLocation"
      ${If} ${FileExists} "$loc\resources\app.asar"
        StrCpy $INSTDIR $loc
        ${ExitDo}
      ${EndIf}
    ${EndIf}
    IntOp $i $i + 1
  ${Loop}
!macroend

Function .onInit
  ${IfNot} ${FileExists} "$INSTDIR\resources\app.asar"
    !insertmacro FindIn HKCU
  ${EndIf}
  ${IfNot} ${FileExists} "$INSTDIR\resources\app.asar"
    !insertmacro FindIn HKLM
  ${EndIf}
FunctionEnd

Function .onVerifyInstDir
  ${IfNot} ${FileExists} "$INSTDIR\resources\app.asar"
    Abort
  ${EndIf}
FunctionEnd

Section "Patch"
  SetDetailsPrint both
  ${IfNot} ${FileExists} "$INSTDIR\resources\app.asar"
    MessageBox MB_ICONSTOP "ABUD OS tidak ditemukan di $INSTDIR." /SD IDOK
    SetErrorLevel 2
    Abort
  ${EndIf}
  DetailPrint "Menutup ABUD OS..."
  nsExec::Exec 'taskkill /IM "ABUD OS.exe"'
  Pop $0
  Sleep 2500
  nsExec::Exec 'taskkill /IM "ABUD OS.exe" /F /T'
  Pop $0
  Sleep 1500
  SetOutPath "$INSTDIR\resources"
  Delete "app.asar.sebelum-patch"
  StrCpy $i 0
  ${Do}
    ClearErrors
    Rename "app.asar" "app.asar.sebelum-patch"
    ${IfNot} ${Errors}
      ${ExitDo}
    ${EndIf}
    IntOp $i $i + 1
    ${If} $i >= 10
      MessageBox MB_ICONSTOP "File ABUD masih dipakai. Tutup ABUD OS (juga dari ikon di pojok kanan bawah), lalu jalankan patch ini lagi." /SD IDOK
      SetErrorLevel 3
      Abort
    ${EndIf}
    Sleep 1000
  ${Loop}
  ClearErrors
  File "/oname=app.asar" "${ASAR}"
  ${If} ${Errors}
    Delete "app.asar"
    Rename "app.asar.sebelum-patch" "app.asar"
    MessageBox MB_ICONSTOP "Patch gagal ditulis ke $INSTDIR\resources. Versi lama dikembalikan. Kalau ABUD terpasang di Program Files, klik kanan patch lalu Run as administrator." /SD IDOK
    SetErrorLevel 4
    Abort
  ${EndIf}
  FileOpen $0 "$INSTDIR\resources\abud-patch.txt" w
  FileWrite $0 "ABUD OS ${VERSION} build ${BUILD}$\r$\nVersi sebelumnya: resources\app.asar.sebelum-patch$\r$\n"
  FileClose $0
  DetailPrint "Patch ${VERSION} (${BUILD}) terpasang."
SectionEnd
