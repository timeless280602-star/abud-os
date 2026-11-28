# Rollback Guide

1. Tutup ABUD OS (Emergency Stop lalu keluar).
2. Instal ulang installer 1.0.0-rc.1 lama (cadangan asli bara tidak diubah: `ABUD_SOURCE_PART01.zip`).
3. Data pengguna (pengaturan, memori, skill) kompatibel ke belakang; preferensi baru diabaikan versi lama.
4. Dari source: `git checkout 0a48d68` (baseline) di repo `SOURCE/`, atau pulihkan dari `BACKUPS/abud-os-final.bundle` (`git clone abud-os-final.bundle`).
