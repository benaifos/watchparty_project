const express = require('express');
const path = require('path');
const { createProxyMiddleware } = require('http-proxy-middleware');
const app = express();
const port = 8080;

// Proxy pour SpacetimeDB WebSocket
const wsProxy = createProxyMiddleware({
  target: 'http://localhost:3000',
  changeOrigin: true,
  ws: true,
  logLevel: 'debug'
});

// Utiliser le proxy pour les requêtes /v1
app.use('/v1', wsProxy);

// Servir les fichiers statiques depuis le dossier dist
app.use(express.static(path.join(__dirname, 'client/dist')));

// Pour les applications React (SPA), toutes les routes doivent retourner index.html
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'client/dist/index.html'));
});

const server = app.listen(port, '0.0.0.0', () => {
  console.log(`🚀 WatchP server running at http://0.0.0.0:${port}`);
  console.log(`🌍 Accessible via: http://watchparty.fr`);
  console.log(`📡 WebSocket proxy: ws://localhost:3000 → https://watchparty.fr/v1`);
});

// Gérer les WebSocket upgrades
server.on('upgrade', (request, socket, head) => {
  console.log('🔄 WebSocket upgrade:', request.url);
  if (request.url.startsWith('/v1')) {
    wsProxy.upgrade(request, socket, head);
  } else {
    socket.destroy();
  }
}); 