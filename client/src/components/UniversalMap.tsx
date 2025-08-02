import React, { useRef, Suspense, useCallback, useState, useEffect } from 'react';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

interface UniversalMapProps {
  mapPath: string;
  enableShadows?: boolean;
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: [number, number, number];
  onError?: (error: string) => void;
  onProgress?: (progress: number) => void;
}

// Composant pour charger les fichiers GLB/GLTF avec gestion d'erreur
const GLTFMap: React.FC<UniversalMapProps> = ({ 
  mapPath, 
  enableShadows = true, 
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  scale = [1, 1, 1],
  onError,
  onProgress
}) => {
  const group = useRef<THREE.Group>(null!);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isLoaded, setIsLoaded] = useState(false);
  
  // Chargement du modèle avec suivi de progression
  useEffect(() => {
    if (onProgress) {
      onProgress(0);
    }

    const loader = new GLTFLoader();
    
    loader.load(
      mapPath,
      (gltf) => {
        // Modèle chargé avec succès
        setIsLoaded(true);
        if (onProgress) {
          onProgress(100);
        }
      },
      (progressEvent) => {
        // Progression du chargement
        if (progressEvent.lengthComputable && onProgress) {
          const progress = (progressEvent.loaded / progressEvent.total) * 100;
          onProgress(progress);
        }
      },
      (error) => {
        // Erreur de chargement
        console.error('Erreur lors du chargement de la map:', error);
        setLoadError('Impossible de charger la map');
        if (onError) {
          onError('Impossible de charger la map');
        }
      }
    );
  }, [mapPath, onProgress, onError]);

  // Utilisation du hook useGLTF pour la compatibilité avec React Three Fiber
  const { scene } = useGLTF(mapPath);
  
  // Configuration des ombres
  useEffect(() => {
    if (enableShadows && scene) {
      scene.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          child.castShadow = true;
          child.receiveShadow = true;
        }
      });
    }
  }, [scene, enableShadows]);

  // Affichage du fallback si erreur
  if (loadError) {
    return (
      <group ref={group} position={position} rotation={rotation} scale={scale}>
        <mesh position={[0, 0, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[20, 20]} />
          <meshStandardMaterial color="#444444" />
        </mesh>
        <mesh position={[0, 0.5, 0]}>
          <boxGeometry args={[2, 1, 2]} />
          <meshStandardMaterial color="#666666" />
        </mesh>
      </group>
    );
  }

  return (
    <group ref={group} position={position} rotation={rotation} scale={scale}>
      <primitive object={scene} />
    </group>
  );
};

// Error Boundary pour capturer les erreurs de chargement
class GLTFErrorBoundary extends React.Component<
  { 
    children: React.ReactNode; 
    onError?: (error: string) => void;
    fallback: React.ReactNode;
  },
  { hasError: boolean }
> {
  constructor(props: any) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(error: any) {
    return { hasError: true };
  }

  componentDidCatch(error: any, errorInfo: any) {
    console.error('[GLTFErrorBoundary] Erreur capturée:', error, errorInfo);
    
    if (this.props.onError) {
      this.props.onError(`Erreur lors du chargement du modèle 3D: ${error.message}`);
    }
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }

    return this.props.children;
  }
}

// Composant principal avec gestion d'erreur robuste
export const UniversalMap: React.FC<UniversalMapProps> = (props) => {
  const { mapPath, onError, onProgress } = props;
  
  const getFileExtension = (path: string): string => {
    return path.split('.').pop()?.toLowerCase() || '';
  };

  const extension = getFileExtension(mapPath);
  
  // Composant de fallback amélioré
  const FallbackMap = () => (
    <group>
      <mesh position={[0, 0, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[40, 40]} />
        <meshStandardMaterial color="#333333" />
      </mesh>
      {/* Ajout de quelques éléments de scène basiques */}
      <mesh position={[0, 0.5, 0]}>
        <boxGeometry args={[2, 1, 2]} />
        <meshStandardMaterial color="#666666" />
      </mesh>
      <mesh position={[5, 0.25, 5]}>
        <boxGeometry args={[1, 0.5, 1]} />
        <meshStandardMaterial color="#777777" />
      </mesh>
      <mesh position={[-5, 0.25, -5]}>
        <boxGeometry args={[1, 0.5, 1]} />
        <meshStandardMaterial color="#777777" />
      </mesh>
    </group>
  );

  // Vérification du format de fichier
  if (!['glb', 'gltf'].includes(extension)) {
    console.warn(`[UniversalMap] Format de fichier non supporté: ${extension}`);
    if (onError) {
      onError(`Format de fichier non supporté: ${extension}`);
    }
    return <FallbackMap />;
  }

  return (
    <GLTFErrorBoundary 
      onError={onError}
      fallback={<FallbackMap />}
    >
      <Suspense fallback={<FallbackMap />}>
        <GLTFMap {...props} />
      </Suspense>
    </GLTFErrorBoundary>
  );
}; 