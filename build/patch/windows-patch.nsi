; ABUD OS patch for Windows: swaps resources\app.asar of an installed ABUD for the new one.
; Keeps the previous file as app.asar.sebelum-patch. Build: makensis -DVERSION=.. -DBUILD=.. -DASAR=.. -DOUT=.. windows-patch.nsi
Unicode true
SetCompressor /SOLID lzma
; "highest": an administrator account gets the UAC prompt, so an ABUD installed for all users in
; C:\Program Files can be written. With "user" every rename there failed with access denied, which the
; old patch reported as "File ABUD masih dipakai" even after ABUD was closed (rc.20 report).
RequestExecutionLevel highest
ManifestDPIAware true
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
!define MUI_FINISHPAGE_RUN
!define MUI_FINISHPAGE_RUN_FUNCTION OpenAbud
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
Var tries
Var admin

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

; Open ABUD as the signed-in user, never elevated, even though the patch itself ran as admin.
Function OpenAbud
  Exec '"$WINDIR\explorer.exe" "$INSTDIR\ABUD OS.exe"'
FunctionEnd

; Ends every ABUD process: by name with its whole tree, then anything still running from the
; install folder (helpers, a renamed exe, another user's session when admin).
Function CloseAbud
  nsExec::Exec 'taskkill /IM "ABUD OS.exe" /T'
  Pop $0
  Sleep 1500
  nsExec::Exec 'taskkill /IM "ABUD OS.exe" /T /F'
  Pop $0
  nsExec::Exec `powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -Command "$$d='$INSTDIR\'; Get-CimInstance Win32_Process | Where-Object { $$_.ExecutablePath -and $$_.ExecutablePath.StartsWith($$d, [StringComparison]::OrdinalIgnoreCase) } | ForEach-Object { taskkill /PID $$_.ProcessId /T /F | Out-Null }"`
  Pop $0
FunctionEnd

; Writes the names of processes still running from the install folder into the details list.
Function ListHolders
  nsExec::ExecToLog `powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -Command "$$d='$INSTDIR\'; Get-CimInstance Win32_Process | Where-Object { $$_.ExecutablePath -and $$_.ExecutablePath.StartsWith($$d, [StringComparison]::OrdinalIgnoreCase) } | ForEach-Object { 'Masih berjalan: ' + $$_.Name + ' (PID ' + $$_.ProcessId + ')' }"`
  Pop $0
FunctionEnd

Section "Patch"
  SetDetailsPrint both
  ${IfNot} ${FileExists} "$INSTDIR\resources\app.asar"
    MessageBox MB_ICONSTOP "ABUD OS tidak ditemukan di $INSTDIR." /SD IDOK
    SetErrorLevel 2
    Abort
  ${EndIf}
  StrCpy $admin 0
  UserInfo::GetAccountType
  Pop $0
  ${If} $0 == "Admin"
    StrCpy $admin 1
  ${EndIf}

  ; Can this account write to the folder at all? (all-users install in Program Files needs admin)
  ClearErrors
  FileOpen $0 "$INSTDIR\resources\abud-patch-uji.tmp" w
  ${If} ${Errors}
    MessageBox MB_ICONSTOP "Patch tidak punya izin menulis ke $INSTDIR\resources.$\r$\n$\r$\nABUD terpasang untuk semua pengguna, jadi patch perlu izin administrator. Klik kanan file patch, pilih Run as administrator, lalu klik Yes." /SD IDOK
    SetErrorLevel 5
    Abort
  ${EndIf}
  FileClose $0
  Delete "$INSTDIR\resources\abud-patch-uji.tmp"

  DetailPrint "Menutup ABUD OS dan semua prosesnya..."
  Call CloseAbud
  Sleep 1500

  ; Put the new file next to the old one first, so the swap itself is just two renames.
  SetOutPath "$INSTDIR\resources"
  Delete "app.asar.baru"
  ClearErrors
  File "/oname=app.asar.baru" "${ASAR}"
  ${If} ${Errors}
    Delete "app.asar.baru"
    MessageBox MB_ICONSTOP "Patch gagal ditulis ke $INSTDIR\resources (disk penuh atau diblokir antivirus). ABUD tidak diubah." /SD IDOK
    SetErrorLevel 4
    Abort
  ${EndIf}

  ; Wait for the lock to go (antivirus or indexer can hold the file for a few seconds after ABUD
  ; exits). Close ABUD again every 5 tries in case autostart or a tray click reopened it. ~45 s.
  StrCpy $tries 0
  ${Do}
    Delete "app.asar.sebelum-patch"
    ClearErrors
    Rename "app.asar" "app.asar.sebelum-patch"
    ${IfNot} ${Errors}
      ${ExitDo}
    ${EndIf}
    IntOp $tries $tries + 1
    ${If} $tries >= 30
      ${ExitDo}
    ${EndIf}
    IntOp $0 $tries % 5
    ${If} $0 == 0
      DetailPrint "File ABUD masih terkunci, mencoba lagi ($tries)..."
      Call CloseAbud
    ${EndIf}
    Sleep 1500
  ${Loop}

  ${If} $tries >= 30
    Call ListHolders
    ${If} $admin == 1
      MessageBox MB_YESNO|MB_ICONEXCLAMATION "File ABUD masih dikunci oleh program lain (lihat daftar di jendela patch).$\r$\n$\r$\nYes: patch dipasang otomatis saat Windows dinyalakan ulang berikutnya (versi lama tetap disimpan).$\r$\nNo: batalkan, ABUD tidak diubah." /SD IDYES IDYES reboot
      Delete "app.asar.baru"
      SetErrorLevel 3
      Abort
    reboot:
      Delete /REBOOTOK "$INSTDIR\resources\app.asar.sebelum-patch"
      Rename /REBOOTOK "$INSTDIR\resources\app.asar" "$INSTDIR\resources\app.asar.sebelum-patch"
      Rename /REBOOTOK "$INSTDIR\resources\app.asar.baru" "$INSTDIR\resources\app.asar"
      FileOpen $0 "$INSTDIR\resources\abud-patch.txt" w
      FileWrite $0 "ABUD OS ${VERSION} build ${BUILD} (dipasang saat restart berikutnya)$\r$\n"
      FileClose $0
      DetailPrint "Patch ${VERSION} akan terpasang saat Windows dinyalakan ulang."
      SetRebootFlag true
      Return
    ${EndIf}
    Delete "app.asar.baru"
    MessageBox MB_ICONSTOP "File ABUD masih dikunci oleh program lain. Nyalakan ulang Windows, jangan buka ABUD, lalu jalankan patch ini lagi." /SD IDOK
    SetErrorLevel 3
    Abort
  ${EndIf}

  ClearErrors
  Rename "app.asar.baru" "app.asar"
  ${If} ${Errors}
    Rename "app.asar.sebelum-patch" "app.asar"
    Delete "app.asar.baru"
    MessageBox MB_ICONSTOP "Patch gagal dipasang. Versi lama dikembalikan." /SD IDOK
    SetErrorLevel 4
    Abort
  ${EndIf}
  FileOpen $0 "$INSTDIR\resources\abud-patch.txt" w
  FileWrite $0 "ABUD OS ${VERSION} build ${BUILD}$\r$\nVersi sebelumnya: resources\app.asar.sebelum-patch$\r$\n"
  FileClose $0
  DetailPrint "Patch ${VERSION} (${BUILD}) terpasang."
SectionEnd
