/**
 * useEnvironmentCollision.ts
 * 
 * Hook pour gestion simple des collisions environnement via raycasting
 * Alternative légère à la physique complète pour les murs/obstacles
 */

import { useRef, useCallback } from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';

interface CollisionResult {
  canMove: boolean;
  correctedPosition?: THREE.Vector3;
  hitPoint?: THREE.Vector3;
  hitNormal?: THREE.Vector3;
}

export const useEnvironmentCollision = () => {
  const { scene } = useThree();
  const raycaster = useRef(new THREE.Raycaster());
  const collisionMeshes = useRef<THREE.Mesh[]>([]);

  // Initialiser les meshes de collision depuis la scène
  const initializeCollisionMeshes = useCallback(() => {
    collisionMeshes.current = [];
    
    scene.traverse((child) => {
      if (child instanceof THREE.Mesh && child.geometry) {
        // Inclure tous les meshes MÊME les invisibles pour collision
        const name = child.name.toLowerCase();
        const shouldExclude = [
          'light', 'camera', 'helper', 'trigger', 'spawn', 
          'decoration', 'particle', 'sky'
        ].some(excluded => name.includes(excluded));
        
        // Forcer l'inclusion du sol invisible et autres éléments de collision
        const isCollisionMesh = name.includes('collision') || name.includes('ground') || 
                               child.visible === false || // Inclure meshes invisibles
                               child.geometry instanceof THREE.PlaneGeometry;
        
        if (!shouldExclude || isCollisionMesh) {
          collisionMeshes.current.push(child);
          console.log(`✅ Added collision mesh: ${child.name || 'unnamed'} (visible: ${child.visible})`);
        }
      }
    });
    
    console.log(`🎯 Initialized ${collisionMeshes.current.length} collision meshes for raycasting`);
    
    // Debug: lister TOUS les meshes détectés avec plus de détails
    collisionMeshes.current.forEach((mesh, index) => {
      const bbox = new THREE.Box3().setFromObject(mesh);
      console.log(`  - Mesh ${index}: ${mesh.name || 'unnamed'} at Y=${mesh.position.y.toFixed(1)}, bbox: Y=${bbox.min.y.toFixed(1)} to ${bbox.max.y.toFixed(1)}, visible=${mesh.visible}`);
    });
  }, [scene]);

  // Vérifier collision dans une direction
  const checkCollision = useCallback((
    from: THREE.Vector3, 
    direction: THREE.Vector3, 
    maxDistance: number = 1.0
  ): CollisionResult => {
    if (collisionMeshes.current.length === 0) {
      return { canMove: true };
    }

    // Normaliser la direction
    const normalizedDirection = direction.clone().normalize();
    
    // Configurer le raycaster
    raycaster.current.set(from, normalizedDirection);
    raycaster.current.far = maxDistance;

    // Tester les intersections
    const intersects = raycaster.current.intersectObjects(collisionMeshes.current, false);
    
    if (intersects.length > 0) {
      const hit = intersects[0];
      
      // Si la collision est très proche, empêcher le mouvement
      if (hit.distance < maxDistance) {
        return {
          canMove: false,
          hitPoint: hit.point,
          hitNormal: hit.face?.normal || new THREE.Vector3(0, 1, 0)
        };
      }
    }

    return { canMove: true };
  }, []);

  // Vérifier mouvement proposé
  const checkMovement = useCallback((
    currentPosition: THREE.Vector3,
    targetPosition: THREE.Vector3,
    playerRadius: number = 0.5
  ): CollisionResult => {
    // Calculer la direction et distance du mouvement
    const movement = targetPosition.clone().sub(currentPosition);
    const distance = movement.length();
    
    if (distance < 0.001) {
      return { canMove: true };
    }

    const direction = movement.normalize();
    
    // Position du joueur légèrement surélevée pour éviter le sol
    const checkPosition = currentPosition.clone();
    checkPosition.y += 1.0; // Hauteur du centre du joueur
    
    // Test de collision principal
    const mainCollision = checkCollision(checkPosition, direction, distance + playerRadius);
    
    if (!mainCollision.canMove) {
      // Essayer un mouvement le long de la surface
      if (mainCollision.hitNormal) {
        const slideDirection = direction.clone()
          .sub(mainCollision.hitNormal.clone().multiplyScalar(direction.dot(mainCollision.hitNormal)))
          .normalize();
        
        const slideTarget = currentPosition.clone().add(slideDirection.multiplyScalar(distance * 0.5));
        const slideMovement = slideTarget.clone().sub(currentPosition);
        const slideDistance = slideMovement.length();
        
        if (slideDistance > 0.001) {
          const slideCollision = checkCollision(
            checkPosition, 
            slideMovement.normalize(), 
            slideDistance + playerRadius
          );
          
          if (slideCollision.canMove) {
            return {
              canMove: true,
              correctedPosition: slideTarget
            };
          }
        }
      }
      
      return { canMove: false };
    }

    return { canMove: true };
  }, [checkCollision]);

  // Vérifier le sol en dessous pour les escaliers
  const checkGroundBelow = useCallback((
    position: THREE.Vector3,
    maxDistance: number = 10.0
  ): { hasGround: boolean; groundY?: number; groundNormal?: THREE.Vector3 } => {
    if (collisionMeshes.current.length === 0) {
      console.log(`❌ No collision meshes available for ground check`);
      return { hasGround: false };
    }

    // Raycast vers le bas depuis la position du joueur
    const downDirection = new THREE.Vector3(0, -1, 0);
    
    // Configuration du raycaster selon la documentation Three.js
    raycaster.current.set(position, downDirection);
    raycaster.current.near = 0;
    raycaster.current.far = maxDistance;
    
    // Debug: afficher la configuration du raycast
    if (Math.random() < 0.01) {
      console.log(`🔍 Raycast from (${position.x.toFixed(2)}, ${position.y.toFixed(2)}, ${position.z.toFixed(2)}) down for ${maxDistance}m`);
      console.log(`🔍 Testing against ${collisionMeshes.current.length} meshes`);
    }

    // Tester les intersections avec récursion pour enfants
    const intersects = raycaster.current.intersectObjects(collisionMeshes.current, true);
    
    if (intersects.length > 0) {
      // Trier par distance pour prendre le plus proche
      intersects.sort((a, b) => a.distance - b.distance);
      const hit = intersects[0];
      
      // Debug détaillé - PLUS FRÉQUENT pour voir le problème
      if (Math.random() < 0.1) {
        console.log(`🎯 Ground HIT: distance=${hit.distance.toFixed(2)}m, Y=${hit.point.y.toFixed(2)}, object=${hit.object.name || 'unnamed'}`);
      }
      
      return {
        hasGround: true,
        groundY: hit.point.y,
        groundNormal: hit.face?.normal || new THREE.Vector3(0, 1, 0)
      };
    }

    // Debug quand pas de sol - PLUS FRÉQUENT
    if (Math.random() < 0.1) {
      console.log(`❌ NO GROUND detected from Y=${position.y.toFixed(2)}`);
    }

    return { hasGround: false };
  }, []);

  // Calculer la position Y ajustée pour suivre le sol/escaliers
  const getAdjustedPosition = useCallback((
    currentPosition: THREE.Vector3,
    targetPosition: THREE.Vector3,
    playerHeight: number = 1.6
  ): THREE.Vector3 => {
    // Vérifier le sol sous la position cible (depuis plus haut pour mieux détecter)
    const checkFromPosition = new THREE.Vector3(targetPosition.x, Math.max(targetPosition.y, currentPosition.y) + 5, targetPosition.z);
    const groundCheck = checkGroundBelow(checkFromPosition, 15.0);
    
    const adjustedPosition = targetPosition.clone();
    
    if (groundCheck.hasGround && groundCheck.groundY !== undefined) {
      const newGroundY = groundCheck.groundY + playerHeight * 0.5;
      
      // SÉCURITÉ: Empêcher montée vers le ciel
      const maxAllowedY = Math.max(currentPosition.y + 0.2, 10); // Maximum 10m ou +0.2m par frame
      const safeGroundY = Math.min(newGroundY, maxAllowedY);
      
      adjustedPosition.y = safeGroundY;
      
      // Debug TRÈS fréquent pour voir ce qui se passe
      console.log(`🌍 GROUND ADJUST: Ground Y=${groundCheck.groundY.toFixed(2)}, safe Y=${safeGroundY.toFixed(2)}, was=${currentPosition.y.toFixed(2)}`);
    } else {
      // Pas de sol détecté, appliquer gravité douce
      const fallSpeed = 0.1; // Réduit pour éviter chute brutale
      adjustedPosition.y = Math.max(currentPosition.y - fallSpeed, 0);
      
      console.log(`⬇️ NO GROUND: Falling from Y=${currentPosition.y.toFixed(2)} to Y=${adjustedPosition.y.toFixed(2)}`);
    }
    
    return adjustedPosition;
  }, [checkGroundBelow]);

  return {
    initializeCollisionMeshes,
    checkCollision,
    checkMovement,
    checkGroundBelow,
    getAdjustedPosition,
    collisionMeshCount: collisionMeshes.current.length
  };
};