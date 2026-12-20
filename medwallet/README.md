# MedWallet Frontend Flutter (v0.3.0)

## Executar localmente
```powershell
cd apps/mobile-flutter
flutter pub get
flutter run -d chrome
```
(No emulador Android, o backend FastAPI em `localhost:8000` é acedido via `http://10.0.2.2:8000`.)

## Publicar v0.3.0 no GitHub
```powershell
git add .
git commit -m "feat(v0.3.0): frontend completo em Flutter (QR, briefing, offline sync)"
git push origin main
git tag -a v0.3.0 -m "Release v0.3.0"
git push origin v0.3.0
```
