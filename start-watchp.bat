@echo off
echo ==========================================
echo       Démarrage de WatchP
echo ==========================================

echo.
echo 1. Démarrage de SpacetimeDB...
cd /d C:\Users\Administrator\Desktop\watchP\server
start "SpacetimeDB" cmd /k "spacetime start"

echo.
echo 2. Attente de 10 secondes pour SpacetimeDB...
timeout /t 10

echo.
echo 3. Publication du module...
spacetime publish vibe-multiplayer

echo.
echo 4. Démarrage du serveur web...
cd /d C:\Users\Administrator\Desktop\watchP
start "WatchP-Web" cmd /k "node server.js"

echo.
echo ==========================================
echo   WatchP est maintenant en ligne !
echo   Site web: https://watchparty.fr
echo   SpacetimeDB: wss://watchparty.fr/v1 (proxy port 3000)
echo ==========================================
pause 