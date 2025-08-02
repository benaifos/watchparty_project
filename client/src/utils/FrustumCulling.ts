/**
 * FrustumCulling.ts
 * 
 * Système de frustum culling et occlusion culling optimisé
 * pour masquer les objets non visibles et améliorer les performances
 */

import * as THREE from 'three';

export interface CullableObject {
  object: THREE.Object3D;
  boundingSphere: THREE.Sphere;
  isStatic: boolean;
  lastCulled: number;
  priority: number; // 0 = le plus important, plus élevé = moins important
}

export interface CullingStats {
  totalObjects: number;
  culledObjects: number;
  cullingTime: number;
  visibleObjects: number;
}

class FrustumCullingManager {
  private frustum = new THREE.Frustum();
  private cameraMatrix = new THREE.Matrix4();
  private cullableObjects = new Map<string, CullableObject>();
  private lastUpdateTime = 0;
  private updateInterval = 100; // Mise à jour toutes les 100ms
  private maxCullingTime = 2; // Maximum 2ms par frame pour le culling
  private stats: CullingStats = {
    totalObjects: 0,
    culledObjects: 0,
    cullingTime: 0,
    visibleObjects: 0
  };

  // Configuration du culling par distance
  private distanceThresholds = {
    players: 100,
    effects: 50,
    environment: 200,
    ui: Infinity,
    particles: 30
  };

  // Occlusion culling simplifié
  private occluders: THREE.Object3D[] = [];
  private enableOcclusionCulling = false;

  /**
   * Enregistre un objet pour le culling
   */
  registerObject(
    id: string, 
    object: THREE.Object3D, 
    type: keyof typeof this.distanceThresholds = 'environment',
    isStatic: boolean = false,
    priority: number = 1
  ): void {
    // Calculer la bounding sphere
    const box = new THREE.Box3().setFromObject(object);
    const boundingSphere = new THREE.Sphere();
    box.getBoundingSphere(boundingSphere);
    
    // Si la bounding sphere est invalide, utiliser une sphere par défaut
    if (!isFinite(boundingSphere.radius) || boundingSphere.radius === 0) {
      boundingSphere.center.copy(object.position);
      boundingSphere.radius = 1.0;
    }

    const cullableObject: CullableObject = {
      object,
      boundingSphere,
      isStatic,
      lastCulled: 0,
      priority
    };

    this.cullableObjects.set(id, cullableObject);
    
    // Taguer l'objet avec le type pour la distance de culling
    object.userData.cullingType = type;
    object.userData.cullingId = id;
    
    console.log(`📊 Registered object for culling: ${id} (type: ${type}, static: ${isStatic})`);
  }

  /**
   * Désenregistre un objet du culling
   */
  unregisterObject(id: string): void {
    const cullableObject = this.cullableObjects.get(id);
    if (cullableObject) {
      // Restaurer la visibilité
      cullableObject.object.visible = true;
      this.cullableObjects.delete(id);
      console.log(`📊 Unregistered object from culling: ${id}`);
    }
  }

  /**
   * Met à jour le frustum culling
   */
  updateCulling(camera: THREE.Camera, deltaTime: number): CullingStats {
    const now = Date.now();
    if (now - this.lastUpdateTime < this.updateInterval) {
      return this.stats;
    }

    const startTime = performance.now();
    
    // Mettre à jour la matrice de la caméra et le frustum
    this.cameraMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.cameraMatrix);

    let totalObjects = 0;
    let culledObjects = 0;
    let visibleObjects = 0;
    const maxTimePerFrame = this.maxCullingTime;
    
    // Position de la caméra pour le distance culling
    const cameraPosition = camera.position;

    for (const [id, cullableObject] of this.cullableObjects) {
      totalObjects++;
      
      // Vérifier le temps disponible
      const elapsedTime = performance.now() - startTime;
      if (elapsedTime > maxTimePerFrame) {
        // Temps écoulé, reporter le reste au prochain frame
        break;
      }

      const { object, boundingSphere, isStatic, priority } = cullableObject;
      
      // Skip les objets statiques qui n'ont pas bougé récemment
      if (isStatic && (now - cullableObject.lastCulled) < 1000) {
        if (!object.visible) culledObjects++;
        else visibleObjects++;
        continue;
      }

      // Mettre à jour la position de la bounding sphere
      boundingSphere.center.copy(object.position);
      
      let isVisible = true;
      let cullingReason = '';

      // 1. Distance culling
      const distance = cameraPosition.distanceTo(object.position);
      const cullingType = object.userData.cullingType as keyof typeof this.distanceThresholds;
      const maxDistance = this.distanceThresholds[cullingType] || this.distanceThresholds.environment;
      
      if (distance > maxDistance) {
        isVisible = false;
        cullingReason = 'distance';
      }

      // 2. Frustum culling
      if (isVisible && !this.frustum.intersectsSphere(boundingSphere)) {
        isVisible = false;
        cullingReason = 'frustum';
      }

      // 3. Occlusion culling simplifié (optionnel)
      if (isVisible && this.enableOcclusionCulling && this.occluders.length > 0) {
        if (this.isOccluded(object.position, cameraPosition)) {
          isVisible = false;
          cullingReason = 'occlusion';
        }
      }

      // 4. Priority culling sous forte charge
      if (isVisible && priority > 2 && totalObjects > 100) {
        // Culler les objets de faible priorité si beaucoup d'objets
        if (Math.random() < 0.3) {
          isVisible = false;
          cullingReason = 'priority';
        }
      }

      // Appliquer la visibilité
      if (object.visible !== isVisible) {
        object.visible = isVisible;
        cullableObject.lastCulled = now;
        
        // Log pour debug (rare)
        if (Math.random() < 0.01) {
          console.log(`👁️ Object ${id} ${isVisible ? 'shown' : 'culled'} (${cullingReason})`);
        }
      }

      if (isVisible) {
        visibleObjects++;
      } else {
        culledObjects++;
      }
    }

    const cullingTime = performance.now() - startTime;
    this.lastUpdateTime = now;

    this.stats = {
      totalObjects,
      culledObjects,
      cullingTime,
      visibleObjects
    };

    // Log des stats périodiquement
    if (now % 5000 < this.updateInterval) {
      console.log(`📊 Culling stats: ${visibleObjects}/${totalObjects} visible (${cullingTime.toFixed(2)}ms)`);
    }

    return this.stats;
  }

  /**
   * Occlusion culling simplifié par raycasting
   */
  private isOccluded(objectPosition: THREE.Vector3, cameraPosition: THREE.Vector3): boolean {
    if (this.occluders.length === 0) return false;

    const direction = new THREE.Vector3().subVectors(objectPosition, cameraPosition).normalize();
    const distance = cameraPosition.distanceTo(objectPosition);
    
    const raycaster = new THREE.Raycaster(cameraPosition, direction, 0, distance - 0.1);
    
    for (const occluder of this.occluders) {
      const intersections = raycaster.intersectObject(occluder, true);
      if (intersections.length > 0) {
        return true; // Objet occulté
      }
    }
    
    return false;
  }

  /**
   * Ajoute un objet comme occluder pour l'occlusion culling
   */
  addOccluder(object: THREE.Object3D): void {
    this.occluders.push(object);
    console.log(`🚧 Added occluder: ${object.name || 'unnamed'}`);
  }

  /**
   * Retire un occluder
   */
  removeOccluder(object: THREE.Object3D): void {
    const index = this.occluders.indexOf(object);
    if (index !== -1) {
      this.occluders.splice(index, 1);
      console.log(`🚧 Removed occluder: ${object.name || 'unnamed'}`);
    }
  }

  /**
   * Active/désactive l'occlusion culling
   */
  setOcclusionCulling(enabled: boolean): void {
    this.enableOcclusionCulling = enabled;
    console.log(`👁️ Occlusion culling: ${enabled ? 'enabled' : 'disabled'}`);
  }

  /**
   * Configure les seuils de distance par type
   */
  setDistanceThreshold(type: keyof typeof this.distanceThresholds, distance: number): void {
    this.distanceThresholds[type] = distance;
    console.log(`📏 Distance threshold for ${type}: ${distance}`);
  }

  /**
   * Configure l'intervalle de mise à jour
   */
  setUpdateInterval(interval: number): void {
    this.updateInterval = Math.max(50, interval); // Minimum 50ms
    console.log(`⏱️ Culling update interval: ${this.updateInterval}ms`);
  }

  /**
   * Obtient les statistiques actuelles
   */
  getStats(): CullingStats {
    return { ...this.stats };
  }

  /**
   * Force la mise à jour de tous les objets
   */
  forceUpdate(): void {
    this.lastUpdateTime = 0;
    for (const cullableObject of this.cullableObjects.values()) {
      cullableObject.lastCulled = 0;
    }
    console.log('🔄 Forced culling update');
  }

  /**
   * Nettoie les objets invalides
   */
  cleanup(): void {
    let cleaned = 0;
    for (const [id, cullableObject] of this.cullableObjects) {
      if (!cullableObject.object.parent) {
        this.cullableObjects.delete(id);
        cleaned++;
      }
    }
    
    if (cleaned > 0) {
      console.log(`🧹 Cleaned ${cleaned} invalid cullable objects`);
    }
  }

  /**
   * Active/désactive le culling entièrement
   */
  setEnabled(enabled: boolean): void {
    if (!enabled) {
      // Restaurer la visibilité de tous les objets
      for (const cullableObject of this.cullableObjects.values()) {
        cullableObject.object.visible = true;
      }
    }
    console.log(`📊 Frustum culling: ${enabled ? 'enabled' : 'disabled'}`);
  }

  /**
   * Réinitialise le système
   */
  reset(): void {
    // Restaurer la visibilité
    for (const cullableObject of this.cullableObjects.values()) {
      cullableObject.object.visible = true;
    }
    
    this.cullableObjects.clear();
    this.occluders.length = 0;
    this.lastUpdateTime = 0;
    
    console.log('🔄 Frustum culling system reset');
  }
}

// Instance singleton
export const FrustumCulling = new FrustumCullingManager();

// Hook React pour utiliser le frustum culling
import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';

export const useFrustumCulling = (
  enabled: boolean = true,
  updateInterval: number = 100
) => {
  const { camera } = useThree();
  const statsRef = useRef<CullingStats>({ totalObjects: 0, culledObjects: 0, cullingTime: 0, visibleObjects: 0 });

  useEffect(() => {
    FrustumCulling.setUpdateInterval(updateInterval);
    FrustumCulling.setEnabled(enabled);
    
    return () => {
      FrustumCulling.setEnabled(false);
    };
  }, [enabled, updateInterval]);

  useFrame((state, deltaTime) => {
    if (enabled) {
      statsRef.current = FrustumCulling.updateCulling(camera, deltaTime);
    }
  });

  return {
    registerObject: (id: string, object: THREE.Object3D, type?: keyof typeof FrustumCulling['distanceThresholds'], isStatic?: boolean, priority?: number) => 
      FrustumCulling.registerObject(id, object, type, isStatic, priority),
    unregisterObject: (id: string) => FrustumCulling.unregisterObject(id),
    addOccluder: (object: THREE.Object3D) => FrustumCulling.addOccluder(object),
    removeOccluder: (object: THREE.Object3D) => FrustumCulling.removeOccluder(object),
    setOcclusionCulling: (enabled: boolean) => FrustumCulling.setOcclusionCulling(enabled),
    setDistanceThreshold: (type: keyof typeof FrustumCulling['distanceThresholds'], distance: number) => 
      FrustumCulling.setDistanceThreshold(type, distance),
    getStats: () => statsRef.current || { totalObjects: 0, culledObjects: 0, cullingTime: 0, visibleObjects: 0 },
    forceUpdate: () => FrustumCulling.forceUpdate(),
    cleanup: () => FrustumCulling.cleanup()
  };
};

// Hook pour enregistrer automatiquement un objet au culling
export const useCullableObject = (
  id: string,
  objectRef: React.RefObject<THREE.Object3D>,
  type: keyof typeof FrustumCulling['distanceThresholds'] = 'environment',
  isStatic: boolean = false,
  priority: number = 1,
  enabled: boolean = true
) => {
  useEffect(() => {
    if (!enabled || !objectRef.current) return;

    FrustumCulling.registerObject(id, objectRef.current, type, isStatic, priority);

    return () => {
      FrustumCulling.unregisterObject(id);
    };
  }, [id, objectRef.current, type, isStatic, priority, enabled]);
};