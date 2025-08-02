/**
 * Configuration centralisée pour WatchP
 * 
 * IMPORTANT: Ne pas modifier ces valeurs sans accord explicite !
 * Ces paramètres affectent la production et la base de données.
 */

export const CONFIG = {
  // Base de données SpacetimeDB - NE PAS CHANGER SANS AUTORISATION
  SPACETIMEDB_NAME: "watchp-stable",
  
  // Configuration réseau
  DEVELOPMENT_HOST: "localhost:3000",
  PRODUCTION_HOST: "your-domain.com",
  
  // Timeouts et intervalles
  INPUT_BATCH_INTERVAL: 50, // ms
  CONNECTION_TIMEOUT: 5000, // ms
  REGISTRATION_TIMEOUT: 10000, // ms
  
  // Discord OAuth
  DISCORD_CLIENT_ID: "YOUR_DISCORD_CLIENT_ID"
} as const;

// Type safety pour la configuration
export type AppConfig = typeof CONFIG;