import React, { Suspense, useRef, useState, useEffect } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, Environment, ContactShadows } from '@react-three/drei';
import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { createContextAwareGLConfig } from '../../../utils/webgl-context-manager';
import './ModelPreview.css';

// Import du type généré SpacetimeDB 
import { PlayerCustomization } from '../../../generated';
import FamiliarPet3D from '../../FamiliarPet3D';

interface ModelPreviewProps {
  customization: PlayerCustomization | null;
}

interface PreviewModelProps {
  customization: PlayerCustomization;
}

const PreviewModel: React.FC<PreviewModelProps> = ({ customization }) => {
  const groupRef = useRef<THREE.Group>(null);
  const [rotation, setRotation] = useState(0);
  const [model, setModel] = useState<THREE.Group | null>(null);
  const [modelLoaded, setModelLoaded] = useState(false);

  useFrame((state, delta) => {
    if (groupRef.current) {
      // Rotation automatique lente
      setRotation(prev => prev + delta * 0.5);
      groupRef.current.rotation.y = rotation;
    }
  });

  // Determine model path based on skin
  const characterClass = customization.skinId || 'erika';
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
    : '/models/erika/erika.fbx';

  // Load the 3D model
  useEffect(() => {
    // ModelPreview loading
    const loader = new FBXLoader();
    setModelLoaded(false);

    loader.load(
      mainModelPath,
      (fbx) => {
        // ModelPreview loaded successfully
        
        // Validate fbx object
        if (!fbx || typeof fbx.traverse !== 'function') {
          console.error('🎨 ModelPreview: Invalid fbx object loaded:', fbx);
          return;
        }
        
        // Apply scale like in Player.tsx
        if (characterClass === 'Paladin') {
          fbx.scale.setScalar(1.5);
        } else if (characterClass === 'Erika') {
          fbx.scale.setScalar(0.015);
        } else if (characterClass === 'Vampire') {
          fbx.scale.setScalar(0.01);
        } else if (characterClass === 'ibot') {
          fbx.scale.setScalar(0.015);
        } else if (characterClass === 'Viking') {
          fbx.scale.setScalar(0.012);
        } else if (characterClass === 'Ezreal') {
          fbx.scale.setScalar(0.00100);
        } else if (characterClass === 'Kachujin') {
          fbx.scale.setScalar(0.015);
        } else if (characterClass === 'xbot') {
          fbx.scale.setScalar(0.015);
        } else if (characterClass === 'Ganfaul') {
          fbx.scale.setScalar(0.015);
        } else if (characterClass === 'Nightshade') {
          fbx.scale.setScalar(0.015);
        } else if (characterClass === 'Warrok') {
          fbx.scale.setScalar(0.005); // Divisé par 3 (0.015 / 3)
        }

        // Apply position like in Player.tsx
        if (characterClass === 'Paladin') {
          fbx.position.y = 0.3;
        } else if (characterClass === 'Erika') {
          fbx.position.y = -1.3;
        } else if (characterClass === 'ibot') {
          fbx.position.y = -1.3;
        } else if (characterClass === 'Viking') {
          fbx.position.y = -1.1;
        } else if (characterClass === 'Vampire') {
          fbx.position.y = -1.1;
        } else if (characterClass === 'Ezreal') {
          fbx.position.y = -1.3;
        } else if (characterClass === 'Kachujin') {
          fbx.position.y = -1.3;
        } else if (characterClass === 'xbot') {
          fbx.position.y = -1.3;
        } else if (characterClass === 'Ganfaul') {
          fbx.position.y = -1.3;
        } else if (characterClass === 'Nightshade') {
          fbx.position.y = -1.3;
        } else if (characterClass === 'Warrok') {
          fbx.position.y = -1.3;
        }

        // Remove embedded lights for Wizard - DISABLED since Wizard is removed
        // if (characterClass === 'Wizard' && fbx && typeof fbx.traverse === 'function') {
        //   try {
        //     fbx.traverse((child) => {
        //       if (child instanceof THREE.Light) {
        //         child.parent?.remove(child);
        //       }
        //     });
        //   } catch (error) {
        //     console.warn('🎨 Error removing Wizard lights:', error);
        //   }
        // }

        // Color scheme functionality removed - using default model colors

        setModel(fbx);
        setModelLoaded(true);

        // Add to group
        if (groupRef.current) {
          groupRef.current.clear();
          groupRef.current.add(fbx);
        }
      },
      (progress) => {
      },
      (error) => {
        console.error('🎨 ModelPreview error loading:', error);
        
        // Create fallback cube with current colors
        let colors: Record<string, string> = {};
        try {
          if (customization.colorScheme && customization.colorScheme !== '{}') {
            colors = JSON.parse(customization.colorScheme);
          }
        } catch (e) {
          console.warn('🎨 Invalid color scheme fallback:', customization.colorScheme);
        }
        const mainColor = colors.main || colors.armor || '#4a90e2';
        
        const fallbackGeometry = new THREE.BoxGeometry(1, 2, 0.5);
        const fallbackMaterial = new THREE.MeshStandardMaterial({ 
          color: mainColor,
          metalness: 0.3,
          roughness: 0.7
        });
        const fallbackCube = new THREE.Mesh(fallbackGeometry, fallbackMaterial);
        
        setModel(fallbackCube as any);
        setModelLoaded(true);

        if (groupRef.current) {
          groupRef.current.clear();
          groupRef.current.add(fallbackCube);
        }
      }
    );

    return () => {
      if (groupRef.current) {
        groupRef.current.clear();
      }
      setModel(null);
      setModelLoaded(false);
    };
  }, [mainModelPath, characterClass, customization.colorScheme]);

  return (
    <group ref={groupRef}>
      {/* Aura Effect */}
      {modelLoaded && customization.auraEffect !== 'none' && (
        <AuraEffect 
          effect={customization.auraEffect}
          color={customization.auraColor}
          intensity={customization.auraIntensity}
        />
      )}

      {/* Accessoires (placeholder) */}
      {modelLoaded && <FamiliarsRenderer accessories={customization.accessories} />}
    </group>
  );
};

interface AuraEffectProps {
  effect: string;
  color: string;
  intensity: number;
}

const AuraEffect: React.FC<AuraEffectProps> = ({ effect, color, intensity }) => {
  const auraRef = useRef<THREE.Mesh>(null);

  useFrame((state) => {
    if (auraRef.current) {
      // Animation de l'aura
      const scale = 1 + Math.sin(state.clock.elapsedTime * 2) * 0.1 * intensity;
      auraRef.current.scale.setScalar(scale);
      
      // Rotation pour certains effets
      if (effect === 'fire' || effect === 'electric') {
        auraRef.current.rotation.y += 0.02;
      }
    }
  });

  const getAuraGeometry = () => {
    switch (effect) {
      case 'fire':
        return <coneGeometry args={[1.2, 2.5, 8]} />;
      case 'ice':
        return <octahedronGeometry args={[1.2]} />;
      case 'electric':
        return <sphereGeometry args={[1.3, 16, 16]} />;
      case 'shadow':
        return <sphereGeometry args={[1.4, 8, 8]} />;
      case 'light':
        return <sphereGeometry args={[1.3, 32, 32]} />;
      default:
        return <sphereGeometry args={[1.2, 16, 16]} />;
    }
  };

  const getAuraMaterial = () => {
    const baseProps = {
      color: color,
      transparent: true,
      opacity: intensity * 0.3,
    };

    switch (effect) {
      case 'fire':
        return (
          <meshBasicMaterial 
            {...baseProps}
            opacity={intensity * 0.4}
          />
        );
      case 'ice':
        return (
          <meshPhysicalMaterial 
            {...baseProps}
            transmission={0.8}
            thickness={0.5}
            roughness={0.1}
          />
        );
      case 'electric':
        return (
          <meshBasicMaterial 
            {...baseProps}
            opacity={intensity * 0.6}
          />
        );
      case 'shadow':
        return (
          <meshBasicMaterial 
            {...baseProps}
            color="#000000"
            opacity={intensity * 0.5}
          />
        );
      case 'light':
        return (
          <meshBasicMaterial 
            {...baseProps}
            opacity={intensity * 0.2}
          />
        );
      default:
        return <meshBasicMaterial {...baseProps} />;
    }
  };

  return (
    <mesh ref={auraRef} position={[0, 0, 0]}>
      {getAuraGeometry()}
      {getAuraMaterial()}
    </mesh>
  );
};

interface FamiliarsRendererProps {
  accessories: string;
}

const FamiliarsRenderer: React.FC<FamiliarsRendererProps> = ({ accessories }) => {
  let familiarList: any[] = [];
  
  try {
    if (accessories && accessories !== '[]') {
      familiarList = JSON.parse(accessories);
    }
  } catch (e) {
    console.warn('Invalid familiars:', accessories);
  }

  return (
    <group>
      {familiarList.map((familiar, index) => (
        <FamiliarModel key={index} familiar={familiar} index={index} />
      ))}
    </group>
  );
};

interface FamiliarModelProps {
  familiar: any;
  index: number;
}

const FamiliarModel: React.FC<FamiliarModelProps> = ({ familiar, index }) => {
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
        return 'bird'; // Default fallback
    }
  };

  // Get familiar configuration based on type
  const getFamiliarConfig = () => {
    const baseSize = (familiar.size || 1) * 0.4; // Smaller scale for preview
    
    switch (familiar.type) {
      case 'fire':
      case 'demonDeLave':
        return {
          color: familiar.color || '#e74c3c',
          position: [0.8, 1.2, 0],
          scale: baseSize
        };
      case 'ice':
      case 'renardDeGlace':
        return {
          color: familiar.color || '#74b9ff',
          position: [-0.8, 1.2, 0],
          scale: baseSize
        };
      case 'lightning':
      case 'electricOrb':
        return {
          color: familiar.color || '#f1c40f',
          position: [0, 1.8, 0.8],
          scale: baseSize
        };
      case 'shadow':
      case 'nature':
      case 'elfe':
        return {
          color: familiar.color || '#27ae60',
          position: [0, 1.8, -0.8],
          scale: baseSize
        };
      case 'crystal':
      case 'sireneWater':
        return {
          color: familiar.color || '#00cec9',
          position: [-0.6, 1.0, -0.6],
          scale: baseSize
        };
      case 'bird':
        return {
          color: familiar.color || '#3498db',
          position: [0.6, 2.0, 0.6],
          scale: baseSize
        };
      default:
        return {
          color: familiar.color || '#95a5a6',
          position: [0, 1.2, 0],
          scale: baseSize
        };
    }
  };

  const config = getFamiliarConfig();
  const petType = mapTypeToNewFormat(familiar.type);

  return (
    <FamiliarPet3D
      position={config.position as [number, number, number]}
      scale={config.scale}
      type={petType}
      behavior={familiar.behavior || 'orbit'}
      index={index}
    />
  );
};

const LoadingFallback: React.FC = () => (
  <div className="preview-loading">
    <div className="loading-spinner"></div>
    <div>Chargement du modèle...</div>
  </div>
);

export const ModelPreview: React.FC<ModelPreviewProps> = ({ customization }) => {
  if (!customization) {
    return (
      <div className="preview-container">
        <div className="preview-placeholder">
          <div className="placeholder-icon">🎭</div>
          <div>Sélectionnez des options pour voir la prévisualisation</div>
        </div>
      </div>
    );
  }

  return (
    <div className="preview-container">
      <div className="preview-header">
        <h3>Prévisualisation</h3>
        <div className="preview-skin-name">{customization.skinId}</div>
      </div>
      
      <div className="preview-canvas">
        <Canvas
          camera={{ position: [0, 1, 4], fov: 50 }}
          shadows
          {...createContextAwareGLConfig('normal')}
        >
          <ambientLight intensity={0.4} />
          <directionalLight 
            position={[5, 5, 5]} 
            intensity={1}
            castShadow
            shadow-mapSize-width={1024}
            shadow-mapSize-height={1024}
          />
          
          <Suspense fallback={null}>
            <PreviewModel customization={customization} />
            <ContactShadows 
              position={[0, -1, 0]} 
              opacity={0.4} 
              scale={3} 
              blur={2.5} 
            />
            <Environment preset="studio" />
            <OrbitControls 
              enablePan={false}
              enableZoom={true}
              minDistance={2}
              maxDistance={8}
              autoRotate={false}
            />
          </Suspense>
        </Canvas>
      </div>

      <div className="preview-info">
        <div className="info-item">
          <span className="info-label">Aura:</span>
          <span className="info-value">
            {customization.auraEffect === 'none' ? 'Aucune' : customization.auraEffect}
          </span>
        </div>
        {customization.auraEffect !== 'none' && (
          <div className="info-item">
            <span className="info-label">Intensité:</span>
            <span className="info-value">
              {Math.round(customization.auraIntensity * 100)}%
            </span>
          </div>
        )}
      </div>
    </div>
  );
};