# Aktueller Arbeitsstand

Am 09.11.2026 wurde der neuere PHP-/Session-basierte Live-Build wiederhergestellt. GitHub enthielt noch den alten Supabase-Stand. Die vorhandene Anmeldung, Datenbank und CSRF-Prüfung bleiben erhalten.

Der ursprüngliche neuere JSX-Quellcode war weder lokal noch im Repository verfügbar. src/recovered-live.js enthält deshalb die formatierte ausführbare Live-Fassung einschließlich ihrer React-Laufzeit; src/App.jsx und src/lib.js sind ältere, vom Build nicht mehr verwendete Quellen. Änderungen an der Oberfläche erfolgen bis zur späteren Quellcode-Zusammenführung in recovered-live.js.

Build: npm run build. Die PHP-Dateien in api/ werden separat nach streamfinder/api/ veröffentlicht. Seit dem 07.12.2026 verwendet die API PDO SQLite und cURL direkt. Die produktive Datenbank liegt neben dem Streamfinder-Webverzeichnis unter .streamfinder-data/.ht.accounts.sqlite. Das Verzeichnis muss privat und für HTTP gesperrt sein. Datenbanken und Zugangsdaten gehören nicht ins Repository.

Für die einmalige Übernahme liest tools/import-legacy-sqlite.php aus der bisherigen SQLite-Datei nur die drei wp_streamfinder_-Tabellen samt Indizes und ID-Zählern. Aufruf per PHP-CLI mit Quelldatei und neuer Zieldatei als Argumenten. Das Skript überschreibt keine bestehende Zieldatei. Bei künftigen Code-Deployments die produktive Datenbank beibehalten.

Deutsche Darstellung: IMDb mit de-DE und DE-Kontext, ID-basierter Cache für sieben Tage. Originalsprache eines Films ist kein Filter. Fehlende deutsche Beschreibungen bleiben leer; falls keine lokalisierten Metadaten verfügbar sind, bleibt der bekannte Titel als Rückfall erhalten.

Standardliste: watchlist. Die bisherige Meine Watchlist wird unter Erhalt ihrer ID und Einträge umbenannt. Eigene Listen bleiben erhalten. Ohne explizite Zielauswahl wird serverseitig die Standardliste gewählt; diese kann nicht gelöscht oder umbenannt werden. Ein Film kann in mehreren Listen vorkommen; wiederholtes Speichern erzeugt keine Duplikate innerhalb derselben Liste.
