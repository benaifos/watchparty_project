/**
 * GameScene.tsx
 * 
 * Core component that manages the 3D multiplayer game environment:
 * 
 * Key functionality:
 * - Acts as the primary container for all 3D game elements
 * - Manages the game world environment (terrain, lighting, physics)
 * - Instantiates and coordinates player entities
 * - Handles multiplayer synchronization across clients
 * - Manages game state and lifecycle (start, join, disconnect)
 * - Maintains socket connections for real-time gameplay
 * 
 * Props:
 * - username: The local player's display name
 * - playerClass: The selected character class for the local player
 * - roomId: Unique identifier for the multiplayer game session
 * - onDisconnect: Callback function when player disconnects from game
 * 
 * Technical implementation:
 * - Uses React Three Fiber (R3F) for 3D rendering within React
 * - Implements physics system with Rapier for realistic interactions
 * - Manages socket.io connections for multiplayer state synchronization
 * - Handles dynamic loading and instantiation of 3D assets
 * 
 * Related files:
 * - Player.tsx: Individual player entity component
 * - JoinGameDialog.tsx: UI for joining a game session
 * - PlayerUI.tsx: In-game user interface elements
 * - Socket handlers for network communication
 */

import React, { useRef, useCallback, useEffect, useState } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { Box, Plane, Grid, Sky, Environment } from '@react-three/drei';
import { createContextAwareGLConfig } from '../utils/webgl-context-manager';
import * as THREE from 'three';
import { DirectionalLightHelper, CameraHelper } from 'three'; // Import the helper
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { EXRLoader } from 'three/examples/jsm/loaders/EXRLoader.js';
// Import generated types
import { PlayerData, InputState, RoomMember, ViewingRoom, DbConnection, PlayerCustomization } from '../generated';
import { Identity } from '@clockworklabs/spacetimedb-sdk';
import { Player } from './Player';
import { StreamScreen } from './TwitchScreen';
import { StageEnvironment } from './StageEnvironment';
import { SceneDecorations } from './InstancedObjects';
import { performanceMonitor } from '../utils/PerformanceMonitor';
import { PerformanceOverlay } from './PerformanceOverlay';
import { LoadingScreen } from './LoadingScreen';

// Composant pour le skybox nocturne (supporte HDR/EXR/CubeMap)
const NightSkybox: React.FC = () => {
  const { scene } = useThree();
  const [skyboxTexture, setSkyboxTexture] = useState<THREE.Texture | null>(null);

  useEffect(() => {
    let isComponentMounted = true;
    
    // Fonction pour essayer de charger un fichier HDR
    const tryLoadHDR = async (): Promise<THREE.Texture | null> => {
      return new Promise((resolve) => {
        const rgbeLoader = new RGBELoader();
        rgbeLoader.load(
          '/textures/skybox/night/night_sky.hdr',
          (texture) => {
            if (!isComponentMounted) return;
            texture.mapping = THREE.EquirectangularReflectionMapping;
            // Skybox HDR chargé
            resolve(texture);
          },
          (progress) => {
            // HDR loading progress
          },
          (error) => {
            // Essai EXR
            resolve(null);
          }
        );
      });
    };

    // Fonction pour essayer de charger un fichier EXR
    const tryLoadEXR = async (): Promise<THREE.Texture | null> => {
      return new Promise((resolve) => {
        const exrLoader = new EXRLoader();
        exrLoader.load(
          '/textures/skybox/night/night_sky.exr',
          (texture) => {
            if (!isComponentMounted) return;
            texture.mapping = THREE.EquirectangularReflectionMapping;
            // Skybox EXR chargé
            resolve(texture);
          },
          (progress) => {
            // Chargement EXR en cours
          },
          (error) => {
            // Essai CubeMap
            resolve(null);
          }
        );
      });
    };

    // Fonction pour essayer de charger des fichiers CubeMap JPG
    const tryLoadCubeMap = async (): Promise<THREE.CubeTexture | null> => {
      return new Promise((resolve) => {
        const loader = new THREE.CubeTextureLoader();
        const urls = [
          '/textures/skybox/night/px.jpg', // positive X (droite)
          '/textures/skybox/night/nx.jpg', // negative X (gauche)
          '/textures/skybox/night/py.jpg', // positive Y (haut)
          '/textures/skybox/night/ny.jpg', // negative Y (bas)
          '/textures/skybox/night/pz.jpg', // positive Z (avant)
          '/textures/skybox/night/nz.jpg'  // negative Z (arrière)
        ];

        loader.load(
          urls,
          (texture) => {
            if (!isComponentMounted) return;
            // Skybox CubeMap chargé
            resolve(texture);
          },
          (progress) => {
            // Chargement CubeMap en cours
          },
          (error) => {
            // CubeMap introuvable
            resolve(null);
          }
        );
      });
    };

    // Fonction principale de chargement avec fallback
    const loadSkybox = async () => {
      try {
        // Essayer HDR d'abord
        let texture = await tryLoadHDR();
        
        // Si échec, essayer EXR
        if (!texture) {
          texture = await tryLoadEXR();
        }
        
        // Si échec, essayer CubeMap
        if (!texture) {
          texture = await tryLoadCubeMap();
        }
        
        // Si une texture a été chargée
        if (texture && isComponentMounted) {
          setSkyboxTexture(texture);
          scene.background = texture;
          
          // Bonus : utiliser la texture pour l'éclairage IBL si c'est HDR/EXR
          if (texture.mapping === THREE.EquirectangularReflectionMapping) {
            scene.environment = texture;
            // Éclairage IBL activé
          }
        } else if (isComponentMounted) {
          // Fallback vers un fond noir étoilé
          // Utilisation du fallback: fond noir étoilé
          scene.background = new THREE.Color(0x000011);
        }
      } catch (error) {
        console.error('❌ Erreur lors du chargement du skybox:', error);
        if (isComponentMounted) {
          scene.background = new THREE.Color(0x000011);
        }
      }
    };

    loadSkybox();

    return () => {
      isComponentMounted = false;
      // Cleanup lors du démontage
      if (skyboxTexture) {
        skyboxTexture.dispose();
      }
    };
  }, [scene]);

  return null; // Ce composant n'a pas de rendu JSX
};

interface GameSceneProps {
  players: ReadonlyMap<string, PlayerData>; // Receive the map
  localPlayerIdentity: Identity | null;
  onPlayerRotation?: (rotation: THREE.Euler) => void; // Optional callback for player rotation
  currentInputRef?: React.MutableRefObject<InputState>; // Add input state ref prop

  selectedRoomId: bigint | null; // Current room ID
  roomMembers: ReadonlyMap<string, RoomMember>; // Room membership data
  currentRoom?: ViewingRoom | null; // Current room data
  currentUser?: string | null; // Current user name
  conn?: DbConnection | null; // SpacetimeDB connection for stream updates
  /**
   * Nom de l'emote courante du joueur local (pour forcer l'animation)
   */
  localEmote?: string;
  /**
   * Callback pour arrêter une emote
   */
  onEmoteSelect?: (emoteName: string) => void;
  /**
   * Indique si la roue d'emotes est ouverte
   */
  isEmoteWheelOpen?: boolean;
  /**
   * Données de personnalisation des joueurs
   */
  playersCustomization?: ReadonlyMap<string, PlayerCustomization>; // Map identity -> customization
}

export const GameScene = React.memo(({ 
  players, 
  localPlayerIdentity,
  onPlayerRotation,
  currentInputRef, // Receive input state ref
  selectedRoomId,
  roomMembers,
  currentRoom = null,
  currentUser = null,
  conn = null,
  localEmote = "",
  onEmoteSelect,
  isEmoteWheelOpen = false,
  playersCustomization = new Map()
}: GameSceneProps) => {
  // Ref for the main directional light
  const directionalLightRef = useRef<THREE.DirectionalLight>(null!);
  
  // État pour l'écran de chargement
  const [mapLoadProgress, setMapLoadProgress] = useState(0);
  const [isMapLoaded, setIsMapLoaded] = useState(false);

  // Gestion de la progression du chargement de la map
  const handleMapProgress = useCallback((progress: number) => {
    setMapLoadProgress(progress);
    if (progress >= 100) {
      // Attendre un petit délai pour la transition
      setTimeout(() => setIsMapLoaded(true), 500);
    }
  }, []);

  // Filter players to only show those in the same room
  const getPlayersInCurrentRoom = (): PlayerData[] => {
    if (!selectedRoomId) {
      return []; // No room selected, show no players
    }

    const playersInRoom: PlayerData[] = [];
    
    // Iterate through all players and check if they're in the current room
    for (const player of players.values()) {
      const member = roomMembers.get(player.identity.toHexString());
      if (member && member.roomId === selectedRoomId) {
        playersInRoom.push(player);
      }
    }

    // console.log(`[GameScene] Room ${selectedRoomId}: showing ${playersInRoom.length} players out of ${players.size} total`);
    return playersInRoom;
  };

  // Check if current user is moderator
  const isCurrentUserModerator = (): boolean => {
    if (!localPlayerIdentity || !selectedRoomId) {
      // No identity or room selected
      return false;
    }
    
    const identityHex = localPlayerIdentity.toHexString();
    const member = roomMembers.get(identityHex);
    
    
    // Temporary: Return true for all users to enable testing
    // TODO: Remove this once we've verified the moderator system is working
    const isModerator = member?.isModerator || false;
    return true; // Temporary override
  };

  // Handle stream URL update from moderator
  const handleStreamUpdate = async (newStreamUrl: string) => {
    if (!conn || !selectedRoomId || !isCurrentUserModerator()) {
      // Changement de stream non autorisé
      return;
    }

    try {
      await conn.reducers.updateRoomStreamUrl(selectedRoomId, newStreamUrl);
    } catch (error) {
      console.error('Erreur lors du changement de stream:', error);
    }
  }; 

  return (
    <>
      {/* Écran de chargement */}
      <LoadingScreen 
        progress={mapLoadProgress}
        message="Chargement de la map..."
        isVisible={!isMapLoaded}
      />
      
      <Canvas 
        camera={{ position: [0, 5, 15], fov: 70 }}
        className="z-game-scene"
        style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' }} 
        shadows
        {...createContextAwareGLConfig('high')}
      >
      {/* Skybox nocturne */}
      <NightSkybox />

      {/* Environnement de Scène avec Spotlights */}
      <StageEnvironment 
        scale={[0.8, 0.8, 0.8]}
        position={[0, 0, 0]} 
        rotation={[0, 0, 0]}
        enableLighting={true}
        enableShadows={true}
        mapPath="/models/MapWatchParty.gltf"
        onMapProgress={handleMapProgress}
      />

      {/* Écran Stream synchronisé - Positionné sur le mur du fond */}
      <StreamScreen 
        position={[ 24 , 8, -115]} // Position avancée
        rotation={[0, 0, 0]}
        scale={[1.2, 1.2, 0.6]} // Largeur réduite (0.8→0.5), hauteur augmentée (0.5→0.8)
        currentRoom={currentRoom}
        currentUser={currentUser}
        isUserModerator={isCurrentUserModerator()}
        onStreamUpdate={handleStreamUpdate}
      />

      {/* Render Players (filtered by room) */}
      {getPlayersInCurrentRoom().map((player) => {
        const isLocal = localPlayerIdentity?.toHexString() === player.identity.toHexString();
        // NEW: Calculate distance to local player for LOD
        const localPos = players.get(localPlayerIdentity?.toHexString())?.position;
        const distance = localPos ? Math.sqrt(
            Math.pow(player.position.x - localPos.x, 2) +
            Math.pow(player.position.z - localPos.z, 2)
        ) : 0;
        const enableShadows = distance < 20; // Disable shadows beyond 20 units
        const playerKey = player.identity.toHexString();
        const playerCustomization = playersCustomization.get(playerKey) || null;
        
        // Player customization handled
        const playersInRoom = getPlayersInCurrentRoom();
        return (
            <Player 
                key={player.identity.toHexString()} 
                playerData={player}
                isLocalPlayer={isLocal}
                onRotationChange={isLocal ? onPlayerRotation : undefined}
                currentInput={isLocal ? currentInputRef?.current : undefined}
                enableShadows={enableShadows} // Pass new prop
                localEmote={isLocal ? localEmote : undefined} // Pass localEmote prop for local player
                remoteEmote={!isLocal ? player.emote?.currentEmote || "" : undefined} // Pass remote emote for other players
                onEmoteSelect={isLocal ? onEmoteSelect : undefined} // Pass emote callback for local player
                isEmoteWheelOpen={isLocal ? isEmoteWheelOpen : false} // Pass emote wheel state for local player
                customization={playerCustomization} // Pass customization data
                totalPlayerCount={playersInRoom.length} // NEW: Pass player count for LOD optimization
            />
        );
      })}

      {/* Décorations instanciées désactivées - décommenter pour tester l'instanced rendering
      <SceneDecorations 
        decorationType="trees" 
        count={20} 
        area={{ width: 100, depth: 100 }} 
        yPosition={0}
      />
      
      <SceneDecorations 
        decorationType="rocks" 
        count={30} 
        area={{ width: 80, depth: 80 }} 
        yPosition={0}
      />
      
      <SceneDecorations 
        decorationType="lights" 
        count={10} 
        area={{ width: 60, depth: 60 }} 
        yPosition={5}
      />
      */}
      
      {/* Performance Monitor Overlay - désactivé par défaut
      <PerformanceOverlay enabled={true} position="top-right" detailed={true} />
      */}

      {/* Remove OrbitControls as we're using our own camera controls */}
      </Canvas>
    </>
  );
});
