# Streamfinder

Bei jeder Veröffentlichung von Änderungen am Streamfinder die Projektversion vor dem Produktionsbuild einmal erhöhen. Für kleine Änderungen wie eine Layoutkorrektur genügt eine Patch-Version. Die Versionsänderung zusammen mit den zugehörigen Änderungen committen.

Der Footer verwendet die Version aus `package.json`. Mit `npm version patch --no-git-tag-version` werden Paketdatei und Lockdatei gemeinsam aktualisiert. Nach dem Deployment die sichtbare Versionsnummer im Live-Footer mit der Version des veröffentlichten Commits abgleichen.
