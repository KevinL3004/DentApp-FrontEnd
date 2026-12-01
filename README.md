# DentApp — Web (Flutter Web)

Web para laboratorios, archivos, administración y reportes.
**Flutter 3.22.3 / Dart 3.4.4** (fijado en `pubspec.yaml` y `.fvmrc`), mismo tema y estructura que la app móvil.

## Arranque
```bash
flutter pub get
flutter run -d chrome --web-port 8080 --dart-define=API_URL=http://localhost:3000/api/v1
```
En VS Code basta con F5. El puerto 8080 coincide con `CORS_ORIGINS` del backend.

Compilar para publicar: `flutter build web --release --dart-define=API_URL=https://<tu-api>/api/v1`

## Estructura
```
lib/
  main.dart            URLs limpias y arranque
  app.dart             MaterialApp, tema, idioma es-GT
  core/                config, theme, router, network (igual que móvil)
  features/            inicio  agenda  pacientes  historia_clinica  plan_tratamiento
                       presupuestos  consentimientos  archivos  laboratorio  pagos
                       mensajeria  reportes  administracion
```
