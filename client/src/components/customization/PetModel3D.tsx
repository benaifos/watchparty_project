import React, { Suspense, useRef, useMemo } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { useGLTF, OrbitControls } from '@react-three/drei';
import { Group } from 'three';
import { createContextAwareGLConfig } from '../../utils/webgl-context-manager';

interface PetModel3DProps {
  modelPath: string;
  color?: string;
  size?: number;
  animate?: boolean;
  className?: string;
}

interface PetModelProps {
  modelPath: string;
  color?: string;
  size?: number;
  animate?: boolean;
}

const PetModel: React.FC<PetModelProps> = ({ modelPath, color = '#ffffff', size = 1, animate = true }) => {
  const { scene } = useGLTF(modelPath);
  const groupRef = useRef<Group>(null);

  useFrame((state) => {
    if (groupRef.current && animate) {
      groupRef.current.rotation.y = state.clock.elapsedTime * 0.5;
      groupRef.current.position.y = Math.sin(state.clock.elapsedTime * 2) * 0.1;
    }
  });

  // Clone the scene to avoid reuse issues
  const clonedScene = scene.clone();
  
  // Apply color tinting to the model
  clonedScene.traverse((child: any) => {
    if (child.isMesh && child.material) {
      child.material = child.material.clone();
      if (color !== '#ffffff') {
        child.material.color.set(color);
      }
    }
  });

  return (
    <group ref={groupRef} scale={[size, size, size]}>
      <primitive object={clonedScene} />
    </group>
  );
};

const PetModel3D: React.FC<PetModel3DProps> = ({ 
  modelPath, 
  color, 
  size, 
  animate = true,
  className = ''
}) => {
  return (
    <div className={`pet-model-3d ${className}`} style={{ width: '100px', height: '100px' }}>
      <Canvas
        camera={{ position: [0, 0, 3], fov: 45 }}
        {...createContextAwareGLConfig('low')}
      >
        <ambientLight intensity={0.6} />
        <directionalLight position={[2, 2, 2]} intensity={0.8} />
        <Suspense fallback={<LoadingFallback />}>
          <PetModel
            modelPath={modelPath}
            color={color}
            size={size}
            animate={animate}
          />
        </Suspense>
        <OrbitControls 
          enablePan={false}
          enableZoom={false}
          autoRotate={false}
          maxPolarAngle={Math.PI / 2}
          minPolarAngle={Math.PI / 3}
        />
      </Canvas>
    </div>
  );
};

const LoadingFallback: React.FC = () => (
  <mesh>
    <boxGeometry args={[1, 1, 1]} />
    <meshStandardMaterial color="#cccccc" wireframe />
  </mesh>
);

// Preload all pet models
useGLTF.preload('/models/pets/bird.glb');
useGLTF.preload('/models/pets/demonDeLave.glb');
useGLTF.preload('/models/pets/electricOrb.glb');
useGLTF.preload('/models/pets/elfe.glb');
useGLTF.preload('/models/pets/renardDeGlace.glb');
useGLTF.preload('/models/pets/sireneWater.glb');

export default PetModel3D;