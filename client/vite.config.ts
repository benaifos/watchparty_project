import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          // Séparer les gros modules en chunks distincts
          'react-vendor': ['react', 'react-dom'],
          'three-vendor': ['three', '@react-three/fiber', '@react-three/drei'],
          'spacetime-vendor': ['@clockworklabs/spacetimedb-sdk'],
        },
      },
    },
    // Augmenter la limite d'avertissement pour les chunks
    chunkSizeWarningLimit: 1000,
    // Utiliser esbuild par défaut (plus rapide que terser)
    minify: 'esbuild',
  },
  // Optimisations pour le développement
  server: {
    port: 5173, // Port fixe pour WatchP - NE JAMAIS CHANGER
    strictPort: true, // Échouer si le port n'est pas disponible au lieu de changer
    hmr: {
      overlay: false, // Désactive l'overlay d'erreur pour de meilleures performances
    },
  },
})
