# MedWallet PWA Offline-First (v0.3.0-pwa)

Frontend sem Flutter, usando HTML5, CSS3, JavaScript (ES Modules), IndexedDB e Service Worker — integrado com a API FastAPI.

## Executar no VS Code
1. Abra `apps/web-pwa/index.html` com **Live Server** (ou rode `python -m http.server 5500` dentro de `apps/web-pwa`).
2. Abra `http://127.0.0.1:5500`.

## Publicar no GitHub
```powershell
git add .
git commit -m "feat(v0.3.0-pwa): frontend PWA offline-first com IndexedDB, Service Worker e QR"
git push origin main
git tag -a v0.3.0-pwa -m "Release v0.3.0-pwa"
git push origin v0.3.0-pwa
```
