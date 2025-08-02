# WatchP

A 3D multiplayer social viewing platform built with React, Three.js, and SpacetimeDB.

## Setup

1. Install dependencies:
   - Node.js 18+
   - Rust and Cargo
   - [SpacetimeDB CLI](https://spacetimedb.com)

2. Configure Discord OAuth:
   - Create app at https://discord.com/developers/applications
   - Update `client/src/config.ts` with your Client ID

3. Start development:
   ```bash
   # Terminal 1: SpacetimeDB
   spacetime start

   # Terminal 2: Deploy server
   cd server
   spacetime publish watchp-stable

   # Terminal 3: Start client
   cd client
   npm install
   npm run dev
   ```

4. Open http://localhost:5173

## Tech Stack

- Frontend: React + TypeScript + Three.js
- Backend: SpacetimeDB + Rust
- Auth: Discord OAuth