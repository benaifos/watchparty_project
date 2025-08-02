import React, { useRef, Suspense, useMemo } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { useGLTF, OrbitControls } from '@react-three/drei';
import { Group } from 'three';
import { createContextAwareGLConfig } from '../../utils/webgl-context-manager';

interface PetModelData {
  id: string;
  modelPath: string;
  size?: number;
  position?: [number, number, number];
  animate?: boolean;
}

interface SharedPetCanvasProps {
  models: PetModelData[];
  width?: number;
  height?: number;
  className?: string;
  enableControls?: boolean;
}

const PetModel: React.FC<{
  modelPath: string;
  size?: number;
  position?: [number, number, number];
  animate?: boolean;
}> = ({ modelPath, size = 1, position = [0, 0, 0], animate = true }) => {
  const { scene } = useGLTF(modelPath);
  const groupRef = useRef<Group>(null);

  useFrame((state) => {
    if (groupRef.current && animate) {
      groupRef.current.rotation.y = state.clock.elapsedTime * 0.5;
      groupRef.current.position.y = position[1] + Math.sin(state.clock.elapsedTime * 2) * 0.1;
    }
  });

  // Clone the scene to avoid reuse issues
  const clonedScene = useMemo(() => {
    const cloned = scene.clone();
    
    // Keep original textures - just ensure WebGL compatibility
    cloned.traverse((child: any) => {
      if (child.isMesh && child.material) {
        // Simplify material to reduce WebGL overhead
        if (child.material.transmission !== undefined) {
          delete child.material.transmission;
        }
        if (child.material.thickness !== undefined) {
          delete child.material.thickness;
        }
      }
    });
    
    return cloned;
  }, [scene]);

  return (
    <group 
      ref={groupRef} 
      position={position}
      scale={[size, size, size]}
    >
      <primitive object={clonedScene} />
    </group>
  );
};

const LoadingFallback: React.FC = () => (
  <mesh>
    <boxGeometry args={[1, 1, 1]} />
    <meshStandardMaterial color="#cccccc" wireframe />
  </mesh>
);

const SharedPetCanvas: React.FC<SharedPetCanvasProps> = ({ 
  models, 
  width = 100, 
  height = 100, 
  className = '',
  enableControls = true
}) => {
  return (
    <div 
      className={`shared-pet-canvas ${className}`} 
      style={{ width: `${width}px`, height: `${height}px` }}
    >
      <Canvas
        camera={{ position: [0, 0, 3], fov: 45 }}
        {...createContextAwareGLConfig('low')}
      >
        <ambientLight intensity={0.6} />
        <directionalLight position={[2, 2, 2]} intensity={0.8} />
        
        <Suspense fallback={<LoadingFallback />}>
          {models.map((model, index) => (
            <PetModel
              key={model.id}
              modelPath={model.modelPath}
              size={model.size}
              position={model.position || [index * 2 - (models.length - 1), 0, 0]}
              animate={model.animate}
            />
          ))}
        </Suspense>
        
        {enableControls && (
          <OrbitControls 
            enablePan={false}
            enableZoom={false}
            autoRotate={false}
            maxPolarAngle={Math.PI / 2}
            minPolarAngle={Math.PI / 3}
          />
        )}
      </Canvas>
    </div>
  );
};

// Preload all pet models
useGLTF.preload('/models/pets/bird.glb');
useGLTF.preload('/models/pets/demonDeLave.glb');
useGLTF.preload('/models/pets/electricOrb.glb');
useGLTF.preload('/models/pets/elfe.glb');
useGLTF.preload('/models/pets/renardDeGlace.glb');
useGLTF.preload('/models/pets/sireneWater.glb');

export default SharedPetCanvas;