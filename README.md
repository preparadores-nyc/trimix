# Trimix — Generador SaaS v2.5 + Publicador Headless (Web y Android)

Plataforma independiente para generar automáticamente **3 Historias (9:16) + 1 Flyer Feed (4:5) + 1 Video Reel MP4 (1080×1920)** en estilo editorial SaaS moderno (`v2.5`) y publicarlos en segundo plano con **Playwright headless (`headless: true`, sin ventanas visibles)** en **Facebook**, **Instagram** y **TikTok**.

## Incluye
- **Backend Node.js + Playwright + FFmpeg (`src/`):**
  - Bóveda cifrada **AES-256-GCM** para credenciales de Facebook / Meta Business Suite, Instagram y TikTok.
  - Persistencia de cookies de sesión (`storageState`) y pausa interactiva ante códigos **2FA** o detección segura de **CAPTCHA** (sin evadir controles anti-bot).
  - Programador diario automático por marca y zona horaria (`America/Santiago`).
- **Página Web (`docs/`):** Panel responsive servido en `/` y listo para Railway / Vercel.
- **App Android (`mobile_flutter/`):** Proyecto Flutter nativo (`cl.trimix.app`) con workflow automático en `.github/workflows/build-android.yml` para compilar `.apk` y `.aab`.

## Ejecución local
```bash
npm install
npm test
npm start
```
Luego abre `http://localhost:3600/`.
