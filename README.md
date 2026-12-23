# FuchsPlan – Web-Version

Die gemeinsame Einkaufsliste im Browser, gedacht fürs iPhone (ohne Alexa).
Gleiche Daten wie die Android-App: Anmelden mit dem App-Konto oder nur mit dem Familien-Code.

**Aufs iPhone legen:** Seite in Safari öffnen → Teilen → „Zum Home-Bildschirm“.

Hier liegt nur die Website (HTML, CSS, JavaScript, Symbole). Der Firebase-Web-Zugang in `config.js`
ist bei jeder Web-App öffentlich; geschützt sind die Daten über die Firestore-Regeln und den Familien-Code.
