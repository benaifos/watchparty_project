import React, { useRef, Suspense } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';

interface FamiliarPet3DProps {
  position: [number, number, number];
  scale: number;
  type: 'bird' | 'demonDeLave' | 'electricOrb' | 'elfe' | 'renardDeGlace' | 'sireneWater';
  behavior: string;
  index: number;
  playerRotation?: number; // Player's Y rotation
}

// Component to actually render the 3D model
const FamiliarModel: React.FC<{
  modelPath: string;
  scale: number;
  type: string;
  behavior: string;
  index: number;
  position: [number, number, number];
  playerRotation?: number;
}> = ({ modelPath, scale, type, behavior, index, position, playerRotation = 0 }) => {
  const meshRef = useRef<THREE.Group>(null);
  
  // Loading familiar model
  const { scene } = useGLTF(modelPath);
  // Familiar model loaded successfully
  
  // Animation for floating familiars
  useFrame((state) => {
    if (meshRef.current) {
      const time = state.clock.getElapsedTime();
      const offset = index * 0.5; // Stagger animation for multiple familiars
      
      // Simple floating animation (up and down)
      meshRef.current.position.y = position[1] + Math.sin(time * 2 + offset) * 0.1;
      
      // Same orientation as player for all familiars
      meshRef.current.rotation.y = playerRotation;
      
      // Gentle bobbing rotation (no spinning)
      meshRef.current.rotation.x = Math.sin(time * 0.5 + offset) * 0.05;
      meshRef.current.rotation.z = Math.cos(time * 0.3 + offset) * 0.05;
      
      // Keep familiar at relative position to player (no orbiting)
      meshRef.current.position.x = position[0];
      meshRef.current.position.z = position[2];
    }
  });

  // Clone and prepare the model
  const clonedScene = scene.clone();
  
  // Keep original materials - familiars are already textured
  clonedScene.traverse((child: any) => {
    if (child.isMesh && child.material) {
      // Just ensure materials are compatible for WebGL
      child.castShadow = false; // Disable shadows to reduce WebGL load
      child.receiveShadow = false;
    }
  });

  // Adjust scale based on familiar type
  let adjustedScale = scale;
  if (type === 'electricOrb') {
    adjustedScale = scale / 1.5; // Divide by 1.5 for electric orb
  } else if (type === 'elfe') {
    adjustedScale = scale / 2; // Divide by 2 for elfe
  }

  return (
    <group
      ref={meshRef}
      position={position}
      scale={[adjustedScale, adjustedScale, adjustedScale]}
    >
      <primitive object={clonedScene} />
    </group>
  );
};

// Fallback component for loading
const LoadingFallback: React.FC = () => (
  <mesh>
    <boxGeometry args={[0.5, 0.5, 0.5]} />
    <meshStandardMaterial color="#cccccc" wireframe />
  </mesh>
);

const FamiliarPet3D: React.FC<FamiliarPet3DProps> = ({ 
  position, 
  scale, 
  type, 
  behavior, 
  index,
  playerRotation = 0
}) => {
  // Get the model path based on type
  const getModelPath = () => {
    switch (type) {
      case 'bird':
        return '/models/pets/bird.glb';
      case 'demonDeLave':
        return '/models/pets/demonDeLave.glb';
      case 'electricOrb':
        return '/models/pets/electricOrb.glb';
      case 'elfe':
        return '/models/pets/elfe.glb';
      case 'renardDeGlace':
        return '/models/pets/renardDeGlace.glb';
      case 'sireneWater':
        return '/models/pets/sireneWater.glb';
      default:
        return '/models/pets/bird.glb'; // Default fallback
    }
  };

  const modelPath = getModelPath();
  
  return (
    <Suspense fallback={<LoadingFallback />}>
      <FamiliarModel
        modelPath={modelPath}
        scale={scale}
        type={type}
        behavior={behavior}
        index={index}
        position={position}
        playerRotation={playerRotation}
      />
    </Suspense>
  );
};

// Preload all pet models
useGLTF.preload('/models/pets/bird.glb');
useGLTF.preload('/models/pets/demonDeLave.glb');
useGLTF.preload('/models/pets/electricOrb.glb');
useGLTF.preload('/models/pets/elfe.glb');
useGLTF.preload('/models/pets/renardDeGlace.glb');
useGLTF.preload('/models/pets/sireneWater.glb');

export default FamiliarPet3D;