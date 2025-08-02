/**
 * OptimizedShadowSystem.tsx
 * 
 * Système d'ombres optimisé avec :
 * - Résolution adaptative selon la distance
 * - Culling automatique des ombres lointaines
 * - Cache des shadow maps
 * - LOD pour les ombres
 */

import React, { useRef, useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { PerformanceManager } from '../utils/PerformanceManager';

interface OptimizedShadowSystemProps {
  localPlayerRef?: React.RefObject<THREE.Group>;
  maxShadowDistance?: number;
  children?: React.ReactNode;
}

interface ShadowConfig {
  resolution: number;
  camera: {
    near: number;
    far: number;
    top: number;
    bottom: number;
    left: number;
    right: number;
  };
  bias: number;
  radius: number;
  blurSamples: number;
}

// Configurations d'ombres par niveau de performance
const SHADOW_CONFIGS: Record<string, ShadowConfig> = {
  ultra: {
    resolution: 2048,
    camera: { near: 0.5, far: 50, top: 25, bottom: -25, left: -25, right: 25 },
    bias: -0.0001,
    radius: 4,
    blurSamples: 25
  },
  high: {
    resolution: 1024,
    camera: { near: 0.5, far: 40, top: 20, bottom: -20, left: -20, right: 20 },
    bias: -0.0002,
    radius: 3,
    blurSamples: 16
  },
  medium: {
    resolution: 512,
    camera: { near: 0.5, far: 30, top: 15, bottom: -15, left: -15, right: 15 },
    bias: -0.0003,
    radius: 2,
    blurSamples: 9
  },
  low: {
    resolution: 256,
    camera: { near: 0.5, far: 20, top: 10, bottom: -10, left: -10, right: 10 },
    bias: -0.0005,
    radius: 1,
    blurSamples: 4
  },
  potato: {
    resolution: 128,
    camera: { near: 0.5, far: 15, top: 8, bottom: -8, left: -8, right: 8 },
    bias: -0.001,
    radius: 1,
    blurSamples: 1
  }
};

export const OptimizedShadowSystem: React.FC<OptimizedShadowSystemProps> = ({
  localPlayerRef,
  maxShadowDistance = 25,
  children
}) => {
  const { scene, gl } = useThree();
  const directionalLightRef = useRef<THREE.DirectionalLight>(null);
  const ambientLightRef = useRef<THREE.AmbientLight>(null);
  
  // Configuration actuelle des ombres
  const currentShadowConfig = useMemo(() => {
    const level = PerformanceManager.getCurrentLevel();
    return SHADOW_CONFIGS[level] || SHADOW_CONFIGS.medium;
  }, []);
  
  // Configuration du renderer d'ombres
  useEffect(() => {
    if (!gl) return;
    
    const config = currentShadowConfig;
    
    // Activer les ombres sur le renderer
    gl.shadowMap.enabled = true;
    gl.shadowMap.type = THREE.PCFSoftShadowMap; // Ombres douces
    gl.shadowMap.autoUpdate = true;
    
    // Configuration des paramètres de qualité
    gl.shadowMap.needsUpdate = true;
    
    console.log(`🌘 Shadow system configured for ${PerformanceManager.getCurrentLevel()} quality`);
    
    return () => {
      // Nettoyage optionnel
    };
  }, [gl, currentShadowConfig]);
  
  // Configuration de la lumière directionnelle
  useEffect(() => {
    if (!directionalLightRef.current) return;
    
    const light = directionalLightRef.current;
    const config = currentShadowConfig;
    
    // Configuration des ombres
    light.castShadow = true;
    light.shadow.mapSize.width = config.resolution;
    light.shadow.mapSize.height = config.resolution;
    
    // Configuration de la caméra d'ombre
    light.shadow.camera.near = config.camera.near;
    light.shadow.camera.far = config.camera.far;
    light.shadow.camera.top = config.camera.top;
    light.shadow.camera.bottom = config.camera.bottom;
    light.shadow.camera.left = config.camera.left;
    light.shadow.camera.right = config.camera.right;
    
    // Paramètres de qualité
    light.shadow.bias = config.bias;
    light.shadow.radius = config.radius;
    light.shadow.blurSamples = config.blurSamples;
    
    // Forcer la mise à jour
    light.shadow.camera.updateProjectionMatrix();
    light.shadow.needsUpdate = true;
    
  }, [currentShadowConfig]);
  
  // Mise à jour dynamique de la position des ombres
  useFrame(() => {
    if (!directionalLightRef.current || !localPlayerRef?.current) return;
    
    const light = directionalLightRef.current;
    const player = localPlayerRef.current;
    
    // Suivre le joueur avec les ombres
    const playerPosition = new THREE.Vector3();
    player.getWorldPosition(playerPosition);
    
    // Positionner la caméra d'ombre au-dessus du joueur
    const shadowOffset = new THREE.Vector3(10, 20, 10);
    const shadowPosition = playerPosition.clone().add(shadowOffset);
    
    light.position.copy(shadowPosition);
    light.target.position.copy(playerPosition);
    light.target.updateMatrixWorld();
    
    // Mettre à jour la zone d'ombres selon le niveau de performance
    const performanceLevel = PerformanceManager.getCurrentLevel();
    const config = SHADOW_CONFIGS[performanceLevel];
    
    if (config && light.shadow.camera) {
      const camera = light.shadow.camera;
      const needsUpdate = 
        camera.top !== config.camera.top ||
        camera.far !== config.camera.far;
      
      if (needsUpdate) {
        camera.near = config.camera.near;
        camera.far = config.camera.far;
        camera.top = config.camera.top;
        camera.bottom = config.camera.bottom;
        camera.left = config.camera.left;
        camera.right = config.camera.right;
        
        camera.updateProjectionMatrix();
        light.shadow.needsUpdate = true;
      }
    }
  });
  
  // Optimisation des objets qui projettent des ombres
  useEffect(() => {
    if (!scene || !localPlayerRef?.current) return;
    
    const updateShadowCasters = () => {
      const playerPosition = new THREE.Vector3();
      localPlayerRef.current!.getWorldPosition(playerPosition);
      
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh) {
          const distance = object.position.distanceTo(playerPosition);
          
          // Activer/désactiver les ombres selon la distance
          const shouldCastShadow = distance < maxShadowDistance && 
                                  PerformanceManager.shouldRender(distance, 'shadow');
          
          if (object.castShadow !== shouldCastShadow) {
            object.castShadow = shouldCastShadow;
            object.receiveShadow = shouldCastShadow;
          }
        }
      });
    };
    
    // Mettre à jour toutes les 500ms pour éviter les calculs trop fréquents
    const interval = setInterval(updateShadowCasters, 500);
    
    return () => clearInterval(interval);
  }, [scene, localPlayerRef, maxShadowDistance]);
  
  // Configuration de l'éclairage ambiant adaptatif
  const ambientIntensity = useMemo(() => {
    const level = PerformanceManager.getCurrentLevel();
    switch (level) {
      case 'ultra': return 0.4;
      case 'high': return 0.5;
      case 'medium': return 0.6;
      case 'low': return 0.7;
      case 'potato': return 0.8;
      default: return 0.5;
    }
  }, []);
  
  const directionalIntensity = useMemo(() => {
    const level = PerformanceManager.getCurrentLevel();
    switch (level) {
      case 'ultra': return 1.0;
      case 'high': return 0.9;
      case 'medium': return 0.8;
      case 'low': return 0.7;
      case 'potato': return 0.6;
      default: return 0.8;
    }
  }, []);
  
  return (
    <>
      {/* Lumière ambiante adaptative */}
      <ambientLight 
        ref={ambientLightRef}
        color={0x404040} 
        intensity={ambientIntensity} 
      />
      
      {/* Lumière directionnelle avec ombres optimisées */}
      <directionalLight
        ref={directionalLightRef}
        color={0xffffff}
        intensity={directionalIntensity}
        position={[10, 20, 10]}
        castShadow
      />
      
      {/* Lumière de remplissage pour éviter les ombres trop dures */}
      <directionalLight
        color={0x8080ff}
        intensity={0.2}
        position={[-10, 10, -10]}
        castShadow={false}
      />
      
      {/* Point lights pour l'ambiance */}
      <pointLight
        color={0xffaa88}
        intensity={0.3}
        distance={15}
        decay={2}
        position={[5, 3, 5]}
        castShadow={false}
      />
      
      <pointLight
        color={0x88aaff}
        intensity={0.2}
        distance={12}
        decay={2}
        position={[-5, 3, -5]}
        castShadow={false}
      />
      
      {children}
    </>
  );
};

// Hook pour utiliser le système d'ombres
export const useShadowOptimization = (objectRef: React.RefObject<THREE.Object3D>) => {
  const { scene } = useThree();
  
  useEffect(() => {
    if (!objectRef.current || !scene) return;
    
    const object = objectRef.current;
    
    // Configuration automatique des ombres pour l'objet
    object.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.castShadow = true;
        child.receiveShadow = true;
        
        // Optimiser les matériaux pour les ombres
        if (child.material instanceof THREE.Material) {
          child.material.transparent = child.material.transparent || false;
          child.material.alphaTest = child.material.alphaTest || 0.5;
        }
      }
    });
    
    return () => {
      // Cleanup si nécessaire
    };
  }, [objectRef, scene]);
  
  return {
    enableShadows: (enabled: boolean) => {
      if (!objectRef.current) return;
      
      objectRef.current.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          child.castShadow = enabled;
          child.receiveShadow = enabled;
        }
      });
    }
  };
};