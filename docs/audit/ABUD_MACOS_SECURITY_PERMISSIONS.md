# ABUD — macOS Security & Permissions

Prinsip: least privilege, tidak pernah melewati TCC/Gatekeeper, fitur lain tetap jalan bila satu izin ditolak, dan tidak mengklaim berhasil bila izin ditolak.

## 1. Kebutuhan izin per fitur
| Izin macOS (TCC) | Dibutuhkan untuk | Status di ABUD sekarang | Wajib? | Cara cek status (API publik) | Arahkan pengguna ke |
|---|---|---|---|---|---|
| Microphone | percakapan suara, dikte | dideklarasikan (`NSMicrophoneUsageDescription`, entitlement `audio-input`) | ya, untuk suara | `systemPreferences.getMediaAccessStatus('microphone')` / `askForMediaAccess` | Privacy & Security → Microphone |
| Screen Recording | screenshot, analisis layar | dideklarasikan (`NSScreenCaptureUsageDescription`); tidak ada cek status | opsional | `getMediaAccessStatus('screen')` | Privacy & Security → Screen & System Audio Recording |
| System Audio Recording | audio lawan bicara meeting | belum ada fitur | opsional | via ScreenCaptureKit/Core Audio tap (macOS 13+/14.2+) | sama |
| Accessibility | ketik, klik, baca UI app lain | belum ada fitur | opsional | `systemPreferences.isTrustedAccessibilityClient(false)` | Privacy & Security → Accessibility |
| Automation (Apple Events) | kontrol app scriptable (Music, Finder, Notes) | entitlement + `NSAppleEventsUsageDescription`; dipakai `osascript` volume | per aplikasi | prompt saat pertama dipakai | Privacy & Security → Automation |
| Camera | fitur kamera masa depan | entitlement ada, fitur belum ada | tidak | `getMediaAccessStatus('camera')` | — (pertimbangkan hapus entitlement sampai dipakai) |
| Input Monitoring | **tidak diperlukan** (hotkey global Electron tidak membutuhkannya) | — | tidak | — | — |
| Files & Folders | akses penuh ke Desktop/Documents/Downloads/volume eksternal | belum ada penjelasan | opsional | percobaan baca + tangani `EPERM` | Privacy & Security → Files and Folders |
| Full Disk Access | **hindari**; akses penuh ABUD sengaja mengunci folder sistem | — | tidak | — | — |
| Notifications | pengingat, alarm | Electron Notification | disarankan | `Notification.isSupported()` + status OS | Notifications → ABUD OS |
| Background / Login Items | jalan di latar, mulai saat login | belum ada | opsional | `app.getLoginItemSettings()` | General → Login Items |

## 2. Permission Manager (usulan)
- Satu panel "Izin" yang menampilkan status nyata setiap izin, fitur yang bergantung, dan tombol "Buka Pengaturan" (deep link `x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture`, dll.).
- Saat izin ditolak: fitur terkait menampilkan alasan + langkah; tidak ada retry diam-diam; tidak ada klaim sukses.
- Tanpa Developer ID, izin dapat hilang setelah update (tanda tangan ad-hoc berubah). Panel harus mendeteksi ini dan menjelaskan.

## 3. Penyimpanan rahasia
`safeStorage` di macOS memakai Keychain (item "ABUD OS Safe Storage"). Key API, memori pribadi, vault kalender, konfigurasi Home terenkripsi. Ekspor konfigurasi lintas platform **tidak boleh** menyertakan key plaintext; ekspor sebaiknya hanya preferensi + data terenkripsi ulang dengan passphrase pengguna.

## 4. Entitlement & Hardened Runtime
| Entitlement | Perlu? | Catatan |
|---|---|---|
| `cs.allow-jit` | ya | V8 |
| `cs.allow-unsigned-executable-memory` | uji | sering tidak diperlukan dengan Electron modern |
| `cs.disable-library-validation` | uji | memperluas permukaan serangan; perlu hanya bila memuat helper/dylib pihak ketiga tidak bertanda tangan |
| `device.audio-input` | ya | tanpa ini mic diblokir diam-diam di hardened runtime |
| `device.camera` | belum | hapus sampai ada fitur |
| `automation.apple-events` | ya bila osascript | |
| `network.client` | ya | hanya relevan untuk App Sandbox; tidak berbahaya |

## 5. Distribusi
Notarisasi membutuhkan Apple Developer Program (berbayar) — **keputusan bara**, tidak diaktifkan oleh audit. Tanpa itu: DMG ad-hoc, Gatekeeper memperingatkan, izin TCC tidak stabil antar versi.
