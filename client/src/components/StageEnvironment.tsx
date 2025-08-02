import React from 'react';
import * as THREE from 'three';
import { UniversalMap } from './UniversalMap';
import { PhysicsEnvironment, useEnvironmentPhysics } from './PhysicsEnvironment';

interface StageEnvironmentProps {
  enableLighting?: boolean;
  enableShadows?: boolean;
  mapPath?: string;
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: [number, number, number];
  onError?: (error: string) => void;
  onMapProgress?: (progress: number) => void;
  /** Enable physics collisions for the environment */
  enablePhysics?: boolean;
  /** Objects to exclude from physics collisions */
  excludeFromPhysics?: string[];
}

export const StageEnvironment: React.FC<StageEnvironmentProps> = ({ 
  enableLighting = true, 
  enableShadows = true,
  mapPath = '/models/MapWatchParty.gltf', // Nouvelle map WatchParty
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  scale = [1, 1, 1],
  onError,
  onMapProgress,
  enablePhysics = true,
  excludeFromPhysics = []
}) => {
  
  // Configuration automatique de la physique
  const physicsConfig = useEnvironmentPhysics(mapPath, {
    excludeCommonObjects: true,
    additionalExclusions: excludeFromPhysics,
    forceTrimesh: true // Active trimesh pour gérer les escaliers
  });
  return (
    <group position={position} rotation={rotation} scale={scale}>
      {/* Éclairage naturel pour éclairer les personnages */}
      {enableLighting && (
        <>
          {/* Lumière ambiante - ciel bleu clair pour éclairer uniformément */}
          <ambientLight intensity={1.2} color="#e6f3ff" />
          
          {/* Lumière principale - soleil brillant */}
          <directionalLight
            position={[20, 30, 15]}
            intensity={1.5}
            color="#fff8dc"
            castShadow={enableShadows}
            shadow-mapSize={[4096, 4096]}
            shadow-camera-far={150}
            shadow-camera-left={-40}
            shadow-camera-right={40}
            shadow-camera-top={40}
            shadow-camera-bottom={-40}
            shadow-bias={-0.0001}
          />
          
          {/* Lumière de remplissage - ciel diffus pour éliminer les ombres dures */}
          <directionalLight
            position={[-15, 20, -10]}
            intensity={1.0}
            color="#b0e0e6"
          />
          
          {/* Lumière d'accentuation - éclairage latéral pour détailler les personnages */}
          <directionalLight
            position={[0, 15, 25]}
            intensity={1.0}
            color="#ffffff"
          />
          
          {/* Lumière de rebond - sol pour éclairer le bas des personnages */}
          <directionalLight
            position={[0, -5, 0]}
            intensity={0.8}
            color="#f5deb3"
          />
        </>
      )}

      {/* Chargement de la map 3D */}
      <UniversalMap 
        mapPath={mapPath}
        enableShadows={enableShadows}
        position={[0, 0, 0]}
        rotation={[0, 0, 0]}
        scale={[1, 1, 1]}
        onError={onError}
        onProgress={onMapProgress}
      />

      {/* Collisions physiques pour l'environnement - DÉSACTIVÉ pour Option 2 */}
      {/* enablePhysics && (
        <PhysicsEnvironment
          mapPath={mapPath}
          excludeObjects={physicsConfig.exclusions}
          forceTrimesh={physicsConfig.forceTrimesh}
          onCollisionsCreated={(count) => {
            // console.log(`🎯 Environment collisions ready: ${count} colliders`);
          }}
        />
      ) */}

    </group>
  );
}; 