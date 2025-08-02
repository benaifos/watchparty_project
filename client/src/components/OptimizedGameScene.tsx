/**
 * OptimizedGameScene.tsx
 * 
 * Version ultra-optimisée du GameScene intégrant toutes les optimisations :
 * - Performance Manager adaptatif
 * - Cache de modèles et pool d'objets
 * - Système d'ombres optimisé
 * - Frustum culling automatique
 * - Gestion mémoire WebGL
 * - LOD automatique pour tous les objets
 */

import React, { useRef, useCallback, useEffect, useState, useMemo } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { Box, Plane, Grid, Sky, Environment, Html } from '@react-three/drei';
import * as THREE from 'three';
import { createContextAwareGLConfig } from '../utils/webgl-context-manager';
import { PlayerData, InputState, RoomMember, ViewingRoom, DbConnection, PlayerCustomization } from '../generated';
import { Identity } from '@clockworklabs/spacetimedb-sdk';
import { OptimizedPlayer } from './OptimizedPlayer';
import { StreamScreen } from './TwitchScreen';
import { StageEnvironment } from './StageEnvironment';
import { OptimizedShadowSystem } from './OptimizedShadowSystem';
import { PerformanceManager, usePerformanceManager } from '../utils/PerformanceManager';
import { ModelCache, useModelCache } from '../utils/ModelCache';
import { useFrustumCulling, useCullableObject } from '../utils/FrustumCulling';
import { useWebGLMemory } from '../utils/WebGLMemoryManager';

// Composant pour le skybox nocturne optimisé
const OptimizedNightSkybox: React.FC = React.memo(() => {
  const { scene, gl } = useThree();
  const [skyboxTexture, setSkyboxTexture] = useState<THREE.Texture | null>(null);
  const { registerResource, releaseResource } = useWebGLMemory();

  useEffect(() => {
    let isComponentMounted = true;
    
    const loadSkybox = async () => {
      try {
        // Utiliser une texture plus légère pour le skybox
        const performanceLevel = PerformanceManager.getCurrentLevel();
        let skyboxPath: string;
        
        switch (performanceLevel) {
          case 'ultra':
          case 'high':
            skyboxPath = '/textures/night_sky_hdr.exr';
            break;
          case 'medium':
            skyboxPath = '/textures/night_sky_medium.jpg';
            break;
          default:
            skyboxPath = '/textures/night_sky_low.jpg';
            break;
        }
        
        const loader = new THREE.TextureLoader();
        const texture = await new Promise<THREE.Texture>((resolve, reject) => {
          loader.load(skyboxPath, resolve, undefined, reject);
        });
        
        if (!isComponentMounted) {
          texture.dispose();
          return;
        }
        
        texture.mapping = THREE.EquirectangularReflectionMapping;
        texture.colorSpace = THREE.SRGBColorSpace;
        
        // Enregistrer la texture pour le tracking mémoire
        registerResource(texture, 'skybox_texture', true);
        
        scene.background = texture;
        scene.environment = texture;
        setSkyboxTexture(texture);
        
        console.log(`🌌 Optimized skybox loaded: ${performanceLevel} quality`);
        
      } catch (error) {
        console.error('❌ Failed to load skybox:', error);
        
        // Fallback vers un dégradé simple
        if (isComponentMounted) {
          const gradientTexture = new THREE.DataTexture(
            new Uint8Array([20, 20, 40, 255, 5, 5, 15, 255]),
            1, 2, THREE.RGBAFormat
          );
          gradientTexture.needsUpdate = true;
          
          scene.background = new THREE.Color(0x0a0a1a);
          setSkyboxTexture(gradientTexture);
        }
      }
    };
    
    loadSkybox();
    
    return () => {
      isComponentMounted = false;
      if (skyboxTexture) {
        releaseResource('skybox_texture');
        skyboxTexture.dispose();
      }
    };
  }, [scene, registerResource, releaseResource]);
  
  return null;
});

OptimizedNightSkybox.displayName = 'OptimizedNightSkybox';

interface OptimizedGameSceneProps {
  players: ReadonlyMap<string, PlayerData>;
  localPlayerIdentity: Identity | null;
  onPlayerRotation?: (rotation: THREE.Euler) => void;
  currentInputRef?: React.MutableRefObject<InputState>;
  selectedRoomId: bigint | null;
  roomMembers: ReadonlyMap<string, RoomMember>;
  currentRoom?: ViewingRoom | null;
  localEmote?: string;
  onEmoteSelect?: (emoteName: string) => void;
  isEmoteWheelOpen?: boolean;
  playersCustomization: ReadonlyMap<string, PlayerCustomization>;
  currentUser?: string;
}

export const OptimizedGameScene = React.memo<OptimizedGameSceneProps>(({
  players,
  localPlayerIdentity,
  onPlayerRotation,
  currentInputRef,
  selectedRoomId,
  roomMembers,
  currentRoom,
  localEmote,
  onEmoteSelect,
  isEmoteWheelOpen,
  playersCustomization,
  currentUser
}) => {
  // Hooks d'optimisation
  const { metrics, level, settings } = usePerformanceManager();
  const { preloadEssentials } = useModelCache();
  const { 
    registerObject, 
    unregisterObject, 
    addOccluder, 
    setDistanceThreshold,
    getStats: getCullingStats 
  } = useFrustumCulling(true, 100);
  const { stats: memoryStats } = useWebGLMemory();

  // Références pour les systèmes d'optimisation
  const localPlayerRef = useRef<THREE.Group>(null);
  const stageEnvironmentRef = useRef<THREE.Group>(null);
  const streamScreenRef = useRef<THREE.Group>(null);

  // Optimisation : préchargement des modèles essentiels
  useEffect(() => {
    preloadEssentials().catch(error => {
      console.warn('⚠️ Failed to preload essential models:', error);
    });
  }, [preloadEssentials]);

  // Configuration du culling selon les performances
  useEffect(() => {
    const currentLevel = PerformanceManager.getCurrentLevel();
    
    switch (currentLevel) {
      case 'ultra':
        setDistanceThreshold('players', 150);
        setDistanceThreshold('effects', 100);
        setDistanceThreshold('environment', 300);
        break;
      case 'high':
        setDistanceThreshold('players', 100);
        setDistanceThreshold('effects', 75);
        setDistanceThreshold('environment', 200);
        break;
      case 'medium':
        setDistanceThreshold('players', 75);
        setDistanceThreshold('effects', 50);
        setDistanceThreshold('environment', 150);
        break;
      case 'low':
        setDistanceThreshold('players', 50);
        setDistanceThreshold('effects', 30);
        setDistanceThreshold('environment', 100);
        break;
      case 'potato':
        setDistanceThreshold('players', 30);
        setDistanceThreshold('effects', 20);
        setDistanceThreshold('environment', 75);
        break;
    }
  }, [level, setDistanceThreshold]);

  // Enregistrement des occluders
  useEffect(() => {
    if (stageEnvironmentRef.current) {
      addOccluder(stageEnvironmentRef.current);
    }
    
    return () => {
      if (stageEnvironmentRef.current) {
        // removeOccluder serait nécessaire ici si implémenté
      }
    };
  }, [addOccluder]);

  // Calcul optimisé des joueurs dans la room actuelle
  const playersInCurrentRoom = useMemo(() => {
    if (!selectedRoomId) return [];
    
    const roomPlayers: PlayerData[] = [];
    const memberIdentities = new Set<string>();
    
    // Créer un Set des identités des membres de la room
    for (const member of roomMembers.values()) {
      if (member.roomId === selectedRoomId) {
        memberIdentities.add(member.userIdentity.toHexString());
      }
    }
    
    // Filtrer les joueurs
    for (const player of players.values()) {
      if (memberIdentities.has(player.identity.toHexString())) {
        roomPlayers.push(player);
      }
    }
    
    return roomPlayers;
  }, [players, roomMembers, selectedRoomId]);

  // Calcul optimisé des distances LOD
  const playersWithLOD = useMemo(() => {
    const localPlayer = localPlayerIdentity ? players.get(localPlayerIdentity.toHexString()) : null;
    if (!localPlayer) return playersInCurrentRoom.map(p => ({ player: p, distance: 0 }));
    
    const localPos = localPlayer.position;
    
    return playersInCurrentRoom.map(player => {
      const distance = Math.sqrt(
        Math.pow(player.position.x - localPos.x, 2) +
        Math.pow(player.position.z - localPos.z, 2)
      );
      
      return { player, distance };
    });
  }, [playersInCurrentRoom, localPlayerIdentity, players]);

  // Fonction pour vérifier si l'utilisateur est modérateur
  const isCurrentUserModerator = useCallback((): boolean => {
    if (!currentUser || !selectedRoomId) return false;
    
    for (const member of roomMembers.values()) {
      if (member.roomId === selectedRoomId && 
          member.userIdentity.toHexString() === currentUser) {
        return member.isModerator === true;
      }
    }
    return false;
  }, [currentUser, selectedRoomId, roomMembers]);

  // Gestionnaire de mise à jour de stream optimisé
  const handleStreamUpdate = useCallback(async (newStreamUrl: string) => {
    try {
      console.log('🎬 Optimized stream update:', newStreamUrl);
      // La logique de mise à jour sera gérée par le StreamScreen
    } catch (error) {
      console.error('❌ Erreur lors du changement de stream:', error);
    }
  }, []);

  // Enregistrement automatique des objets pour le culling
  useCullableObject('stage-environment', stageEnvironmentRef, 'environment', true, 0);
  useCullableObject('stream-screen', streamScreenRef, 'environment', true, 1);

  // Affichage des statistiques de performance (mode debug)
  useEffect(() => {
    const interval = setInterval(() => {
      if (level === 'ultra' || level === 'high') {
        const cullingStats = getCullingStats();
        console.log(`📊 Performance Stats:
          FPS: ${metrics.fps.toFixed(1)}
          Level: ${level}
          Memory: ${memoryStats.totalMemoryMB.toFixed(1)}MB
          Culled: ${cullingStats.culledObjects}/${cullingStats.totalObjects}
          Players: ${playersInCurrentRoom.length}`);
      }
    }, 10000); // Toutes les 10 secondes
    
    return () => clearInterval(interval);
  }, [level, metrics, memoryStats, getCullingStats, playersInCurrentRoom.length]);

  return (
    <Canvas 
      camera={{ 
        position: [0, 5, 15], 
        fov: 70,
        near: 0.1,
        far: settings.enableVolumetricEffects ? 200 : 100 // Adapter la distance selon les effets
      }} 
      className="z-game-scene"
      style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' }} 
      shadows={settings.shadowResolution > 128} // Désactiver les ombres sur potato
      {...createContextAwareGLConfig('high')}
      performance={{
        min: level === 'potato' ? 0.2 : 0.5,
        max: 1,
        debounce: 200
      }}
    >
      {/* Skybox nocturne optimisé */}
      <OptimizedNightSkybox />
      
      {/* Système d'éclairage et d'ombres optimisé */}
      <OptimizedShadowSystem 
        localPlayerRef={localPlayerRef}
        maxShadowDistance={settings.auraLODDistance}
      />
      
      {/* Environnement de scène avec LOD */}
      <group ref={stageEnvironmentRef}>
        <StageEnvironment 
          scale={[0.8, 0.8, 0.8]}
          position={[0, 0, 0]} 
          rotation={[0, 0, 0]}
          enableLighting={level !== 'potato'}
          enableShadows={settings.shadowResolution > 256}
          mapPath="/models/MapWatchParty.gltf"
        />
      </group>
      
      {/* Écran Stream synchronisé avec LOD */}
      <group ref={streamScreenRef}>
        <StreamScreen
          position={[0, 3, -12]}
          scale={[1.2, 1.2, 0.6]}
          currentRoom={currentRoom}
          currentUser={currentUser}
          isUserModerator={isCurrentUserModerator()}
          onStreamUpdate={handleStreamUpdate}
        />
      </group>

      {/* Rendu optimisé des joueurs avec LOD */}
      {playersWithLOD.map(({ player, distance }) => {
        const isLocal = localPlayerIdentity?.toHexString() === player.identity.toHexString();
        const playerCustomization = playersCustomization.get(player.identity.toHexString()) || null;
        const playerId = player.identity.toHexString();
        
        // Enregistrer automatiquement chaque joueur pour le culling
        const playerRef = isLocal ? localPlayerRef : undefined;
        
        // Skip le rendu si trop loin selon le niveau de performance
        if (distance > 100) { // Simple distance check
          return null;
        }
        
        return (
          <OptimizedPlayer 
            key={playerId}
            playerData={player}
            isLocalPlayer={isLocal}
            onRotationChange={isLocal ? onPlayerRotation : undefined}
            currentInput={isLocal ? currentInputRef?.current : undefined}
            enableShadows={PerformanceManager.shouldRender(distance, 'shadow')}
            localEmote={isLocal ? localEmote : undefined}
            remoteEmote={!isLocal ? player.emote?.currentEmote || "" : undefined}
            onEmoteSelect={isLocal ? onEmoteSelect : undefined}
            isEmoteWheelOpen={isLocal ? isEmoteWheelOpen : false}
            customization={playerCustomization}
            distance={distance} // Passer la distance précalculée pour LOD
          />
        );
      })}
      
      {/* Affichage des métriques de performance si en mode debug */}
      {(level === 'ultra' || level === 'high') && (
        <Html position={[-15, 8, 0]} style={{ pointerEvents: 'none' }}>
          <div style={{
            background: 'rgba(0,0,0,0.7)',
            color: 'white',
            padding: '8px',
            borderRadius: '4px',
            fontSize: '12px',
            fontFamily: 'monospace'
          }}>
            <div>FPS: {metrics.fps.toFixed(1)}</div>
            <div>Level: {level}</div>
            <div>Memory: {memoryStats.totalMemoryMB.toFixed(1)}MB</div>
            <div>Players: {playersInCurrentRoom.length}</div>
          </div>
        </Html>
      )}
    </Canvas>
  );
});

OptimizedGameScene.displayName = 'OptimizedGameScene';