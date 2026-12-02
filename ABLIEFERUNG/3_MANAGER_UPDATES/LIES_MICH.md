# Manager-Updates

Hier landet jede neue Manager-Version als eigener Ordner, z. B. `2.0.1\`
(enthält `manifest.json`, `manifest.sig` und `b\…`). Erzeugt wird er mit

```
cd ..\..\quelle
node tools/release.js 2.0.1 "Was neu ist"
```

Verteilen: Manager öffnen → **System → Updates → Update-Ordner wählen und
hochladen …** → diesen Ordner wählen. Alle Manager, deren Update-Quelle diese
Website ist, laden die Version beim nächsten Start, prüfen die Signatur und
aktivieren sie nach einem Neustart. Eine neue .exe ist dafür nicht nötig.
