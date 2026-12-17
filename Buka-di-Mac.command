#!/bin/bash
# Double-click this file on a Mac to start Ku Icon Animator.
cd "$(dirname "$0")" || exit 1
if ! python3 -c "" >/dev/null 2>&1; then
  echo ""
  echo "  Mac kamu butuh 'Command Line Developer Tools' (gratis, sekali saja)."
  echo "  Kalau muncul jendela, klik Install dan tunggu sampai selesai."
  echo "  Setelah itu, double-click file ini lagi."
  echo ""
  xcode-select --install >/dev/null 2>&1
  read -r -p "  Tekan Enter untuk menutup..."
  exit 1
fi
python3 tools/server.py
