/**
 * OptimizedPlayer.tsx
 * 
 * Version optimisée du composant Player avec :
 * - Memoization avancée React
 * - Cache de modèles 3D
 * - LOD automatique selon la distance
 * - Gestion de performance adaptative
 */

import React, { useRef, useEffect, useState, useCallback, useMemo, memo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { Html } from '@react-three/drei';
import { PlayerData, InputState, PlayerCustomization } from '../generated';
import { useModelCache, ModelInstance } from '../utils/ModelCache';
import { PerformanceManager } from '../utils/PerformanceManager';

// Define animation names for reuse
const ANIMATIONS = {
  IDLE: 'idle',
  WALK_FORWARD: 'walk-forward',
  WALK_BACK: 'walk-back',
  WALK_LEFT: 'walk-left',
  WALK_RIGHT: 'walk-right',
  RUN_FORWARD: 'run-forward',
  RUN_BACK: 'run-back',
  RUN_LEFT: 'run-left',
  RUN_RIGHT: 'run-right',
  JUMP: 'jump',
  ATTACK: 'attack1',
  CAST: 'cast',
  DAMAGE: 'damage',
  DEATH: 'death',
  WAVE: 'wave',
  CLAPPING: 'clapping',
  VICTORY: 'victory',
  THINKING: 'thinking',
  DANCE: 'hip-hop-dance',
} as const;

// Client-side Constants
const PLAYER_SPEED = 15.0;
const SPRINT_MULTIPLIER = 1.8;
const SERVER_TICK_RATE = 60;
const SERVER_TICK_DELTA = 1 / SERVER_TICK_RATE;
const POSITION_RECONCILE_THRESHOLD = 0.4;
const ROTATION_RECONCILE_THRESHOLD = 0.1;
const RECONCILE_LERP_FACTOR = 0.15;
const CAMERA_DISTANCE = 6;
const CAMERA_HEIGHT = 2;
const CAMERA_SENSITIVITY = 0.002;

interface OptimizedPlayerProps {
  playerData: PlayerData;
  isLocalPlayer: boolean;
  onRotationChange?: (rotation: THREE.Euler) => void;
  currentInput?: InputState;
  isDebugArrowVisible?: boolean;
  enableShadows?: boolean;
  localEmote?: string;
  remoteEmote?: string;
  onEmoteSelect?: (emoteName: string) => void;
  isEmoteWheelOpen?: boolean;
  customization?: PlayerCustomization | null;
  distance?: number; // Distance précalculée pour LOD
}

// Composant Familiers optimisé avec memoization
const OptimizedFamiliarCube = memo(({
  position,
  color,
  scale,
  material,
  behavior,
  index
}: {
  position: [number, number, number];
  color: string;
  scale: number;
  material: string;
  behavior: string;
  index: number;
}) => {
  const meshRef = useRef<THREE.Mesh>(null);
  
  const materialComponent = useMemo(() => {
    const baseColor = new THREE.Color(color);
    
    switch (material) {
      case 'fire':
        return (
          <meshStandardMaterial 
            color={baseColor}
            emissive={baseColor}
            emissiveIntensity={0.3}
            roughness={0.2}
            metalness={0.1}
          />
        );
      case 'ice':
        return (
          <meshPhysicalMaterial 
            color={baseColor}
            transmission={0.8}
            thickness={0.5}
            roughness={0.1}
            metalness={0.2}
          />
        );
      case 'lightning':
        return (
          <meshStandardMaterial 
            color={baseColor}
            emissive={baseColor}
            emissiveIntensity={0.5}
            roughness={0.1}
            metalness={0.8}
          />
        );
      default:
        return (
          <meshStandardMaterial 
            color={baseColor}
            roughness={0.5}
            metalness={0.1}
          />
        );
    }
  }, [color, material]);
  
  useFrame((state) => {
    if (!meshRef.current) return;
    
    const time = state.clock.getElapsedTime();
    const offset = index * 0.5;
    
    // Animation de flottement
    meshRef.current.position.y = position[1] + Math.sin(time + offset) * 0.2;
    meshRef.current.rotation.x = Math.sin(time * 0.5 + offset) * 0.3;
    meshRef.current.rotation.y = time + offset;
    meshRef.current.rotation.z = Math.cos(time * 0.3 + offset) * 0.2;
    
    // Comportement orbite
    if (behavior === 'orbit') {
      const orbitRadius = 1.5;
      const orbitSpeed = 0.5;
      meshRef.current.position.x = position[0] + Math.cos(time * orbitSpeed + offset) * orbitRadius;
      meshRef.current.position.z = position[2] + Math.sin(time * orbitSpeed + offset) * orbitRadius;
    }
  });

  return (
    <mesh
      ref={meshRef}
      position={position}
      scale={[scale, scale, scale]}
      castShadow
      receiveShadow
    >
      <boxGeometry args={[1, 1, 1]} />
      {materialComponent}
    </mesh>
  );
});

OptimizedFamiliarCube.displayName = 'OptimizedFamiliarCube';

// Composant principal Player optimisé
export const OptimizedPlayer = memo<OptimizedPlayerProps>(({ 
  playerData, 
  isLocalPlayer, 
  onRotationChange, 
  currentInput, 
  isDebugArrowVisible = false,
  enableShadows = true,
  localEmote = "",
  remoteEmote = "",
  onEmoteSelect,
  isEmoteWheelOpen = false,
  customization = null,
  distance = 0
}) => {
  const group = useRef<THREE.Group>(null!);
  const { camera } = useThree();
  const dataRef = useRef<PlayerData>(playerData);
  
  // Gestion du cache de modèles
  const { createInstance, releaseModel } = useModelCache();
  const [modelInstance, setModelInstance] = useState<ModelInstance | null>(null);
  const [modelLoaded, setModelLoaded] = useState(false);
  const [currentAnimation, setCurrentAnimation] = useState<string>(ANIMATIONS.IDLE);
  
  // Calcul de la classe de personnage avec memoization
  const characterClass = useMemo(() => 
    customization?.skinId || playerData.characterClass || 'erika',
    [customization?.skinId, playerData.characterClass]
  );
  
  // Calcul du chemin du modèle avec memoization
  const modelPath = useMemo(() => {
    switch (characterClass) {
      case 'paladin': return '/models/paladin/paladin.fbx';
      case 'erika': return '/models/erika/erika.fbx';
      case 'vampire': return '/models/vampire/vampire.fbx';
      case 'ibot': return '/models/ibot/ibot.fbx';
      case 'xbot': return '/models/xbot/xbot.fbx';
      case 'viking': return '/models/viking/viking.fbx';
      case 'ezreal': return '/models/ezreal/ezreal.fbx';
      case 'kachujin': return '/models/kachujin/kachujin.fbx';
      case 'ganfaul': return '/models/ganfaul/ganfaul.fbx';
      case 'nightshade': return '/models/nightshade/nightshade.fbx';
      case 'warrok': return '/models/warrok/warrok.fbx';
      default: return '/models/ibot/ibot.fbx'; // Default to ibot instead of erika
    }
  }, [characterClass]);
  
  // Calcul de la distance réelle avec memoization
  const actualDistance = useMemo(() => {
    if (distance > 0) return distance;
    if (!group.current) return 0;
    
    const playerPos = new THREE.Vector3();
    group.current.getWorldPosition(playerPos);
    return camera.position.distanceTo(playerPos);
  }, [distance, camera.position]);
  
  // Déterminer si le joueur doit être rendu
  const shouldRender = useMemo(() => 
    PerformanceManager.shouldRender(actualDistance, 'model'), 
    [actualDistance]
  );
  
  // Déterminer si les ombres doivent être activées
  const shouldCastShadows = useMemo(() => 
    enableShadows && PerformanceManager.shouldRender(actualDistance, 'shadow'), 
    [enableShadows, actualDistance]
  );
  
  // États de prédiction client avec memoization
  const localPositionRef = useRef<THREE.Vector3>(
    useMemo(() => new THREE.Vector3(playerData.position.x, playerData.position.y, playerData.position.z), [])
  );
  const localRotationRef = useRef<THREE.Euler>(
    useMemo(() => new THREE.Euler(0, 0, 0, 'YXZ'), [])
  );
  const debugArrowRef = useRef<THREE.ArrowHelper | null>(null);
  
  // Variables de contrôle caméra
  const isPointerLocked = useRef(false);
  const zoomLevel = useRef(CAMERA_DISTANCE);
  const targetZoom = useRef(CAMERA_DISTANCE);
  const cameraAngles = useRef({ 
    horizontal: 0,
    vertical: Math.PI / 6
  });
  
  // Calcul de mouvement client avec useCallback optimisé
  const calculateClientMovement = useCallback((
    currentPos: THREE.Vector3, 
    currentRot: THREE.Euler, 
    inputState: InputState, 
    delta: number
  ): THREE.Vector3 => {
    if (!inputState.forward && !inputState.backward && !inputState.left && !inputState.right) {
      return currentPos;
    }

    let worldMoveVector = new THREE.Vector3();
    const speed = inputState.sprint ? PLAYER_SPEED * SPRINT_MULTIPLIER : PLAYER_SPEED;

    let localMoveX = 0;
    let localMoveZ = 0;
    if (inputState.forward) localMoveZ -= 1;
    if (inputState.backward) localMoveZ += 1;
    if (inputState.left) localMoveX -= 1;
    if (inputState.right) localMoveX += 1;
    
    const localMoveVector = new THREE.Vector3(localMoveX, 0, localMoveZ);

    if (localMoveVector.lengthSq() > 1.1) {
      localMoveVector.normalize();
    }

    const rotationYaw = cameraAngles.current.horizontal + Math.PI;
    worldMoveVector = localMoveVector.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), rotationYaw);
    worldMoveVector.multiplyScalar(speed * delta);

    return currentPos.clone().add(worldMoveVector);
  }, []);
  
  // Chargement du modèle avec cache
  useEffect(() => {
    if (!shouldRender) return;
    
    let isMounted = true;
    
    const loadModel = async () => {
      try {
        // Loading optimized model
        const instance = await createInstance(modelPath);
        
        if (!isMounted) {
          instance.dispose();
          return;
        }
        
        // Configuration du modèle selon la classe
        const scaleMap: Record<string, number> = {
          'Paladin': 1.5,
          'Erika': 0.015,
          'Vampire': 0.01,
          'ibot': 0.015,
          'xbot': 0.013,
          'Viking': 0.012,
          'Ezreal': 0.00100
        };
        
        const positionYMap: Record<string, number> = {
          'Paladin': 0.3,
          'Erika': -1.3,
          'Vampire': -1.1,
          'ibot': -1.3,
          'xbot': -1.3,
          'Viking': -1.1,
          'Ezreal': -1.3
        };
        
        const scale = scaleMap[characterClass] || 1.0;
        const posY = positionYMap[characterClass] || 0;
        
        instance.mesh.scale.setScalar(scale);
        instance.mesh.position.set(0, posY, 0);
        
        // Configurer les ombres si activées
        if (shouldCastShadows) {
          instance.mesh.castShadow = true;
          instance.mesh.receiveShadow = true;
        }
        
        setModelInstance(instance);
        setModelLoaded(true);
        
        if (group.current) {
          group.current.add(instance.mesh);
        }
        
        // Jouer l'animation idle si disponible
        if (instance.animations['idle']) {
          instance.animations['idle'].reset().fadeIn(0.3).play();
          setCurrentAnimation('idle');
        }
        
        // Optimized model loaded
        
      } catch (error) {
        console.error(`❌ Failed to load optimized model ${characterClass}:`, error);
        
        if (isMounted) {
          // Fallback vers un cube simple
          const fallbackGeometry = new THREE.BoxGeometry(1, 2, 1);
          const fallbackMaterial = new THREE.MeshBasicMaterial({ color: 0xff0000 });
          const fallbackMesh = new THREE.Mesh(fallbackGeometry, fallbackMaterial);
          
          const fallbackInstance: ModelInstance = {
            mesh: fallbackMesh,
            animations: {},
            dispose: () => {
              fallbackGeometry.dispose();
              fallbackMaterial.dispose();
            }
          };
          
          setModelInstance(fallbackInstance);
          setModelLoaded(true);
          
          if (group.current) {
            group.current.add(fallbackMesh);
          }
        }
      }
    };
    
    loadModel();
    
    return () => {
      isMounted = false;
      if (modelInstance) {
        if (group.current) {
          group.current.remove(modelInstance.mesh);
        }
        modelInstance.dispose();
        releaseModel(modelPath);
      }
    };
  }, [modelPath, characterClass, shouldRender, shouldCastShadows]);
  
  // Animation avec useCallback optimisé
  const playAnimation = useCallback((name: string, crossfadeDuration = 0.3) => {
    if (!modelInstance?.mixer || !modelInstance.animations[name]) {
      return;
    }
    
    const targetAction = modelInstance.animations[name];
    const currentAction = modelInstance.animations[currentAnimation];
    
    if (currentAction && currentAction !== targetAction) {
      currentAction.fadeOut(crossfadeDuration);
    }
    
    targetAction.reset()
              .setEffectiveTimeScale(1)
              .setEffectiveWeight(1)
              .fadeIn(crossfadeDuration)
              .play();
              
    setCurrentAnimation(name);
  }, [modelInstance, currentAnimation]);
  
  // Gestion des événements de souris pour joueur local
  useEffect(() => {
    if (!isLocalPlayer) return;
    
    const handlePointerLockChange = () => {
      isPointerLocked.current = document.pointerLockElement === document.body;
      if (isPointerLocked.current) {
        document.body.classList.add('cursor-locked');
      } else {
        document.body.classList.remove('cursor-locked');
      }
    };
    
    const handleMouseMove = (e: MouseEvent) => {
      if (!isPointerLocked.current || !isLocalPlayer) return;
      
      cameraAngles.current.horizontal -= e.movementX * CAMERA_SENSITIVITY;
      cameraAngles.current.vertical += e.movementY * CAMERA_SENSITIVITY * 0.5;
      
      const maxVerticalRotation = Math.PI / 2.2;
      cameraAngles.current.vertical = Math.max(-maxVerticalRotation, Math.min(maxVerticalRotation, cameraAngles.current.vertical));
      
      localRotationRef.current.y = cameraAngles.current.horizontal + Math.PI;
      
      if (onRotationChange) {
        onRotationChange(localRotationRef.current);
      }
    };
    
    const handleMouseWheel = (e: WheelEvent) => {
      if (!isLocalPlayer || isEmoteWheelOpen) return;
      
      const zoomSpeed = 0.8;
      const zoomChange = Math.sign(e.deltaY) * zoomSpeed;
      const minZoom = 2.0;
      const maxZoom = 12.0;
      targetZoom.current = Math.max(minZoom, Math.min(maxZoom, targetZoom.current + zoomChange));
    };
    
    const handleCanvasClick = (event: MouseEvent) => {
      if (!isPointerLocked.current) {
        const target = event.target as HTMLElement;
        
        if (target.tagName === 'BUTTON' || 
            target.tagName === 'INPUT' || 
            target.closest('button') ||
            target.closest('.ui-button') ||
            target.closest('.debug-panel') ||
            target.closest('[data-no-pointer-lock]')) {
          return;
        }
        
        document.body.requestPointerLock();
      }
    };
    
    document.addEventListener('pointerlockchange', handlePointerLockChange);
    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('wheel', handleMouseWheel);
    document.addEventListener('click', handleCanvasClick);
    
    return () => {
      document.removeEventListener('pointerlockchange', handlePointerLockChange);
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('wheel', handleMouseWheel);
      document.removeEventListener('click', handleCanvasClick);
    };
  }, [isLocalPlayer, onRotationChange, isEmoteWheelOpen]);
  
  // Boucle de rendu optimisée
  useFrame((state, delta) => {
    if (!shouldRender || !group.current || !modelLoaded) return;
    
    const dt = Math.min(delta, 1 / 30);
    
    // Mettre à jour les métriques de performance
    PerformanceManager.updateMetrics(delta);
    
    // Mise à jour du mixer d'animation
    if (modelInstance?.mixer) {
      modelInstance.mixer.update(dt);
    }
    
    if (isLocalPlayer) {
      dataRef.current = playerData;
      
      if (currentInput) {
        // Prédiction de mouvement client
        const predictedPosition = calculateClientMovement(
          localPositionRef.current,
          localRotationRef.current,
          currentInput,
          SERVER_TICK_DELTA
        );
        localPositionRef.current.copy(predictedPosition);
        
        // Réconciliation avec le serveur
        const serverPosition = new THREE.Vector3(dataRef.current.position.x, dataRef.current.position.y, dataRef.current.position.z);
        const unflippedServerPosition = serverPosition.clone();
        unflippedServerPosition.x *= -1;
        unflippedServerPosition.z *= -1;
        
        const positionError = localPositionRef.current.distanceTo(unflippedServerPosition);
        if (positionError > POSITION_RECONCILE_THRESHOLD) {
          localPositionRef.current.lerp(serverPosition, RECONCILE_LERP_FACTOR);
        }
        
        // Appliquer la position
        group.current.position.copy(localPositionRef.current);
        
        // Rotation visuelle
        const targetVisualYaw = cameraAngles.current.horizontal + Math.PI;
        const targetVisualRotation = new THREE.Euler(0, targetVisualYaw, 0, 'YXZ');
        const targetVisualQuat = new THREE.Quaternion().setFromEuler(targetVisualRotation);
        
        group.current.quaternion.slerp(targetVisualQuat, Math.min(1, dt * 10));
      }
      
      // Gestion de la caméra
      zoomLevel.current += (targetZoom.current - zoomLevel.current) * Math.min(1, dt * 6);
      
      const playerPosition = localPositionRef.current;
      const distance = zoomLevel.current;
      const horizontalAngle = cameraAngles.current.horizontal;
      const verticalAngle = cameraAngles.current.vertical;
      
      const horizontalDistance = distance * Math.cos(verticalAngle);
      const cameraX = playerPosition.x + Math.sin(horizontalAngle) * horizontalDistance;
      const cameraY = playerPosition.y + CAMERA_HEIGHT + Math.sin(verticalAngle) * distance;
      const cameraZ = playerPosition.z + Math.cos(horizontalAngle) * horizontalDistance;
      
      const targetCameraPosition = new THREE.Vector3(cameraX, cameraY, cameraZ);
      camera.position.lerp(targetCameraPosition, Math.min(1, dt * 12));
      
      const lookAtTarget = playerPosition.clone().add(new THREE.Vector3(0, CAMERA_HEIGHT, 0));
      camera.lookAt(lookAtTarget);
      
    } else {
      // Joueur distant - interpolation simple
      const serverPosition = new THREE.Vector3(playerData.position.x, playerData.position.y, playerData.position.z);
      const targetRotation = new THREE.Euler(0, playerData.rotation.y, 0, 'YXZ');
      
      group.current.position.lerp(serverPosition, Math.min(1, dt * 10));
      group.current.quaternion.slerp(
        new THREE.Quaternion().setFromEuler(targetRotation),
        Math.min(1, dt * 8)
      );
    }
  });
  
  // Gestion des animations serveur
  useEffect(() => {
    if (!modelInstance?.animations || Object.keys(modelInstance.animations).length === 0) return;
    
    const serverAnim = playerData.currentAnimation;
    if (serverAnim && serverAnim !== currentAnimation && modelInstance.animations[serverAnim]) {
      playAnimation(serverAnim, 0.2);
    }
  }, [playerData.currentAnimation, modelInstance?.animations, currentAnimation, playAnimation]);
  
  // Gestion des emotes
  useEffect(() => {
    if (isLocalPlayer && localEmote && localEmote !== "" && modelInstance?.animations[localEmote]) {
      playAnimation(localEmote, 0.2);
    }
  }, [isLocalPlayer, localEmote, modelInstance?.animations, playAnimation]);
  
  useEffect(() => {
    if (!isLocalPlayer && remoteEmote && remoteEmote !== "" && modelInstance?.animations[remoteEmote]) {
      playAnimation(remoteEmote, 0.2);
    }
  }, [isLocalPlayer, remoteEmote, modelInstance?.animations, playAnimation]);
  

  const Familiars = useMemo(() => {
    if (!customization || !customization.accessories || customization.accessories === '[]') {
      return null;
    }

    try {
      const familiars = JSON.parse(customization.accessories);
      if (!Array.isArray(familiars) || familiars.length === 0) {
        return null;
      }

      return familiars.map((familiar: any, index: number) => {
        const { type, color, size = 1, position = { x: 0, y: 0, z: 0 }, behavior = 'orbit' } = familiar;
        
        const getFamiliarConfig = () => {
          const baseSize = size * 0.3;
          
          switch (type) {
            case 'fire':
              return {
                color: color || '#e74c3c',
                position: [position.x + 1.5, position.y + 1.2, position.z],
                scale: baseSize,
                material: 'fire'
              };
            case 'ice':
              return {
                color: color || '#3498db',
                position: [position.x - 1.5, position.y + 1.2, position.z],
                scale: baseSize,
                material: 'ice'
              };
            case 'lightning':
              return {
                color: color || '#f1c40f',
                position: [position.x, position.y + 1.5, position.z + 1.5],
                scale: baseSize,
                material: 'lightning'
              };
            default:
              return {
                color: color || '#95a5a6',
                position: [position.x, position.y + 1, position.z],
                scale: baseSize,
                material: 'default'
              };
          }
        };

        const config = getFamiliarConfig();

        return (
          <OptimizedFamiliarCube
            key={`${type}-${index}`}
            position={config.position as [number, number, number]}
            color={config.color}
            scale={config.scale}
            material={config.material}
            behavior={behavior}
            index={index}
          />
        );
      });
    } catch (error) {
      console.warn('Failed to parse familiars:', customization.accessories, error);
      return null;
    }
  }, [customization?.accessories]);

  // Ne pas rendre si trop loin
  if (!shouldRender) {
    return null;
  }

  return (
    <group ref={group} castShadow>
      {/* Familiers */}
      {Familiars}
      
      {/* Nom du joueur */}
      {modelLoaded && (
        <Html position={[0, 2.5, 0]} center distanceFactor={10}>
          <div style={{ 
            color: 'white', 
            fontSize: '14px', 
            fontWeight: 'bold', 
            textShadow: '1px 1px 2px rgba(0,0,0,0.8)',
            pointerEvents: 'none' 
          }}>
            {playerData.username}
          </div>
        </Html>
      )}
    </group>
  );
});

OptimizedPlayer.displayName = 'OptimizedPlayer';