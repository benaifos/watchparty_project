/**
 * Player.tsx
 * 
 * Component responsible for rendering and controlling individual player entities:
 * 
 * Key functionality:
 * - Handles 3D character model rendering with appropriate animations
 * - Implements physics-based player movement and collision detection
 * - Manages player state synchronization in multiplayer environment
 * - Processes user input for character control (keyboard/mouse)
 * - Handles different player classes with unique visual appearances
 * - Distinguishes between local player (user-controlled) and remote players
 * 
 * Props:
 * - playerClass: Determines visual appearance and possibly abilities
 * - username: Unique identifier displayed above character
 * - position: Initial spawn coordinates
 * - color: Optional custom color for character
 * - isLocal: Boolean determining if this is the user-controlled player
 * - socketId: Unique network identifier for player synchronization
 * 
 * Technical implementation:
 * - Uses React Three Fiber for 3D rendering within React
 * - Implements Rapier physics for movement and collision
 * - Manages socket.io communication for multiplayer state sync
 * - Handles animation state management for character model
 * 
 * Related files:
 * - GameScene.tsx: Parent component that instantiates players
 * - PlayerUI.tsx: UI overlay for player status information
 * - Server socket handlers: For network state synchronization
 */

import React, { useRef, useEffect, useState, useCallback, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useAnimations, Html, Sphere } from '@react-three/drei';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { PlayerData, InputState, PlayerCustomization } from '../generated';
import { lodManager } from '../utils/LODManager';
import FamiliarPet3D from './FamiliarPet3D';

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
  // Emote animations - only the ones that exist
  WAVE: 'wave',
  CLAPPING: 'clapping',
  VICTORY: 'victory',
  THINKING: 'thinking',
  DANCE: 'hip-hop-dance',
  // Nouvelles emotes de la boutique
  KAWAI: 'kawai',
  CHEERING: 'cheering',
  BREAKDANCE: 'breakDance',
  SILLYDANCE: 'sillyDance',
  CAPOEIRA: 'capoeira',
};

// --- Client-side Constants ---
const PLAYER_SPEED = 15.0; // Match server logic
const SPRINT_MULTIPLIER = 1.8; // Match server logic

// Helper function to check if current animation is an emote
const isEmoteAnimation = (animationName: string): boolean => {
  const emoteAnimations = [
    ANIMATIONS.WAVE, ANIMATIONS.CLAPPING, ANIMATIONS.VICTORY, 
    ANIMATIONS.THINKING, ANIMATIONS.DANCE, ANIMATIONS.KAWAI,
    ANIMATIONS.CHEERING, ANIMATIONS.BREAKDANCE, ANIMATIONS.SILLYDANCE,
    ANIMATIONS.CAPOEIRA
  ];
  return emoteAnimations.includes(animationName);
};

// --- Client-side Prediction Constants ---
const SERVER_TICK_RATE = 60; // Assuming server runs at 60Hz
const SERVER_TICK_DELTA = 1 / SERVER_TICK_RATE; // Use this for prediction
const POSITION_RECONCILE_THRESHOLD = 0.4;
const ROTATION_RECONCILE_THRESHOLD = 0.1; // Radians
const RECONCILE_LERP_FACTOR = 0.15;

// --- Camera Constants ---
const CAMERA_DISTANCE = 6; // Distance from player
const CAMERA_HEIGHT = 2; // Height offset above player
const CAMERA_SENSITIVITY = 0.002; // Mouse sensitivity

interface PlayerProps {
  playerData: PlayerData;
  isLocalPlayer: boolean;
  onRotationChange?: (rotation: THREE.Euler) => void;
  currentInput?: InputState; // Prop to receive current input for local player
  isDebugArrowVisible?: boolean; // Prop to control debug arrow visibility
  enableShadows?: boolean; // NEW: Add optional prop
  /**
   * Nom de l'emote à jouer (prioritaire sur l'input)
   */
  localEmote?: string;
  /**
   * Nom de l'emote à jouer pour les joueurs distants
   */
  remoteEmote?: string;
  /**
   * Callback pour arrêter une emote
   */
  onEmoteSelect?: (emoteName: string) => void;
  /**
   * Indique si la roue d'emotes est ouverte
   */
  isEmoteWheelOpen?: boolean;
  /**
   * Données de personnalisation du joueur
   */
  customization?: PlayerCustomization | null;
  /**
   * Nombre total de joueurs (pour l'optimisation LOD)
   */
  totalPlayerCount?: number;
}

// --- Familiar Cube Component (moved outside Player component) ---
const FamiliarCube: React.FC<{
  position: [number, number, number];
  color: string;
  scale: number;
  material: string;
  behavior: string;
  index: number;
}> = ({ position, color, scale, material, behavior, index }) => {
  const meshRef = useRef<THREE.Mesh>(null);
  
  // Animation for floating familiars
  useFrame((state) => {
    if (meshRef.current) {
      const time = state.clock.getElapsedTime();
      const offset = index * 0.5; // Stagger animation for multiple familiars
      
      // Floating animation
      meshRef.current.position.y = position[1] + Math.sin(time + offset) * 0.2;
      
      // Rotation animation
      meshRef.current.rotation.x = Math.sin(time * 0.5 + offset) * 0.3;
      meshRef.current.rotation.y = time + offset;
      meshRef.current.rotation.z = Math.cos(time * 0.3 + offset) * 0.2;
      
      // Orbit behavior
      if (behavior === 'orbit') {
        const orbitRadius = 1.5;
        const orbitSpeed = 0.5;
        meshRef.current.position.x = position[0] + Math.cos(time * orbitSpeed + offset) * orbitRadius;
        meshRef.current.position.z = position[2] + Math.sin(time * orbitSpeed + offset) * orbitRadius;
      }
    }
  });

  const getMaterial = () => {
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
      case 'shadow':
        return (
          <meshStandardMaterial 
            color={baseColor}
            transparent={true}
            opacity={0.7}
            roughness={0.8}
            metalness={0.1}
          />
        );
      case 'nature':
        return (
          <meshStandardMaterial 
            color={baseColor}
            roughness={0.3}
            metalness={0.1}
          />
        );
      case 'crystal':
        return (
          <meshPhysicalMaterial 
            color={baseColor}
            transmission={0.6}
            thickness={0.3}
            roughness={0.05}
            metalness={0.9}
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
  };

  return (
    <mesh
      ref={meshRef}
      position={position}
      scale={[scale, scale, scale]}
      castShadow
      receiveShadow
    >
      <boxGeometry args={[1, 1, 1]} />
      {getMaterial()}
    </mesh>
  );
};

export const Player = React.memo(({ 
  playerData, 
  isLocalPlayer, 
  onRotationChange, 
  currentInput, 
  isDebugArrowVisible = false,
  enableShadows = true, // Default to true for backward compatibility
  localEmote = "",
  remoteEmote = "",
  onEmoteSelect,
  isEmoteWheelOpen = false,
  customization = null,
  totalPlayerCount = 1
}: PlayerProps) => {
  const group = useRef<THREE.Group>(null!);
  const { camera } = useThree();
  const dataRef = useRef<PlayerData>(playerData);
  // Use customization skin if available, fallback to playerData.characterClass
  // Use useMemo to recalculate when customization changes
  const characterClass = useMemo(() => 
    customization?.skinId || playerData.characterClass || 'ibot',
    [customization?.skinId, playerData.characterClass]
  );
  
  // Model management
  const [modelLoaded, setModelLoaded] = useState(false);
  const [model, setModel] = useState<THREE.Group | null>(null);
  const [mixer, setMixer] = useState<THREE.AnimationMixer | null>(null);
  const [animations, setAnimations] = useState<Record<string, THREE.AnimationAction>>({});
  const [currentAnimation, setCurrentAnimation] = useState<string>(ANIMATIONS.IDLE);
  
  // --- Client Prediction State ---
  const localPositionRef = useRef<THREE.Vector3>(new THREE.Vector3(playerData.position.x, playerData.position.y, playerData.position.z));
  const localRotationRef = useRef<THREE.Euler>(new THREE.Euler(0, 0, 0, 'YXZ'));
  const debugArrowRef = useRef<THREE.ArrowHelper | null>(null);
  
  // Smoothed position for visual rendering (reduces lateral movement jitter)
  const smoothedPositionRef = useRef<THREE.Vector3>(new THREE.Vector3(playerData.position.x, playerData.position.y, playerData.position.z));
  
  // Collision system removed
  
  // Camera control variables
  const isPointerLocked = useRef(false);
  const zoomLevel = useRef(CAMERA_DISTANCE);
  const targetZoom = useRef(CAMERA_DISTANCE);
  
  // Third-person camera variables (spherical coordinates)
  const cameraAngles = useRef({ 
    horizontal: 0, // Angle around player (azimuth)
    vertical: Math.PI / 6 // Angle above player (elevation) - start slightly above
  });
  
  // Ref to track if animations have been loaded already - REMOVED - no longer needed
  // const animationsLoadedRef = useRef(false);
  
  // Main character model path
  const mainModelPath = characterClass === 'Paladin' 
    ? '/models/paladin/paladin.fbx'
    : characterClass === 'Erika'
    ? '/models/erika/erika.fbx'
    : characterClass === 'Vampire'
    ? '/models/vampire/vampire.fbx'
    : characterClass === 'ibot'
    ? '/models/ibot/ibot.fbx'
    : characterClass === 'Viking'
    ? '/models/viking/viking.fbx'
    : characterClass === 'Ezreal'
    ? '/models/ezreal/ezreal.fbx'
    : characterClass === 'Kachujin'
    ? '/models/kachujin/kachujin.fbx'
    : characterClass === 'xbot'
    ? '/models/xbot/xbot.fbx'
    : characterClass === 'Ganfaul'
    ? '/models/ganfaul/ganfaul.fbx'
    : characterClass === 'Nightshade'
    ? '/models/nightshade/nightshade.fbx'
    : characterClass === 'Warrok'
    ? '/models/warrok/warrok.fbx'
    : '/models/ibot/ibot.fbx'; // Default to ibot

  // --- State variables ---
  const pointLightRef = useRef<THREE.PointLight>(null!);

  // --- Client-Side Movement Calculation (Simplified Third-Person) ---
  const calculateClientMovement = useCallback((currentPos: THREE.Vector3, currentRot: THREE.Euler, inputState: InputState, delta: number): THREE.Vector3 => {
    // Skip if no movement input
    if (!inputState.forward && !inputState.backward && !inputState.left && !inputState.right) {
      return currentPos;
    }

    let worldMoveVector = new THREE.Vector3();
    const speed = inputState.sprint ? PLAYER_SPEED * SPRINT_MULTIPLIER : PLAYER_SPEED;

    // 1. Calculate local movement vector based on WASD
    let localMoveX = 0;
    let localMoveZ = 0;
    if (inputState.forward) localMoveZ -= 1;
    if (inputState.backward) localMoveZ += 1;
    if (inputState.left) localMoveX -= 1;
    if (inputState.right) localMoveX += 1;
    
    const localMoveVector = new THREE.Vector3(localMoveX, 0, localMoveZ);

    // Normalize if diagonal movement
    if (localMoveVector.lengthSq() > 1.1) {
      localMoveVector.normalize();
    }

    // 2. Use the same rotation as the player's visual direction (away from camera)
    const rotationYaw = cameraAngles.current.horizontal + Math.PI;

    // 3. Rotate the LOCAL movement vector by the player YAW to get the WORLD direction
    worldMoveVector = localMoveVector.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), rotationYaw);

    // 4. Scale by speed and delta time
    worldMoveVector.multiplyScalar(speed * delta);

    // 5. Calculate the final position
    const finalPosition = currentPos.clone().add(worldMoveVector);

    return finalPosition;
  }, []);

  // --- Effect for model loading ---
  useEffect(() => {
    if (!playerData) return; // Guard clause
    
    // Variables locales pour capturer les références dans ce cycle d'effet
    let currentModel: THREE.Group | null = null;
    let currentMixer: THREE.AnimationMixer | null = null;
    
    const loader = new FBXLoader();

    loader.load(
      mainModelPath,
      (fbx) => {
        // Model loaded successfully
        
        // Check if the model is properly loaded
        if (!fbx || typeof fbx.traverse !== 'function') {
          console.error(`[Player Model Effect ${playerData.username}] Model loaded but is invalid:`, fbx);
          return;
        }
        
        // Model animations loaded
        
        // Simplified: Just add the model, setup scale, shadows etc.
        if (characterClass === 'Paladin') {
          fbx.scale.setScalar(1.5); // Paladin scale multiplied by 1.5
        } else if (characterClass === 'Erika') {
          fbx.scale.setScalar(0.015); // Erika scale
        } else if (characterClass === 'Vampire') {
          fbx.scale.setScalar(0.01); // Vampire scale unchanged
        } else if (characterClass === 'ibot') {
          fbx.scale.setScalar(0.015); // ibot scale multiplied by 1.5
        } else if (characterClass === 'Viking') {
          fbx.scale.setScalar(0.012); // Viking scale adjusted to 0.012
        } else if (characterClass === 'Ezreal') {
          fbx.scale.setScalar(0.00100); // Ezreal scale - increased for better texture rendering
        } else if (characterClass === 'Kachujin') {
          fbx.scale.setScalar(0.013); // Kachujin scale - divided by 4
        } else if (characterClass === 'xbot') {
          fbx.scale.setScalar(0.013); // xbot scale - divided by 4
        } else if (characterClass === 'Ganfaul') {
          fbx.scale.setScalar(0.013); // Ganfaul scale - divided by 4
        } else if (characterClass === 'Nightshade') {
          fbx.scale.setScalar(0.013); // Nightshade scale - divided by 4
        } else if (characterClass === 'Warrok') {
          fbx.scale.setScalar(0.02); // Warrok scale - divided by 12 (original / 4 then / 3)
        }
        
        // Supprimer les lumières embarquées du Wizard qui causent l'éclairage blanc excessif
        // DÉSACTIVÉ - Le modèle Wizard a des problèmes de traverse
        // if (characterClass === 'Wizard' && fbx) {
        //   // Code de suppression des lumières désactivé
        // }
        fbx.position.set(0, 0, 0);
        // REMOVED TRAVERSE for setting castShadow/receiveShadow to avoid potential errors

        // Stocker dans la variable locale ET dans l'état
        currentModel = fbx;
        setModel(fbx); 
        
        if (group.current) {
          group.current.add(fbx);
          // Apply position adjustment after adding to group based on scale
          // All characters lowered by additional -0.2 units
          if (characterClass === 'Paladin') {
            fbx.position.y = 0.3; // Lowered by -0.2 for scale 1.5
          } else if (characterClass === 'Erika') {
            fbx.position.y = -1.3; // Lowered by -0.2 for scale 0.015
          } else if (characterClass === 'ibot') {
            fbx.position.y = -1.3; // Lowered by -0.2 for scale 0.015
          } else if (characterClass === 'Viking') {
            fbx.position.y = -1.1; // Lowered by -0.2 for scale 0.012
          } else if (characterClass === 'Vampire') {
            fbx.position.y = -1.1; // Lowered by -0.2 for scale 0.01
          } else if (characterClass === 'Ezreal') {
            fbx.position.y = -1.3; // Lowered by -0.2 for scale 0.015 (same as iBot)
          } else if (characterClass === 'Kachujin') {
            fbx.position.y = -1.3; // Lowered for smaller scale
          } else if (characterClass === 'xbot') {
            fbx.position.y = -1.3; // Lowered for smaller scale
          } else if (characterClass === 'Ganfaul') {
            fbx.position.y = -1.3; // Lowered for smaller scale
          } else if (characterClass === 'Nightshade') {
            fbx.position.y = -1.3; // Lowered for smaller scale
          } else if (characterClass === 'Warrok') {
            fbx.position.y = -1.3; // Lowered for smaller scale
          }
          
          // --- Light removal disabled to fix lighting issues ---
          // The embedded light removal was causing traverse errors and lighting problems
          // Keeping the lights in the model should improve overall lighting 

        } 
        
        const newMixer = new THREE.AnimationMixer(fbx);
        // Stocker dans la variable locale ET dans l'état
        currentMixer = newMixer;
        setMixer(newMixer);
        setModelLoaded(true);
        
        // Charger les animations immédiatement après la création du mixer
        // Loading animations for character
        loadAnimations(newMixer, fbx);
        
        // Initialize local refs for local player
        if (isLocalPlayer) {
          // Position initiale normale
          localPositionRef.current.set(playerData.position.x, playerData.position.y, playerData.position.z);
          smoothedPositionRef.current.set(playerData.position.x, playerData.position.y, playerData.position.z);
          localRotationRef.current.set(0, playerData.rotation.y, 0, 'YXZ');
          
          // No more physics initialization needed (Pure Raycasting)
        }
      },
      (progress) => { /* Optional progress log */ },
      (error: any) => {
        console.error(`[Player Model Effect ${playerData.username}] Error loading model ${mainModelPath}:`, error);
        console.error(`[Player Model Effect ${playerData.username}] Error details:`, {
          characterClass,
          mainModelPath,
          errorType: error?.type,
          errorMessage: error?.message,
          errorStack: error?.stack
        });
        
        // Create a fallback cube if model loading fails
        console.warn(`[Player Model Effect ${playerData.username}] Creating fallback cube for ${characterClass}`);
        const fallbackGeometry = new THREE.BoxGeometry(1, 2, 1);
        const fallbackMaterial = new THREE.MeshBasicMaterial({ color: 0xff0000 });
        const fallbackCube = new THREE.Mesh(fallbackGeometry, fallbackMaterial);
        fallbackCube.name = `fallback-${characterClass}`;
        
        // Create a group to hold the fallback cube (to match the expected Group type)
        const fallbackGroup = new THREE.Group();
        fallbackGroup.name = `fallback-group-${characterClass}`;
        fallbackGroup.add(fallbackCube);
        
        // Apply scale based on character class
        if (characterClass === 'Paladin') {
          fallbackGroup.scale.setScalar(1.5);
        } else if (characterClass === 'Erika') {
          fallbackGroup.scale.setScalar(0.015);
        } else if (characterClass === 'Vampire') {
          fallbackGroup.scale.setScalar(0.01);
        } else if (characterClass === 'ibot') {
          fallbackGroup.scale.setScalar(0.015);
        } else if (characterClass === 'Viking') {
          fallbackGroup.scale.setScalar(0.012);
        } else if (characterClass === 'Ezreal') {
          fallbackGroup.scale.setScalar(0.00100);
        } else if (characterClass === 'Kachujin') {
          fallbackGroup.scale.setScalar(0.00375);
        } else if (characterClass === 'xbot') {
          fallbackGroup.scale.setScalar(0.00375);
        } else if (characterClass === 'Ganfaul') {
          fallbackGroup.scale.setScalar(0.00375);
        } else if (characterClass === 'Nightshade') {
          fallbackGroup.scale.setScalar(0.00375);
        } else if (characterClass === 'Warrok') {
          fallbackGroup.scale.setScalar(0.00125);
        }
        
        fallbackGroup.position.set(0, 0, 0);
        
        // Store and add the fallback model
        currentModel = fallbackGroup;
        setModel(fallbackGroup);
        
        if (group.current) {
          group.current.add(fallbackGroup);
          // Apply position adjustment
          if (characterClass === 'Paladin') {
            fallbackGroup.position.y = 0.3;
          } else if (characterClass === 'Erika') {
            fallbackGroup.position.y = -1.3;
          } else if (characterClass === 'ibot') {
            fallbackGroup.position.y = -1.3;
          } else if (characterClass === 'Viking') {
            fallbackGroup.position.y = -1.1;
          } else if (characterClass === 'Vampire') {
            fallbackGroup.position.y = -1.1;
          } else if (characterClass === 'Ezreal') {
            fallbackGroup.position.y = -1.3;
          } else if (characterClass === 'Kachujin') {
            fallbackGroup.position.y = -1.3;
          } else if (characterClass === 'xbot') {
            fallbackGroup.position.y = -1.3;
          } else if (characterClass === 'Ganfaul') {
            fallbackGroup.position.y = -1.3;
          } else if (characterClass === 'Nightshade') {
            fallbackGroup.position.y = -1.3;
          } else if (characterClass === 'Warrok') {
            fallbackGroup.position.y = -1.3;
          }
        }
        
        setModelLoaded(true);
        
        // Initialize local refs for local player
        if (isLocalPlayer) {
          // Position initiale normale
          localPositionRef.current.set(playerData.position.x, playerData.position.y, playerData.position.z);
          smoothedPositionRef.current.set(playerData.position.x, playerData.position.y, playerData.position.z);
          localRotationRef.current.set(0, playerData.rotation.y, 0, 'YXZ');
          
          // No more physics initialization needed (Pure Raycasting)
        }
      }
    );

    // Cleanup for model loading effect - utilise les variables locales
    return () => {
      // Cleaning up model
      
      if (currentMixer) {
        currentMixer.stopAllAction();
        currentMixer = null;
      }
      
      if (currentModel && group.current) {
        group.current.remove(currentModel);
        // Dispose des ressources si nécessaire
        if (typeof currentModel.traverse === 'function') {
          currentModel.traverse((child) => {
            if (child instanceof THREE.Mesh) {
              if (child.geometry) child.geometry.dispose();
              if (child.material) {
                if (Array.isArray(child.material)) {
                  child.material.forEach(mat => mat.dispose());
                } else {
                  child.material.dispose();
                }
              }
            }
          });
        } else {
          console.warn(`[Player Model Effect ${playerData.username}] currentModel does not have traverse method in cleanup`);
        }
        currentModel = null;
      }
      
      // No more physics cleanup needed (Pure Raycasting)
      
      // Reset des états
      setModel(null);
      setMixer(null);
      setModelLoaded(false);
      // animationsLoadedRef n'est plus nécessaire car les animations sont chargées directement
    };
  }, [mainModelPath, characterClass]); // Depend on model path and character class (which now updates with customization)

  // Collision system removed

  // Simplified useEffect for animations - now loaded directly in main effect
  useEffect(() => {
    // Les animations sont maintenant chargées directement dans le useEffect principal
    // Ce hook est conservé pour la compatibilité mais peut être supprimé plus tard
  }, [mixer, model, characterClass]);

  // Function to load animations - loads from separate files or integrated
  const loadAnimations = (mixerInstance: THREE.AnimationMixer, modelInstance: THREE.Group) => {
    if (!mixerInstance) {
      console.error("Cannot load animations: mixer is not initialized");
      return;
    }
    
    // Loading animations
    
    // Use separate animation files for all models
    loadSeparateAnimationFiles(mixerInstance, modelInstance);
  };

  // Function to play initial idle animation
  const playInitialIdleAnimation = (mixerInstance: THREE.AnimationMixer, newAnimations: Record<string, THREE.AnimationAction>) => {
    // Available animations loaded
    
    // Play idle animation if available
    if (newAnimations['idle']) {
      // Use setTimeout to ensure state update has propagated and mixer is ready
      setTimeout(() => {
        // Check if mixer is still valid (component not unmounted)
        if (mixerInstance && newAnimations['idle']) {
          // Playing initial idle animation
          // Use the local newAnimations reference to be sure it's available
          const idleAction = newAnimations['idle'];
          idleAction.reset()
                    .setEffectiveTimeScale(1)
                    .setEffectiveWeight(1)
                    .fadeIn(0.3)
                    .play();
          setCurrentAnimation('idle');
        }
      }, 100); 
    } else {
      console.error('[Animation Loading] Idle animation not found among loaded animations! Player might not animate initially.');
      // If no idle animation, try to play the first available animation
      const firstAnimName = Object.keys(newAnimations)[0];
      if (firstAnimName) {
        // Playing first available animation
        setTimeout(() => {
          if (mixerInstance && newAnimations[firstAnimName]) {
            const firstAction = newAnimations[firstAnimName];
            firstAction.reset()
                      .setEffectiveTimeScale(1)
                      .setEffectiveWeight(1)
                      .fadeIn(0.3)
                      .play();
            setCurrentAnimation(firstAnimName);
          }
        }, 100);
      }
    }
  };

  // Function to load separate animation files (for Paladin/Wizard models)
  const loadSeparateAnimationFiles = (mixerInstance: THREE.AnimationMixer, modelInstance: THREE.Group) => {
    const animationPaths: Record<string, string> = {};
    const basePath = characterClass === 'Paladin' 
      ? '/models/paladin/' 
      : characterClass === 'Erika'
      ? '/models/wizard/'  // Use Wizard animations for Erika (retargeting)
      : characterClass === 'Vampire'
      ? '/models/wizard/'  // Use Wizard animations for Vampire (retargeting)
      : characterClass === 'ibot'
      ? '/models/wizard/'  // Use Wizard animations for iBot (retargeting)
      : characterClass === 'Viking'
      ? '/models/paladin/'  // Use Paladin animations for Viking (retargeting)
      : characterClass === 'Ezreal'
      ? '/models/wizard/'  // Use Wizard animations for Ezreal (retargeting)
      : characterClass === 'Kachujin'
      ? '/models/wizard/'  // Use Wizard animations for Kachujin (retargeting)
      : characterClass === 'xbot'
      ? '/models/wizard/'  // Use Wizard animations for Xbot (retargeting)
      : characterClass === 'Ganfaul'
      ? '/models/wizard/'  // Use Wizard animations for Ganfaul (retargeting)
      : characterClass === 'Nightshade'
      ? '/models/wizard/'  // Use Wizard animations for Nightshade (retargeting)
      : characterClass === 'Warrok'
      ? '/models/paladin/'  // Use Paladin animations for Warrok (retargeting)
      : '/models/wizard/'; // Default to Wizard animations (now used by Erika)
    
    // Map animation keys to file paths, ensuring exact matching of key names
    const animKeys = {
      idle: characterClass === 'Paladin' ? 'paladin-idle.fbx' : 
            characterClass === 'Erika' ? 'wizard-standing-idle.fbx' :
            characterClass === 'Vampire' ? 'wizard-standing-idle.fbx' :
            characterClass === 'ibot' ? 'wizard-standing-idle.fbx' :
            characterClass === 'Viking' ? 'paladin-idle.fbx' :
            characterClass === 'Ezreal' ? 'wizard-standing-idle.fbx' :
            characterClass === 'Kachujin' ? 'wizard-standing-idle.fbx' :
            characterClass === 'xbot' ? 'wizard-standing-idle.fbx' :
            characterClass === 'Ganfaul' ? 'wizard-standing-idle.fbx' :
            characterClass === 'Nightshade' ? 'wizard-standing-idle.fbx' :
            characterClass === 'Warrok' ? 'paladin-idle.fbx' :
            'wizard-standing-idle.fbx', // Default to Wizard animations (now used by Erika)
      'walk-forward': characterClass === 'Paladin' ? 'paladin-walk-forward.fbx' : 
                     characterClass === 'Erika' ? 'wizard-standing-walk-forward.fbx' :
                     characterClass === 'Vampire' ? 'wizard-standing-walk-forward.fbx' :
                     characterClass === 'ibot' ? 'wizard-standing-walk-forward.fbx' :
                     characterClass === 'Viking' ? 'paladin-walk-forward.fbx' :
                     characterClass === 'Ezreal' ? 'wizard-standing-walk-forward.fbx' :
                     characterClass === 'Kachujin' ? 'wizard-standing-walk-forward.fbx' :
                     characterClass === 'xbot' ? 'wizard-standing-walk-forward.fbx' :
                     characterClass === 'Ganfaul' ? 'wizard-standing-walk-forward.fbx' :
                     characterClass === 'Nightshade' ? 'wizard-standing-walk-forward.fbx' :
                     characterClass === 'Warrok' ? 'paladin-walk-forward.fbx' :
                     'wizard-standing-walk-forward.fbx',
      'walk-back': characterClass === 'Paladin' ? 'paladin-walk-back.fbx' : 
                  characterClass === 'Erika' ? 'wizard-standing-walk-back.fbx' :
                  characterClass === 'Vampire' ? 'wizard-standing-walk-back.fbx' :
                  characterClass === 'ibot' ? 'wizard-standing-walk-back.fbx' :
                  characterClass === 'Viking' ? 'paladin-walk-back.fbx' :
                  characterClass === 'Ezreal' ? 'wizard-standing-walk-back.fbx' :
                  characterClass === 'Kachujin' ? 'wizard-standing-walk-back.fbx' :
                  characterClass === 'xbot' ? 'wizard-standing-walk-back.fbx' :
                  characterClass === 'Ganfaul' ? 'wizard-standing-walk-back.fbx' :
                  characterClass === 'Nightshade' ? 'wizard-standing-walk-back.fbx' :
                  characterClass === 'Warrok' ? 'paladin-walk-back.fbx' :
                  'wizard-standing-walk-back.fbx',
      'walk-left': characterClass === 'Paladin' ? 'paladin-walk-left.fbx' : 
                  characterClass === 'Erika' ? 'wizard-standing-walk-left.fbx' :
                  characterClass === 'Vampire' ? 'wizard-standing-walk-left.fbx' :
                  characterClass === 'ibot' ? 'wizard-standing-walk-left.fbx' :
                  characterClass === 'Viking' ? 'paladin-walk-left.fbx' :
                  characterClass === 'Ezreal' ? 'wizard-standing-walk-left.fbx' :
                  characterClass === 'Kachujin' ? 'wizard-standing-walk-left.fbx' :
                  characterClass === 'xbot' ? 'wizard-standing-walk-left.fbx' :
                  characterClass === 'Ganfaul' ? 'wizard-standing-walk-left.fbx' :
                  characterClass === 'Nightshade' ? 'wizard-standing-walk-left.fbx' :
                  characterClass === 'Warrok' ? 'paladin-walk-left.fbx' :
                  'wizard-standing-walk-left.fbx',
      'walk-right': characterClass === 'Paladin' ? 'paladin-walk-right.fbx' : 
                   characterClass === 'Erika' ? 'wizard-standing-walk-right.fbx' :
                   characterClass === 'Vampire' ? 'wizard-standing-walk-right.fbx' :
                   characterClass === 'ibot' ? 'wizard-standing-walk-right.fbx' :
                   characterClass === 'Viking' ? 'paladin-walk-right.fbx' :
                   characterClass === 'Ezreal' ? 'wizard-standing-walk-right.fbx' :
                   characterClass === 'Kachujin' ? 'wizard-standing-walk-right.fbx' :
                   characterClass === 'xbot' ? 'wizard-standing-walk-right.fbx' :
                   characterClass === 'Ganfaul' ? 'wizard-standing-walk-right.fbx' :
                   characterClass === 'Nightshade' ? 'wizard-standing-walk-right.fbx' :
                   characterClass === 'Warrok' ? 'paladin-walk-right.fbx' :
                   'wizard-standing-walk-right.fbx',
      'run-forward': characterClass === 'Paladin' ? 'paladin-run-forward.fbx' : 
                    characterClass === 'Erika' ? 'wizard-standing-run-forward.fbx' :
                    characterClass === 'Vampire' ? 'wizard-standing-run-forward.fbx' :
                    characterClass === 'ibot' ? 'wizard-standing-run-forward.fbx' :
                    characterClass === 'Viking' ? 'paladin-run-forward.fbx' :
                    characterClass === 'Ezreal' ? 'wizard-standing-run-forward.fbx' :
                    characterClass === 'Kachujin' ? 'wizard-standing-run-forward.fbx' :
                    characterClass === 'xbot' ? 'wizard-standing-run-forward.fbx' :
                    characterClass === 'Ganfaul' ? 'wizard-standing-run-forward.fbx' :
                    characterClass === 'Nightshade' ? 'wizard-standing-run-forward.fbx' :
                    characterClass === 'Warrok' ? 'paladin-run-forward.fbx' :
                    'wizard-standing-run-forward.fbx',
      'run-back': characterClass === 'Paladin' ? 'paladin-run-back.fbx' : 
                 characterClass === 'Erika' ? 'wizard-standing-run-back.fbx' :
                 characterClass === 'Vampire' ? 'wizard-standing-run-back.fbx' :
                 characterClass === 'ibot' ? 'wizard-standing-run-back.fbx' :
                 characterClass === 'Viking' ? 'paladin-run-back.fbx' :
                 characterClass === 'Ezreal' ? 'wizard-standing-run-back.fbx' :
                 characterClass === 'Kachujin' ? 'wizard-standing-run-back.fbx' :
                 characterClass === 'xbot' ? 'wizard-standing-run-back.fbx' :
                 characterClass === 'Ganfaul' ? 'wizard-standing-run-back.fbx' :
                 characterClass === 'Nightshade' ? 'wizard-standing-run-back.fbx' :
                 characterClass === 'Warrok' ? 'paladin-run-back.fbx' :
                 'wizard-standing-run-back.fbx',
      'run-left': characterClass === 'Paladin' ? 'paladin-run-left.fbx' : 
                 characterClass === 'Erika' ? 'wizard-standing-run-left.fbx' :
                 characterClass === 'Vampire' ? 'wizard-standing-run-left.fbx' :
                 characterClass === 'ibot' ? 'wizard-standing-run-left.fbx' :
                 characterClass === 'Viking' ? 'paladin-run-left.fbx' :
                 characterClass === 'Ezreal' ? 'wizard-standing-run-left.fbx' :
                 characterClass === 'Kachujin' ? 'wizard-standing-run-left.fbx' :
                 characterClass === 'xbot' ? 'wizard-standing-run-left.fbx' :
                 characterClass === 'Ganfaul' ? 'wizard-standing-run-left.fbx' :
                 characterClass === 'Nightshade' ? 'wizard-standing-run-left.fbx' :
                 characterClass === 'Warrok' ? 'paladin-run-left.fbx' :
                 'wizard-standing-run-left.fbx',
      'run-right': characterClass === 'Paladin' ? 'paladin-run-right.fbx' : 
                  characterClass === 'Erika' ? 'wizard-standing-run-right.fbx' :
                  characterClass === 'Vampire' ? 'wizard-standing-run-right.fbx' :
                  characterClass === 'ibot' ? 'wizard-standing-run-right.fbx' :
                  characterClass === 'Viking' ? 'paladin-run-right.fbx' :
                  characterClass === 'Ezreal' ? 'wizard-standing-run-right.fbx' :
                  characterClass === 'Kachujin' ? 'wizard-standing-run-right.fbx' :
                  characterClass === 'xbot' ? 'wizard-standing-run-right.fbx' :
                  characterClass === 'Ganfaul' ? 'wizard-standing-run-right.fbx' :
                  characterClass === 'Nightshade' ? 'wizard-standing-run-right.fbx' :
                  characterClass === 'Warrok' ? 'paladin-run-right.fbx' :
                  'wizard-standing-run-right.fbx',
      jump: characterClass === 'Paladin' ? 'paladin-jump.fbx' : 
           characterClass === 'Erika' ? 'wizard-standing-jump.fbx' :
           characterClass === 'Vampire' ? 'wizard-standing-jump.fbx' :
           characterClass === 'ibot' ? 'wizard-standing-jump.fbx' :
           characterClass === 'Viking' ? 'paladin-jump.fbx' :
           characterClass === 'Ezreal' ? 'wizard-standing-jump.fbx' :
           characterClass === 'Kachujin' ? 'wizard-standing-jump.fbx' :
           characterClass === 'xbot' ? 'wizard-standing-jump.fbx' :
           characterClass === 'Ganfaul' ? 'wizard-standing-jump.fbx' :
           characterClass === 'Nightshade' ? 'wizard-standing-jump.fbx' :
           characterClass === 'Warrok' ? 'paladin-jump.fbx' :
           'wizard-standing-jump.fbx',
      attack1: characterClass === 'Paladin' ? 'paladin-attack.fbx' : 
              characterClass === 'Erika' ? 'wizard-standing-1h-magic-attack-01.fbx' :
              characterClass === 'Vampire' ? 'wizard-standing-1h-magic-attack-01.fbx' :
              characterClass === 'ibot' ? 'wizard-standing-1h-magic-attack-01.fbx' :
              characterClass === 'Viking' ? 'paladin-attack.fbx' :
              characterClass === 'Ezreal' ? 'wizard-standing-1h-magic-attack-01.fbx' :
              characterClass === 'Kachujin' ? 'wizard-standing-1h-magic-attack-01.fbx' :
              characterClass === 'xbot' ? 'wizard-standing-1h-magic-attack-01.fbx' :
              characterClass === 'Ganfaul' ? 'wizard-standing-1h-magic-attack-01.fbx' :
              characterClass === 'Nightshade' ? 'wizard-standing-1h-magic-attack-01.fbx' :
              characterClass === 'Warrok' ? 'paladin-attack.fbx' :
              'wizard-standing-1h-magic-attack-01.fbx',
              cast: characterClass === 'Paladin' ? 'paladin-cast.fbx' : 
             characterClass === 'Erika' ? 'wizard-standing-2h-magic-area-attack-02.fbx' :
             characterClass === 'Vampire' ? 'wizard-standing-2h-magic-area-attack-02.fbx' :
             characterClass === 'ibot' ? 'wizard-standing-2h-magic-area-attack-02.fbx' :
             characterClass === 'Viking' ? 'paladin-cast.fbx' :
             characterClass === 'Ezreal' ? 'wizard-standing-2h-magic-area-attack-02.fbx' :
             characterClass === 'Kachujin' ? 'wizard-standing-2h-magic-area-attack-02.fbx' :
             characterClass === 'xbot' ? 'wizard-standing-2h-magic-area-attack-02.fbx' :
             characterClass === 'Ganfaul' ? 'wizard-standing-2h-magic-area-attack-02.fbx' :
             characterClass === 'Nightshade' ? 'wizard-standing-2h-magic-area-attack-02.fbx' :
             characterClass === 'Warrok' ? 'paladin-cast.fbx' :
             'wizard-standing-2h-magic-area-attack-02.fbx',
      damage: characterClass === 'Paladin' ? 'paladin-damage.fbx' : 
             characterClass === 'Erika' ? 'wizard-standing-react-small-from-front.fbx' :
             characterClass === 'Vampire' ? 'wizard-standing-react-small-from-front.fbx' :
             characterClass === 'ibot' ? 'wizard-standing-react-small-from-front.fbx' :
             characterClass === 'Viking' ? 'paladin-damage.fbx' :
             characterClass === 'Ezreal' ? 'wizard-standing-react-small-from-front.fbx' :
             characterClass === 'Kachujin' ? 'wizard-standing-react-small-from-front.fbx' :
             characterClass === 'xbot' ? 'wizard-standing-react-small-from-front.fbx' :
             characterClass === 'Ganfaul' ? 'wizard-standing-react-small-from-front.fbx' :
             characterClass === 'Nightshade' ? 'wizard-standing-react-small-from-front.fbx' :
             characterClass === 'Warrok' ? 'paladin-damage.fbx' :
             'wizard-standing-react-small-from-front.fbx',
      death: characterClass === 'Paladin' ? 'paladin-death.fbx' : 
            characterClass === 'Erika' ? 'wizard-standing-react-death-backward.fbx' :
            characterClass === 'Vampire' ? 'wizard-standing-react-death-backward.fbx' :
            characterClass === 'ibot' ? 'wizard-standing-react-death-backward.fbx' :
            characterClass === 'Viking' ? 'paladin-death.fbx' :
            characterClass === 'Ezreal' ? 'wizard-standing-react-death-backward.fbx' :
            characterClass === 'Kachujin' ? 'wizard-standing-react-death-backward.fbx' :
            characterClass === 'xbot' ? 'wizard-standing-react-death-backward.fbx' :
            characterClass === 'Ganfaul' ? 'wizard-standing-react-death-backward.fbx' :
            characterClass === 'Nightshade' ? 'wizard-standing-react-death-backward.fbx' :
            characterClass === 'Warrok' ? 'paladin-death.fbx' :
            'wizard-standing-react-death-backward.fbx',
      // Emote animations - using actual emote FBX files
      wave: '/models/emotes/wave.fbx',
      clapping: '/models/emotes/clapping.fbx',
      victory: '/models/emotes/victory.fbx',
      thinking: '/models/emotes/thinking.fbx',
      'hip-hop-dance': '/models/emotes/hip-hop-dance.fbx',
      // Nouvelles emotes de la boutique
      kawai: '/models/emotes/kawai.fbx',
      cheering: '/models/emotes/cheering.fbx',
      breakDance: '/models/emotes/breakDance.fbx',
      sillyDance: '/models/emotes/sillyDance.fbx',
      capoeira: '/models/emotes/capoeira.fbx',
    };
    
    // Create animation paths
    Object.entries(animKeys).forEach(([key, filename]) => {
      // Check if the path is already absolute (starts with /)
      if (filename.startsWith('/')) {
        animationPaths[key] = filename;
      } else {
      animationPaths[key] = `${basePath}${filename}`;
      }
    });
    
    const loader = new FBXLoader();
    const newAnimations: Record<string, THREE.AnimationAction> = {};
    let loadedCount = 0;
    const totalCount = Object.keys(animationPaths).length;
    
    // Load each animation
    Object.entries(animationPaths).forEach(([name, path]) => {
      // First check if the file exists
      fetch(path)
        .then(response => {
          if (!response.ok) {
            console.error(`Animation file not found: ${path} (${response.status})`);
            checkCompletedLoading();
            return;
          }
          
          // File exists, proceed with loading
          loadAnimationFile(name, path, mixerInstance, modelInstance);
        })
        .catch(error => {
          console.error(`Network error checking animation file ${path}:`, error);
          checkCompletedLoading();
        });
    });

    // Function to check if all animations are loaded
    const checkCompletedLoading = () => {
      loadedCount++; // Increment here after load attempt (success or fail)
      if (loadedCount === totalCount) {
        const successCount = Object.keys(newAnimations).length;
        if (successCount === totalCount) {
          // All animations loaded successfully
        } else {
           console.warn(`⚠️ Loaded ${successCount}/${totalCount} animations. Some might be missing.`);
        }
        
        // Store all successfully loaded animations in component state
        setAnimations(newAnimations);
        playInitialIdleAnimation(mixerInstance, newAnimations);
      }
    };

    // Function to load an animation file
    const loadAnimationFile = (name: string, path: string, mixerInstance: THREE.AnimationMixer, modelInstance: THREE.Group) => {
      if (!mixerInstance) {
        console.error(`Cannot load animation ${name}: mixer is not initialized`);
        // loadedCount is incremented in checkCompletedLoading call below
        checkCompletedLoading();
        return;
      }
      
      loader.load(
        path,
        (animFbx) => {
          try {
            if (!animFbx.animations || animFbx.animations.length === 0) {
              console.error(`No animations found in ${path}`);
              checkCompletedLoading(); // Call completion even on error
              return;
            }
            
            const clip = animFbx.animations[0];
            // console.log(`Animation "${name}" loaded. Duration: ${clip.duration}s, Tracks: ${clip.tracks.length}`);
            
            // Try to find hierarchy and parent bone
            let rootBoneName = '';
            if (animFbx && typeof animFbx.traverse === 'function') {
            animFbx.traverse((obj) => {
              if (obj.type === 'Bone' && !rootBoneName && obj.parent && obj.parent.type === 'Object3D') {
                rootBoneName = obj.name;
                // console.log(`Found potential root bone for anim ${name}: ${rootBoneName}`);
              }
            });
            } else {
              console.warn(`Animation FBX object for ${name} is not valid for traversal`);
            }
            
            // Apply name to the clip
            clip.name = name;
            
            // Retarget the clip if needed
            const retargetedClip = retargetClip(clip, path, modelInstance);
            
            // Make sure we're in place (remove root motion)
            makeAnimationInPlace(retargetedClip);
            
            const action = mixerInstance.clipAction(retargetedClip);
            newAnimations[name] = action;
            
            // Set loop mode based on animation type
            if (
              name === 'idle' ||
              name.startsWith('walk-') ||
              name.startsWith('run-')
            ) {
              action.setLoop(THREE.LoopRepeat, Infinity);
            } else {
              action.setLoop(THREE.LoopOnce, 1);
              action.clampWhenFinished = true;
            }
            
            // console.log(`✅ Animation "${name}" processed and ready.`);
          } catch (e) {
            console.error(`Error processing animation ${name}:`, e);
          }
          
          checkCompletedLoading(); // Call completion after processing
        },
        (progress) => {
          // Optional: Log animation loading progress for larger files
          // if (progress.total > 1000000) { // Only for large files
          //   console.log(`Loading ${name}: ${Math.round(progress.loaded / progress.total * 100)}%`);
          // }
        },
        (error: any) => {
          console.error(`Error loading animation ${name} from ${path}: ${error.message || 'Unknown error'}`);
          checkCompletedLoading(); // Call completion even on error
        }
      );
    };
  };

  // Improve root motion removal function
  const makeAnimationInPlace = (clip: THREE.AnimationClip) => {
    // console.log(`Making animation "${clip.name}" in-place`);
    
    // Get all position tracks
    const tracks = clip.tracks;
    const positionTracks = tracks.filter(track => track.name.endsWith('.position'));
    
    if (positionTracks.length === 0) {
      // console.log(`No position tracks found in "${clip.name}"`);
      return;
    }
    
    // console.log(`Found ${positionTracks.length} position tracks in "${clip.name}"`);
    
    // Find the root position track (typically the first bone)
    // Common root bone names: Hips, mixamorigHips, root, Armature
    let rootTrack: THREE.KeyframeTrack | undefined;
    const rootNames = ['Hips.position', 'mixamorigHips.position', 'root.position', 'Armature.position', 'Root.position'];
    rootTrack = positionTracks.find(track => rootNames.some(name => track.name.toLowerCase().includes(name.toLowerCase())));

    if (!rootTrack) {
        // If no common root name found, assume the first position track is the root
        rootTrack = positionTracks[0];
        // console.warn(`Using first position track "${rootTrack.name}" as root for in-place conversion for anim "${clip.name}".`);
    } else {
        // console.log(`Using root bone track "${rootTrack.name}" for in-place conversion for anim "${clip.name}"`);
    }
    
    const rootTrackNameBase = rootTrack.name.split('.')[0];

    // Filter out root position tracks to remove root motion
    // Keep only the Y component of the root track if needed for jumps, etc.
    const originalLength = clip.tracks.length;
    clip.tracks = tracks.filter(track => {
        if (track.name.startsWith(`${rootTrackNameBase}.position`)) {
            // Maybe keep Y component in the future if needed, for now remove all XYZ root motion.
            return false; // Remove X, Y, Z root position tracks
        }
        return true; // Keep other tracks
    });
    
    // console.log(`Removed ${originalLength - clip.tracks.length} root motion tracks from "${clip.name}"`);
  };

  // Add a retargetClip function after makeAnimationInPlace
  const retargetClip = (clip: THREE.AnimationClip, sourceModelPath: string, targetModel: THREE.Group) => {
    if (!targetModel) {
      console.warn("Cannot retarget: model not loaded");
      return clip;
    }
    
    // console.log(`Retargeting animation "${clip.name}" from ${sourceModelPath}`);
    
    // Get source file basename (without extension)
    const sourceFileName = sourceModelPath.split('/').pop()?.split('.')[0] || '';
    const targetFileName = mainModelPath.split('/').pop()?.split('.')[0] || '';
    
    if (sourceFileName === targetFileName) {
      // console.log(`Source and target models are the same (${sourceFileName}), no retargeting needed`);
      return clip;
    }
    
    // console.log(`Retargeting from "${sourceFileName}" to "${targetFileName}"`);
    
    // Create a new animation clip
    const newTracks: THREE.KeyframeTrack[] = [];
    
    // Process each track to replace bone names if needed
    clip.tracks.forEach(track => {
      // The track name format is usually "boneName.property"
      const trackNameParts = track.name.split('.');
      if (trackNameParts.length < 2) {
        // console.warn(`Strange track name format: ${track.name}`);
        newTracks.push(track);
        return;
      }
      
      const boneName = trackNameParts[0];
      const property = trackNameParts.slice(1).join('.');
      
      // Try to find corresponding bone in target model
      // Check if we need any bone name mappings from source to target
      let targetBoneName = boneName;
      
      // ** Bone Name Mapping (Example) **
      // If source uses "bip01_" prefix and target uses "mixamorig", map them:
      // if (boneName.startsWith('bip01_')) {
      //   targetBoneName = boneName.replace('bip01_', 'mixamorig');
      // }
      // Add other mappings as needed based on model skeletons
      
      // Add the fixed track
      const newTrackName = `${targetBoneName}.${property}`;
      
      // Only create new track if the name needs to change
      if (newTrackName !== track.name) {
        // console.log(`Remapping track: ${track.name} → ${newTrackName}`);
        
        // Create a new track with same data but new name
        let newTrack: THREE.KeyframeTrack;
        
        if (track instanceof THREE.QuaternionKeyframeTrack) {
          newTrack = new THREE.QuaternionKeyframeTrack(
            newTrackName,
            Array.from(track.times),
            Array.from(track.values)
          );
        } else if (track instanceof THREE.VectorKeyframeTrack) {
          newTrack = new THREE.VectorKeyframeTrack(
            newTrackName,
            Array.from(track.times),
            Array.from(track.values)
          );
        } else {
          // Fallback for NumberKeyframeTrack or others
          newTrack = new THREE.KeyframeTrack(
            newTrackName,
            Array.from(track.times),
            Array.from(track.values)
          );
        }
        
        newTracks.push(newTrack);
      } else {
        newTracks.push(track); // No change needed, push original track
      }
    });
    
    // Create a new animation clip with the fixed tracks
    return new THREE.AnimationClip(
      clip.name,
      clip.duration,
      newTracks,
      clip.blendMode
    );
  };

  // Update playAnimation to have better logging
  const playAnimation = useCallback((name: string, crossfadeDuration = 0.3, loops = 1) => {
    if (!mixer) {
      return; // Ensure mixer exists
    }
    
    if (!animations[name]) {
      // Fallback to idle if requested animation is missing
      if (name !== ANIMATIONS.IDLE && animations[ANIMATIONS.IDLE]) {
        name = ANIMATIONS.IDLE;
      } else {
         return; // Cannot play requested or fallback idle
      }
    }
    
    const targetAction = animations[name];
    const currentAction = animations[currentAnimation];
    
    if (currentAction && currentAction !== targetAction) {
      currentAction.fadeOut(crossfadeDuration);
    }
    
    // Suppress THREE.js warnings about missing bone nodes
    const originalWarn = console.warn;
    console.warn = (...args: any[]) => {
      if (args[0] && typeof args[0] === 'string' && args[0].includes('THREE.PropertyBinding: No target node found for track')) {
        return; // Suppress these specific warnings
      }
      originalWarn.apply(console, args);
    };

    targetAction.reset()
                .setEffectiveTimeScale(1)
                .setEffectiveWeight(1)
                .fadeIn(crossfadeDuration);
                
    // Configure loops for specific animations
    if (loops > 1 || name === 'idle' || name.startsWith('walk-') || name.startsWith('run-')) {
      targetAction.setLoop(THREE.LoopRepeat, loops > 1 ? loops : Infinity);
    } else {
      targetAction.setLoop(THREE.LoopOnce, 1);
    }
    
    targetAction.play();

    // Restore original console.warn
    console.warn = originalWarn;
                
    setCurrentAnimation(name);
  }, [animations, currentAnimation, mixer]); // Add mixer to dependencies

  // --- NEW Effect: Explicitly set shadow props when model is loaded ---
  useEffect(() => {
    if (model && group.current) {
      // console.log(`[Player Shadow Effect ${playerData.username}] Model loaded, traversing group to set shadow props on meshes.`);
      if (typeof group.current.traverse === 'function') {
      group.current.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          // Explicitly set both cast and receive, although cast is the primary goal here
          child.castShadow = true;
          child.receiveShadow = true; 
        }
      });
      } else {
        console.warn(`[Player Shadow Effect ${playerData.username}] group.current does not have traverse method`);
      }
    }
  }, [model]); // Run this effect whenever the model state changes

  // --- NEW Effect: Set shadow props based on enableShadows prop ---
  useEffect(() => {
    if (model && group.current) {
      if (typeof group.current.traverse === 'function') {
        group.current.traverse((child) => {
          if (child instanceof THREE.Mesh) {
            child.castShadow = enableShadows;
            child.receiveShadow = enableShadows;
          }
        });
      }
    }
  }, [model, enableShadows]); // Add enableShadows to dependencies

  // --- Server State Reconciliation --- -> Now handled within useFrame
  // useEffect(() => {
  //   if (!isLocalPlayer || !modelLoaded) return; 

  //   // Update internal ref used by useFrame
  //   dataRef.current = playerData;

  // }, [playerData, isLocalPlayer, modelLoaded]);

  // Update local rotation when App.tsx sends rotation updates
  useEffect(() => {
    if (onRotationChange && isLocalPlayer) {
      // When we receive rotation from App.tsx, update our local ref
      // This keeps Player.tsx and App.tsx in sync
    }
  }, [onRotationChange, isLocalPlayer]);

  // Set up pointer lock for camera control if local player
  useEffect(() => {
    if (!isLocalPlayer) return;
    
    const handlePointerLockChange = () => {
      isPointerLocked.current = document.pointerLockElement === document.body;
      // Add cursor style changes to match legacy implementation
      if (isPointerLocked.current) {
        document.body.classList.add('cursor-locked');
      } else {
        document.body.classList.remove('cursor-locked');
      }
    };
    
    const handleMouseMove = (e: MouseEvent) => {
      if (!isPointerLocked.current || !isLocalPlayer) return;
      
      // Free look mode - direct camera rotation control
      cameraAngles.current.horizontal -= e.movementX * CAMERA_SENSITIVITY;
      cameraAngles.current.vertical += e.movementY * CAMERA_SENSITIVITY * 0.5; // Inverted vertical movement
      
      // Clamp vertical rotation to prevent over-rotation
      const maxVerticalRotation = Math.PI / 2.2; // ~82 degrees
      cameraAngles.current.vertical = Math.max(-maxVerticalRotation, Math.min(maxVerticalRotation, cameraAngles.current.vertical));
      
      // Update player rotation for movement direction
      localRotationRef.current.y = cameraAngles.current.horizontal + Math.PI;
      
      // Notify parent about rotation change
      if (onRotationChange) {
        onRotationChange(localRotationRef.current);
      }
    };
    
    const handleMouseWheel = (e: WheelEvent) => {
      if (!isLocalPlayer) return;
    
    // Don't allow zoom when emote wheel is open
    if (isEmoteWheelOpen) return;
      
      // Third-person camera zoom
      const zoomSpeed = 0.8;
      const zoomChange = Math.sign(e.deltaY) * zoomSpeed;
      const minZoom = 2.0; // Closest zoom
      const maxZoom = 12.0; // Furthest zoom
      targetZoom.current = Math.max(minZoom, Math.min(maxZoom, targetZoom.current + zoomChange));
    };
    
    // Request pointer lock on click (only if not clicking on UI elements)
    const handleCanvasClick = (event: MouseEvent) => {
      if (!isPointerLocked.current) {
        // Check if the click target is a UI element
        const target = event.target as HTMLElement;
        
        // Don't activate pointer lock if clicking on buttons, inputs, or other UI elements
        if (target.tagName === 'BUTTON' || 
            target.tagName === 'INPUT' || 
            target.tagName === 'TEXTAREA' || 
            target.tagName === 'SELECT' ||
            target.closest('button') ||
            target.closest('input') ||
            target.closest('textarea') ||
            target.closest('select') ||
            target.closest('.ui-button') ||
            target.closest('.debug-panel') ||
            target.closest('.chat-system') ||
            target.closest('.stream-controls') ||

            target.closest('.moderation-panel') ||
            target.closest('.player-ui') ||
            target.closest('[data-no-pointer-lock]')) {
          return; // Don't activate pointer lock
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
  }, [isLocalPlayer, onRotationChange]);

  // Handle one-time animation completion
  useEffect(() => {
    // Explicitly wrap hook body
    {
      if (
        mixer &&
        animations[currentAnimation] &&
        (currentAnimation === ANIMATIONS.JUMP ||
         currentAnimation === ANIMATIONS.ATTACK ||
         currentAnimation === ANIMATIONS.CAST)
      ) {
        const action = animations[currentAnimation];
        
        // Ensure action exists and has a clip
        if (!action || !action.getClip()) return;
        
        const duration = action.getClip().duration;
        
        // Define the listener function
        const onFinished = (event: any) => {
          // Only act if the finished action is the one we are tracking
          if (event.action === action) {
             // console.log(`Animation finished: ${currentAnimation}. Playing idle.`);
             playAnimation(ANIMATIONS.IDLE, 0.1); // Faster transition back to idle
             mixer.removeEventListener('finished', onFinished); // Remove listener
          }
        };
        
        // Add the listener
        mixer.addEventListener('finished', onFinished);

        // Cleanup function to remove listener if component unmounts or animation changes
        return () => {
          if (mixer) {
            mixer.removeEventListener('finished', onFinished);
          }
        };
      }
    }
  }, [currentAnimation, animations, mixer, playAnimation]); // Ensure all dependencies are listed

  // Update the useFrame hook to handle both camera modes and reconciliation
  useFrame((state, delta) => {
    {
      const dt = Math.min(delta, 1 / 30);
      
      // --- LOD OPTIMIZATION ---
      if (camera && group.current && modelLoaded) {
        // Initialise le LOD Manager avec la caméra si pas encore fait
        if (!lodManager['hasCamera']) {
          lodManager.setCamera(camera);
          lodManager['hasCamera'] = true;
        }
        
        // Met à jour les statistiques de performance
        lodManager.updatePerformance();
        
        // Auto-optimise selon le nombre de joueurs
        if (Math.random() < 0.01) { // Seulement 1% du temps pour éviter les calculs constants
          lodManager.autoOptimize(totalPlayerCount);
        }
        
        // Calcule la position du joueur et de la caméra
        const playerPosition = group.current.position;
        const cameraPosition = camera.position;
        
        // Calcule le niveau LOD approprié
        const lodLevel = lodManager.calculateLODLevel(
          playerPosition,
          cameraPosition,
          totalPlayerCount
        );
        
        // Vérifie si l'objet est visible (frustum culling)
        const isVisible = lodManager.isInFrustum(playerPosition, 2.5);
        
        // Applique les optimisations LOD
        const shouldShowAnimations = lodLevel.enableAnimations;
        const shouldShowShadows = lodLevel.enableShadows && enableShadows;
        
        // Désactive/active les ombres selon le niveau LOD
        if (group.current && shouldShowShadows !== group.current.userData.currentShadows) {
          group.current.traverse((child) => {
            if (child instanceof THREE.Mesh) {
              child.castShadow = shouldShowShadows;
              child.receiveShadow = shouldShowShadows;
            }
          });
          group.current.userData.currentShadows = shouldShowShadows;
        }
        
        // Désactive le mixer d'animations pour les objets lointains
        if (mixer && shouldShowAnimations !== (mixer as any).enabled) {
          (mixer as any).enabled = shouldShowAnimations;
          if (!shouldShowAnimations && animations['idle']) {
            // Force idle animation pour les objets lointains qui gardent les animations
            animations['idle'].play();
            animations['idle'].weight = 1;
          }
        }
        
        // Masque complètement les objets très lointains ou hors frustum
        if (group.current.visible !== (isVisible && lodLevel.detail !== 'hidden')) {
          group.current.visible = isVisible && lodLevel.detail !== 'hidden';
        }
        
      }

      // --- Parent Check & Position Log --- 
      if (pointLightRef.current && group.current && Math.random() < 0.01) { 
        const lightWorldPos = new THREE.Vector3();
        const groupWorldPos = new THREE.Vector3();
        pointLightRef.current.getWorldPosition(lightWorldPos);
        group.current.getWorldPosition(groupWorldPos);

        /*if (pointLightRef.current.parent !== group.current) {
          console.error(`[Player Frame ${playerData.username}] Light parent mismatch!`);
        } else {
          // Log world positions for comparison
          // Light positioning debug
        }*/
      }
      // --- END LOG --- 

      // Update latest server data ref for local player
      if (isLocalPlayer) {
          dataRef.current = playerData;
      }

      if (group.current && modelLoaded) {
        if (isLocalPlayer && currentInput) {
          // --- LOCAL PLAYER MOVEMENT (SIMPLE VERSION) ---
          
          // Calculate movement vector from input
          let worldMoveVector = new THREE.Vector3();
          const speed = currentInput.sprint ? PLAYER_SPEED * SPRINT_MULTIPLIER : PLAYER_SPEED;

          // Calculate local movement vector based on WASD
          let localMoveX = 0;
          let localMoveZ = 0;
          if (currentInput.forward) localMoveZ -= 1;
          if (currentInput.backward) localMoveZ += 1;
          if (currentInput.left) localMoveX -= 1;
          if (currentInput.right) localMoveX += 1;
          
          const localMoveVector = new THREE.Vector3(localMoveX, 0, localMoveZ);

          // Normalize if diagonal movement
          if (localMoveVector.lengthSq() > 1.1) {
            localMoveVector.normalize();
          }

          // Rotate the LOCAL movement vector by the player YAW to get the WORLD direction
          const rotationYaw = cameraAngles.current.horizontal + Math.PI;
          worldMoveVector = localMoveVector.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), rotationYaw);
          worldMoveVector.multiplyScalar(speed * dt);

          // Apply movement
          localPositionRef.current.add(worldMoveVector);

          // Server reconciliation
          const serverPosition = new THREE.Vector3(dataRef.current.position.x, dataRef.current.position.y, dataRef.current.position.z);
          const positionError = localPositionRef.current.distanceTo(serverPosition);
          
          if (positionError > POSITION_RECONCILE_THRESHOLD) {
            localPositionRef.current.lerp(serverPosition, RECONCILE_LERP_FACTOR);
          }

          // Smooth the position for visual rendering
          const smoothingFactor = Math.min(1, dt * 12);
          smoothedPositionRef.current.lerp(localPositionRef.current, smoothingFactor);
          group.current.position.copy(smoothedPositionRef.current);
          
          // --- Visual Rotation Logic (Simplified) --- 
          // In third person mode, player faces away from the camera (forward direction)
          const targetVisualYaw = cameraAngles.current.horizontal + Math.PI; // Add 180 degrees to face away from camera
          const targetVisualRotation = new THREE.Euler(0, targetVisualYaw, 0, 'YXZ');
          const targetVisualQuat = new THREE.Quaternion().setFromEuler(targetVisualRotation);
          
          // Interpolate the group's quaternion towards the target with slight smoothing
          group.current.quaternion.slerp(targetVisualQuat, Math.min(1, dt * 8));

          // --- DEBUG: Draw/Update Directional Arrow (Conditional) ---
          const scene = group.current?.parent; // Get scene reference
          if (isDebugArrowVisible && scene) { // Only proceed if prop is true and scene exists
            const playerWorldPos = group.current.position;
            const playerWorldRotY = group.current.rotation.y; 
            const forwardDirection = new THREE.Vector3(Math.sin(playerWorldRotY), 0, Math.cos(playerWorldRotY)).normalize();
            const arrowLength = 3;
            const arrowColor = 0xff0000;

            if (debugArrowRef.current) {
              // Update existing arrow
              debugArrowRef.current.position.copy(playerWorldPos).add(new THREE.Vector3(0, 0.5, 0)); // Adjust origin height
              debugArrowRef.current.setDirection(forwardDirection);
              // Ensure it's visible if it was hidden
              debugArrowRef.current.visible = true; 
            } else {
              // Create new arrow
              debugArrowRef.current = new THREE.ArrowHelper(
                forwardDirection,
                playerWorldPos.clone().add(new THREE.Vector3(0, 0.5, 0)), // Adjust origin height
                arrowLength,
                arrowColor
              );
              debugArrowRef.current.userData.isDebugArrow = true; // Mark for potential future identification
              scene.add(debugArrowRef.current);
              // Arrow created
            }
          } else {
            // Remove arrow if it exists and shouldn't be visible
            if (debugArrowRef.current && debugArrowRef.current.parent) {
               // Arrow removed
               debugArrowRef.current.parent.remove(debugArrowRef.current);
               debugArrowRef.current = null;
            }
          }
          // --- END DEBUG ---

        } else { // Not the local player anymore or initially
          // If this instance stops being the local player OR debug visibility is off, ensure arrow is removed
          if (debugArrowRef.current && debugArrowRef.current.parent) {
               // Arrow removed
               debugArrowRef.current.parent.remove(debugArrowRef.current);
               debugArrowRef.current = null;
          }
          // --- REMOTE PLAYER INTERPOLATION --- 
          const serverPosition = new THREE.Vector3(playerData.position.x, playerData.position.y, playerData.position.z);
          const targetRotation = new THREE.Euler(0, playerData.rotation.y, 0, 'YXZ');

          // Interpolate position smoothly
          group.current.position.lerp(serverPosition, Math.min(1, dt * 6));

          // Interpolate rotation smoothly (using quaternions for better slerp)
          group.current.quaternion.slerp(
            new THREE.Quaternion().setFromEuler(targetRotation),
            Math.min(1, dt * 8)
          );
        }
      }

        // --- CAMERA UPDATE (Local Player Only) ---
  if (isLocalPlayer && group.current) {
    // Smooth zoom interpolation
    zoomLevel.current += (targetZoom.current - zoomLevel.current) * Math.min(1, dt * 6);

    // Get smoothed player position for camera tracking
    const playerPosition = smoothedPositionRef.current; 

    // --- THIRD PERSON ORBITAL CAMERA --- 
    // Convert spherical coordinates to cartesian for camera position
    const distance = zoomLevel.current;
    const horizontalAngle = cameraAngles.current.horizontal;
    const verticalAngle = cameraAngles.current.vertical;
    
    // Calculate camera position using spherical coordinates
    const horizontalDistance = distance * Math.cos(verticalAngle);
    const cameraX = playerPosition.x + Math.sin(horizontalAngle) * horizontalDistance;
    const cameraY = playerPosition.y + CAMERA_HEIGHT + Math.sin(verticalAngle) * distance;
    const cameraZ = playerPosition.z + Math.cos(horizontalAngle) * horizontalDistance;
    
    const targetCameraPosition = new THREE.Vector3(cameraX, cameraY, cameraZ);
    
    // Smoothly move camera to target position with slight smoothing
    camera.position.lerp(targetCameraPosition, Math.min(1, dt * 8));
    
    // Always look at the player (slightly above their feet)
    const lookAtTarget = playerPosition.clone().add(new THREE.Vector3(0, CAMERA_HEIGHT, 0));
    camera.lookAt(lookAtTarget);
  }

      // --- No more physics updates (Pure Raycasting) ---

      // --- Update Animation Mixer ---
      if (mixer) {
        mixer.update(dt); // Mixer still uses actual frame delta (dt)
      }
    }
  });

  // --- Animation Triggering based on Server State ---
  useEffect(() => {
    // Explicitly wrap hook body
    {
      // Only update animations if mixer and animations exist
      if (!mixer || Object.keys(animations).length === 0) {
        return;
      }

      const serverAnim = playerData.currentAnimation;
      const isCurrentlyEmoting = isEmoteAnimation(currentAnimation);

      // If we're currently doing an emote, don't let server animations interrupt it
      if (isCurrentlyEmoting && localEmote && localEmote !== "") {
        return;
      }

      // console.log(`[Anim Check] Received ServerAnim: ${serverAnim}, Current LocalAnim: ${currentAnimation}, Is Available: ${!!animations[serverAnim]}`);

      // Play animation if it's different and available
      if (serverAnim && serverAnim !== currentAnimation && animations[serverAnim]) {
         // console.log(`[Anim Play] Server requested animation change to: ${serverAnim}`);
        try {
          playAnimation(serverAnim, 0.2);
        } catch (error) {
          console.error(`[Anim Error] Error playing animation ${serverAnim}:`, error);
          // Attempt to fallback to idle if error occurs and not already idle
          if (animations['idle'] && currentAnimation !== 'idle') {
            playAnimation('idle', 0.2);
          }
        }
      } else if (serverAnim && !animations[serverAnim]) {
         // Log if server requests an animation we don't have loaded
         // console.warn(`[Anim Warn] Server requested unavailable animation: ${serverAnim}. Available: ${Object.keys(animations).join(', ')}`);
      }
    }
  }, [playerData.currentAnimation, animations, mixer, playAnimation, currentAnimation, localEmote]); // Dependencies include things that trigger animation changes

  // --- Animation override for emote ---
  useEffect(() => {
    if (isLocalPlayer) {
      if (localEmote && localEmote !== "") {
        if (animations[localEmote]) {
          setCurrentAnimation(localEmote);
          // Special case for breakDance: repeat 3 times
          const loops = localEmote === 'breakDance' ? 3 : 1;
          playAnimation(localEmote, 0.2, loops);
        }
      } else if (localEmote === "") {
        // Only return to idle if we were actually doing an emote
        if (isEmoteAnimation(currentAnimation)) {
          if (animations['idle']) {
            setCurrentAnimation('idle');
            playAnimation('idle', 0.2);
          }
        }
      }
    }
  }, [isLocalPlayer, localEmote, animations, playAnimation, currentAnimation]);


  // --- Animation override for remote emote ---
  useEffect(() => {
    if (!isLocalPlayer && remoteEmote && remoteEmote !== "") {
      if (animations[remoteEmote]) {
        setCurrentAnimation(remoteEmote);
        // Special case for breakDance: repeat 3 times
        const loops = remoteEmote === 'breakDance' ? 3 : 1;
        playAnimation(remoteEmote, 0.2, loops);
      }
    }
  }, [isLocalPlayer, remoteEmote, animations, playAnimation]);

  // --- Customization Application Effect ---
  useEffect(() => {
    if (!model || !customization) return;

    // Applying customization

    // Color scheme functionality removed - using default model colors

    // Update character class for model reloading if skin changed
    // This is handled by the characterClass variable calculation above
    
    // Force material update
    if (model) {
      model.traverse((child) => {
        if (child instanceof THREE.Mesh && child.material) {
          const materials = Array.isArray(child.material) ? child.material : [child.material];
          materials.forEach((material) => {
            material.needsUpdate = true;
          });
        }
      });
    }
    
  }, [model, customization]);


  // --- Familiars Component ---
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
        
        // Map old familiar types to new pet types
        const mapTypeToNewFormat = (oldType: string): 'bird' | 'demonDeLave' | 'electricOrb' | 'elfe' | 'renardDeGlace' | 'sireneWater' => {
          switch (oldType) {
            case 'fire':
              return 'demonDeLave';
            case 'ice':
              return 'renardDeGlace';
            case 'lightning':
              return 'electricOrb';
            case 'shadow':
              return 'elfe';
            case 'nature':
              return 'elfe';
            case 'crystal':
              return 'sireneWater';
            // New format types
            case 'bird':
              return 'bird';
            case 'demonDeLave':
              return 'demonDeLave';
            case 'electricOrb':
              return 'electricOrb';
            case 'elfe':
              return 'elfe';
            case 'renardDeGlace':
              return 'renardDeGlace';
            case 'sireneWater':
              return 'sireneWater';
            default:
              console.warn(`⚠️ UNKNOWN FAMILIAR TYPE: "${oldType}" - falling back to bird`);
              return 'bird'; // Default fallback
          }
        };
        
        // Get familiar configuration based on type
        const getFamiliarConfig = () => {
          const baseSize = size * 1.6; // Increased size for 3D models (x2)
          
          switch (type) {
            case 'fire':
            case 'demonDeLave':
              return {
                color: color || '#e74c3c',
                position: [position.x + 1.5, position.y + 1.2, position.z],
                scale: baseSize
              };
            case 'ice':
            case 'renardDeGlace':
              return {
                color: color || '#74b9ff',
                position: [position.x - 1.5, position.y + 1.2, position.z],
                scale: baseSize
              };
            case 'lightning':
            case 'electricOrb':
              return {
                color: color || '#f1c40f',
                position: [position.x, position.y + 1.5, position.z + 1.5],
                scale: baseSize
              };
            case 'shadow':
            case 'nature':
            case 'elfe':
              return {
                color: color || '#27ae60',
                position: [position.x, position.y + 1.5, position.z - 1.5],
                scale: baseSize
              };
            case 'crystal':
            case 'sireneWater':
              return {
                color: color || '#00cec9',
                position: [position.x - 1.2, position.y + 0.8, position.z - 1.2],
                scale: baseSize
              };
            case 'bird':
              return {
                color: color || '#3498db',
                position: [position.x + 1.2, position.y + 1.8, position.z + 1.2],
                scale: baseSize
              };
            default:
              return {
                color: color || '#95a5a6',
                position: [position.x, position.y + 1, position.z],
                scale: baseSize
              };
          }
        };

        const config = getFamiliarConfig();
        const petType = mapTypeToNewFormat(type);

        return (
          <FamiliarPet3D
            key={`${type}-${index}`}
            position={config.position as [number, number, number]}
            scale={config.scale}
            type={petType}
            behavior={behavior}
            index={index}
            playerRotation={playerData.rotation.y}
          />
        );
      });
    } catch (error) {
      console.warn('Failed to parse familiars:', customization.accessories, error);
      return null;
    }
  }, [customization]);



  return (
    <group ref={group} castShadow>
      {/* PointLight désactivée pour test */}
      {/* <pointLight 
        ref={pointLightRef} 
        position={[0, -0.5, 0]}
        color={0xffccaa} 
        intensity={2.5}
        distance={5} 
        decay={2} 
        castShadow={false} 
      /> */}



      {/* Familiars */}
      {Familiars}
      
      {/* Model added dynamically */}
      {/* Name tag */}
      {model && (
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