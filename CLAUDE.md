# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Development Commands

### Client Development (React + TypeScript)
**IMPORTANT: WatchP MUST ALWAYS run on port 5173 - NEVER change this port!**
```bash
cd client
npm install          # Install client dependencies
npm run dev          # Start development server on port 5173 (FIXED PORT)
npm run build        # Build production client
npm run lint         # Run ESLint
```

### Server Development (Rust + SpacetimeDB)
```bash
cd server
cargo build          # Build Rust module
cargo check          # Check for compilation errors
```

### SpacetimeDB Commands
```bash
spacetime publish watchp-stable    # Deploy module to SpacetimeDB (USE FIXED NAME!)
spacetime start                    # Start local SpacetimeDB instance
spacetime logs watchp-stable       # View module logs
```

**IMPORTANT: Database Configuration**
- Database name is fixed as `watchp-stable` in `client/src/config.ts`
- **DO NOT change the database name without explicit approval**
- All SpacetimeDB commands should use `watchp-stable` as module name

### Full Stack Commands (from root)
```bash
npm run build        # Build entire project (client + server)
npm start           # Start production server
npm run dev         # Start development mode
```

## Architecture Overview

### Technology Stack
- **Frontend**: React 19 + TypeScript + Three.js + React Three Fiber
- **Backend**: SpacetimeDB (real-time database) + Rust modules
- **3D Graphics**: Three.js with React Three Fiber (@react-three/fiber, @react-three/drei)
- **Build Tools**: Vite (client), Cargo (server)
- **Real-time**: SpacetimeDB WebSocket connections

### High-Level Architecture

**WatchP** is a 3D multiplayer social viewing platform where users can create and join virtual rooms to watch streams together while embodying 3D characters.

#### Core Components:

1. **SpacetimeDB Backend** (`server/src/lib.rs`)
   - Real-time multiplayer database with automatic client synchronization
   - Handles player registration, movement, chat, room management, and moderation
   - Rust reducers act as server endpoints for game actions
   - Tables: `player`, `viewing_room`, `room_member`, `chat_message`, `user_ban`, etc.

2. **React Frontend** (`client/src/`)
   - **App.tsx**: Main orchestrator handling SpacetimeDB connection and input management
   - **GameScene.tsx**: 3D scene container using React Three Fiber
   - **Player.tsx**: Individual 3D character rendering and animation
   - **RoomSelector.tsx**: Room browsing and creation interface
   - **UIManager.tsx**: Overlay UI coordination (chat, moderation, stream controls)

3. **Real-time Synchronization**
   - SpacetimeDB automatically syncs table changes to all connected clients
   - Client input sent to reducers → server validates → database update → all clients notified
   - No manual WebSocket management required

#### Data Flow:
```
User Input → App.tsx → SpacetimeDB Reducer → Database Update → All Clients Updated
```

#### Key Systems:

- **Player System**: Character registration, movement, animations, emotes
- **Room System**: Create/join viewing rooms, stream synchronization, auto-cleanup
- **Chat System**: Real-time messaging with rate limiting and moderation
- **Moderation System**: Kick, ban, promote/demote with detailed logging
- **3D Rendering**: Character models, animations, environment, stream screens

### File Structure Patterns

#### Generated TypeScript Bindings
- `client/src/generated/`: Auto-generated TypeScript types and reducers from Rust schema
- Regenerated when SpacetimeDB module schema changes
- Never edit these files manually

#### Component Organization
- `client/src/components/`: React components for UI and 3D elements
- Each major feature has its own component (Player, GameScene, RoomSelector, etc.)
- 3D components use React Three Fiber patterns

#### Server Organization
- `server/src/lib.rs`: Main module with all table schemas and reducers
- `server/src/common.rs`: Shared data structures (Vector3, InputState, etc.)
- `server/src/player_logic.rs`: Player movement and state calculations

## Development Patterns

### Adding New Features
1. Define data structures in `server/src/common.rs` if needed
2. Add database tables in `server/src/lib.rs` with `#[spacetimedb::table]`
3. Create reducers (server endpoints) with `#[spacetimedb::reducer]`
4. Regenerate TypeScript bindings by restarting SpacetimeDB
5. Update React components to use new generated types and reducers

### 3D Development
- Use React Three Fiber patterns for 3D components
- Models stored in `client/public/models/`
- Animations handled through Three.js AnimationMixer
- Performance: Use LOD, selective shadows, and efficient state updates

### SpacetimeDB Patterns
- Tables with `public` attribute are accessible to clients
- Reducers validate input and perform business logic
- Use `Identity` type for player identification
- Tables auto-increment primary keys when marked with `#[auto_inc]`

### Performance Considerations
- SpacetimeDB handles real-time sync efficiently
- Avoid unnecessary re-renders in React with proper memoization
- 3D performance: Use selective shadow rendering, model LOD, and efficient animations
- Input batching to prevent server spam (50ms intervals)

## Deployment

The project includes PowerShell deployment scripts for Windows VPS:
- `deploy.ps1`: Main deployment script
- `install-service.ps1`: Service installation
- `setup-ssl.ps1`: SSL certificate setup

Deployment creates a full production environment with IIS, SpacetimeDB service, and SSL certificates.