/**
 * InstancedObjects.tsx - Système d'Instanced Rendering
 * 
 * Optimise le rendu d'objets répétés en utilisant une seule draw call
 * - Réduit drastiquement les draw calls pour les objets identiques
 * - Parfait pour : arbres, roches, décorations, particules
 * - Support des transformations individuelles (position, rotation, scale)
 * - Compatible avec le système LOD
 */

import React, { useRef, useMemo, useEffect } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { lodManager } from '../utils/LODManager';

interface InstanceData {
  position: [number, number, number];
  rotation?: [number, number, number];
  scale?: [number, number, number] | number;
  color?: string;
  userData?: any;
}

interface InstancedObjectsProps {
  // Géométrie de base (cube, sphere, ou custom)
  geometry: THREE.BufferGeometry | 'box' | 'sphere' | 'cylinder' | 'cone';
  // Matériau à utiliser
  material?: THREE.Material;
  // Données pour chaque instance
  instances: InstanceData[];
  // Optimisations LOD
  enableLOD?: boolean;
  maxRenderDistance?: number;
  // Performance
  castShadow?: boolean;
  receiveShadow?: boolean;
  // Animation optionnelle
  animate?: boolean;
  animationSpeed?: number;
}

export const InstancedObjects: React.FC<InstancedObjectsProps> = ({
  geometry,
  material,
  instances,
  enableLOD = true,
  maxRenderDistance = 100,
  castShadow = false,
  receiveShadow = true,
  animate = false,
  animationSpeed = 1
}) => {
  const meshRef = useRef<THREE.InstancedMesh>(null!);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  
  // Créer la géométrie selon le type
  const bufferGeometry = useMemo(() => {
    if (geometry instanceof THREE.BufferGeometry) {
      return geometry;
    }
    
    switch (geometry) {
      case 'box':
        return new THREE.BoxGeometry(1, 1, 1);
      case 'sphere':
        return new THREE.SphereGeometry(0.5, 16, 16);
      case 'cylinder':
        return new THREE.CylinderGeometry(0.5, 0.5, 1, 16);
      case 'cone':
        return new THREE.ConeGeometry(0.5, 1, 16);
      default:
        return new THREE.BoxGeometry(1, 1, 1);
    }
  }, [geometry]);

  // Créer le matériau par défaut si non fourni
  const instanceMaterial = useMemo(() => {
    if (material) return material;
    
    return new THREE.MeshStandardMaterial({
      color: 0x808080,
      roughness: 0.7,
      metalness: 0.1
    });
  }, [material]);

  // Initialiser les matrices de transformation
  useEffect(() => {
    if (!meshRef.current) return;
    
    const mesh = meshRef.current;
    const colorArray = new Float32Array(instances.length * 3);
    
    instances.forEach((instance, i) => {
      // Position
      dummy.position.set(...instance.position);
      
      // Rotation (en radians)
      if (instance.rotation) {
        dummy.rotation.set(
          instance.rotation[0] * Math.PI / 180,
          instance.rotation[1] * Math.PI / 180,
          instance.rotation[2] * Math.PI / 180
        );
      } else {
        dummy.rotation.set(0, 0, 0);
      }
      
      // Scale
      if (instance.scale) {
        if (typeof instance.scale === 'number') {
          dummy.scale.setScalar(instance.scale);
        } else {
          dummy.scale.set(...instance.scale);
        }
      } else {
        dummy.scale.set(1, 1, 1);
      }
      
      // Mise à jour de la matrice
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      
      // Couleur individuelle
      if (instance.color) {
        const color = new THREE.Color(instance.color);
        colorArray[i * 3] = color.r;
        colorArray[i * 3 + 1] = color.g;
        colorArray[i * 3 + 2] = color.b;
      } else {
        colorArray[i * 3] = 1;
        colorArray[i * 3 + 1] = 1;
        colorArray[i * 3 + 2] = 1;
      }
    });
    
    // Appliquer les couleurs
    mesh.geometry.setAttribute('color', new THREE.InstancedBufferAttribute(colorArray, 3));
    
    // Indiquer que les matrices ont été mises à jour
    mesh.instanceMatrix.needsUpdate = true;
    
    // Configurer le matériau pour utiliser les couleurs d'instance
    if (instanceMaterial instanceof THREE.MeshStandardMaterial ||
        instanceMaterial instanceof THREE.MeshBasicMaterial ||
        instanceMaterial instanceof THREE.MeshPhongMaterial) {
      instanceMaterial.vertexColors = true;
    }
  }, [instances, dummy]);

  // Animation optionnelle et culling LOD
  useFrame((state, delta) => {
    if (!meshRef.current) return;
    
    const mesh = meshRef.current;
    const camera = state.camera;
    let visibleCount = 0;
    
    instances.forEach((instance, i) => {
      // Position de l'instance
      dummy.position.set(...instance.position);
      
      // LOD et frustum culling
      if (enableLOD) {
        const distance = dummy.position.distanceTo(camera.position);
        const isInFrustum = lodManager.isInFrustum(dummy.position, 2);
        
        // Masquer les instances trop lointaines ou hors frustum
        if (distance > maxRenderDistance || !isInFrustum) {
          dummy.scale.set(0, 0, 0); // Scale à 0 pour masquer
        } else {
          // Restaurer le scale original
          if (instance.scale) {
            if (typeof instance.scale === 'number') {
              dummy.scale.setScalar(instance.scale);
            } else {
              dummy.scale.set(...instance.scale);
            }
          } else {
            dummy.scale.set(1, 1, 1);
          }
          visibleCount++;
        }
      }
      
      // Animation (rotation simple)
      if (animate) {
        const time = state.clock.getElapsedTime() * animationSpeed;
        dummy.rotation.y = (instance.rotation?.[1] || 0) * Math.PI / 180 + time;
        
        // Animation flottante pour certains objets
        if (instance.userData?.float) {
          dummy.position.y = instance.position[1] + Math.sin(time + i) * 0.2;
        }
      } else if (instance.rotation) {
        dummy.rotation.set(
          instance.rotation[0] * Math.PI / 180,
          instance.rotation[1] * Math.PI / 180,
          instance.rotation[2] * Math.PI / 180
        );
      }
      
      // Mise à jour de la matrice
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    
    // Marquer les matrices comme nécessitant une mise à jour
    mesh.instanceMatrix.needsUpdate = true;
    
    // Ajuster le nombre d'instances visibles pour optimiser encore plus
    // (Three.js 137+ supporte le dynamic instance count)
    if ('count' in mesh) {
      mesh.count = instances.length; // Toujours rendre toutes, mais avec scale 0 pour les masquées
    }
    
    // Log périodique des performances
    if (Math.random() < 0.001) {
      console.log(`🎯 Instanced Objects: ${visibleCount}/${instances.length} visibles`);
    }
  });

  return (
    <instancedMesh
      ref={meshRef}
      args={[bufferGeometry, instanceMaterial, instances.length]}
      castShadow={castShadow}
      receiveShadow={receiveShadow}
    />
  );
};

// Composant helper pour créer rapidement des décorations
export const SceneDecorations: React.FC<{
  decorationType: 'trees' | 'rocks' | 'grass' | 'lights';
  count: number;
  area: { width: number; depth: number };
  yPosition?: number;
}> = ({ decorationType, count, area, yPosition = 0 }) => {
  // Générer des positions aléatoires
  const instances = useMemo(() => {
    const positions: InstanceData[] = [];
    
    for (let i = 0; i < count; i++) {
      const x = (Math.random() - 0.5) * area.width;
      const z = (Math.random() - 0.5) * area.depth;
      const scale = 0.8 + Math.random() * 0.4; // Variation de taille
      
      positions.push({
        position: [x, yPosition, z],
        rotation: [0, Math.random() * 360, 0],
        scale: scale,
        color: decorationType === 'trees' ? '#2d5a1f' : 
               decorationType === 'rocks' ? '#666666' :
               decorationType === 'grass' ? '#4a7c31' : '#ffeeaa',
        userData: { type: decorationType }
      });
    }
    
    return positions;
  }, [count, area, yPosition, decorationType]);

  // Géométrie et matériau selon le type
  const geometry = decorationType === 'trees' ? 'cone' :
                  decorationType === 'rocks' ? 'box' :
                  decorationType === 'grass' ? 'cylinder' : 'sphere';
  
  const material = useMemo(() => {
    const baseColor = decorationType === 'trees' ? '#2d5a1f' :
                     decorationType === 'rocks' ? '#666666' :
                     decorationType === 'grass' ? '#4a7c31' : '#ffeeaa';
    
    return new THREE.MeshStandardMaterial({
      color: baseColor,
      roughness: decorationType === 'rocks' ? 0.9 : 0.7,
      metalness: decorationType === 'lights' ? 0.8 : 0.1,
      emissive: decorationType === 'lights' ? '#ffeeaa' : '#000000',
      emissiveIntensity: decorationType === 'lights' ? 0.5 : 0
    });
  }, [decorationType]);

  return (
    <InstancedObjects
      geometry={geometry}
      material={material}
      instances={instances}
      enableLOD={true}
      maxRenderDistance={decorationType === 'grass' ? 30 : 50}
      castShadow={decorationType === 'trees' || decorationType === 'rocks'}
      receiveShadow={true}
      animate={decorationType === 'lights'}
      animationSpeed={0.5}
    />
  );
};