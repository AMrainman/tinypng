[1mdiff --git a/package.json b/package.json[m
[1mindex af809a0..bd24afa 100644[m
[1m--- a/package.json[m
[1m+++ b/package.json[m
[36m@@ -11,8 +11,10 @@[m
     "preview": "vite preview",[m
     "clean": "rimraf dist release",[m
     "lint": "tsc --noEmit",[m
[31m-    "electron:dev": "VITE_DEV_SERVER_URL=http://localhost:3000 electron .",[m
[31m-    "electron:build": "pnpm run clean && pnpm run build && electron-builder"[m
[32m+[m[32m    "dev:electron": "VITE_DEV_SERVER_URL=http://localhost:3000 electron .",[m
[32m+[m[32m    "build:electron": "pnpm run clean && pnpm run build && electron-builder",[m
[32m+[m[32m    "build:win": "pnpm run clean && pnpm run build && electron-builder --win",[m
[32m+[m[32m    "build:mac": "pnpm run clean && pnpm run build && electron-builder --mac"[m
   },[m
   "build": {[m
     "appId": "com.tinycompress.app",[m
[36m@@ -27,7 +29,17 @@[m
     ],[m
     "mac": {[m
       "category": "public.app-category.utilities",[m
[31m-      "icon": "build/icon.png"[m
[32m+[m[32m      "icon": "build/icon.png",[m
[32m+[m[32m      "target": [[m
[32m+[m[32m        {[m
[32m+[m[32m          "target": "dmg",[m
[32m+[m[32m          "arch": ["x64", "arm64"][m
[32m+[m[32m        },[m
[32m+[m[32m        {[m
[32m+[m[32m          "target": "zip",[m
[32m+[m[32m          "arch": ["x64", "arm64"][m
[32m+[m[32m        }[m
[32m+[m[32m      ][m
     },[m
     "win": {[m
       "icon": "build/icon.png"[m
[1mdiff --git a/release/win-unpacked/resources/app.asar b/release/win-unpacked/resources/app.asar[m
[1mindex ef1f4d1..ebbf991 100644[m
Binary files a/release/win-unpacked/resources/app.asar and b/release/win-unpacked/resources/app.asar differ
