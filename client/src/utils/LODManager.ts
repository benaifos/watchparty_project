/**
 * LODManager.ts - Level of Detail Management System
 * 
 * Optimise les performances 3D en réduisant la qualité des objets distants
 * - LOD Distance-based: modèles haute/moyenne/faible qualité selon la distance
 * - LOD Frustum Culling: masque les objets hors de la vue de la caméra
 * - LOD Performance-based: ajuste automatiquement selon les FPS
 */

import * as THREE from 'three';

export interface LODLevel {
  distance: number;
  detail: 'high' | 'medium' | 'low' | 'hidden';
  enableShadows: boolean;
  enableAnimations: boolean;
  textureResolution: number; // Multiplier 1.0 = full, 0.5 = half, 0.25 = quarter
  geometryComplexity: number; // Multiplier for mesh detail
}

export interface LODSettings {
  levels: LODLevel[];
  frustumCulling: boolean;
  performanceBased: boolean;
  targetFPS: number;
  maxPlayers: number;
}

export class LODManager {
  private camera: THREE.Camera | null = null;
  private scene: THREE.Scene | null = null;
  private frustum = new THREE.Frustum();
  private cameraMatrix = new THREE.Matrix4();
  
  // Performance monitoring
  private frameRates: number[] = [];
  private lastFrameTime = performance.now();
  private performanceLevel: 'high' | 'medium' | 'low' = 'high';
  
  // Default LOD settings optimized for multiplayer
  private settings: LODSettings = {
    levels: [
      {
        distance: 0,
        detail: 'high',
        enableShadows: true,
        enableAnimations: true,
        textureResolution: 1.0,
        geometryComplexity: 1.0
      },
      {
        distance: 15,
        detail: 'medium',
        enableShadows: true,
        enableAnimations: true,
        textureResolution: 0.5,
        geometryComplexity: 0.7
      },
      {
        distance: 30,
        detail: 'low',
        enableShadows: false,
        enableAnimations: false,
        textureResolution: 0.25,
        geometryComplexity: 0.3
      },
      {
        distance: 50,
        detail: 'hidden',
        enableShadows: false,
        enableAnimations: false,
        textureResolution: 0.1,
        geometryComplexity: 0.1
      }
    ],
    frustumCulling: true,
    performanceBased: true,
    targetFPS: 60,
    maxPlayers: 20
  };

  constructor(settings?: Partial<LODSettings>) {
    if (settings) {
      this.settings = { ...this.settings, ...settings };
    }
  }

  setCamera(camera: THREE.Camera): void {
    this.camera = camera;
  }

  setScene(scene: THREE.Scene): void {
    this.scene = scene;
  }

  /**
   * Calcule le niveau LOD pour un objet basé sur la distance et les performances
   */
  calculateLODLevel(
    objectPosition: THREE.Vector3,
    cameraPosition: THREE.Vector3,
    playerCount: number = 1
  ): LODLevel {
    const distance = objectPosition.distanceTo(cameraPosition);
    
    // Ajustement basé sur les performances
    let distanceMultiplier = 1.0;
    if (this.settings.performanceBased) {
      switch (this.performanceLevel) {
        case 'low':
          distanceMultiplier = 0.5; // LOD plus agressif
          break;
        case 'medium':
          distanceMultiplier = 0.7;
          break;
        case 'high':
          distanceMultiplier = 1.0;
          break;
      }
    }

    // Ajustement basé sur le nombre de joueurs
    const playerMultiplier = Math.max(0.3, 1.0 - (playerCount / this.settings.maxPlayers) * 0.7);
    const adjustedDistance = distance * distanceMultiplier * playerMultiplier;

    // Trouve le niveau LOD approprié
    for (let i = this.settings.levels.length - 1; i >= 0; i--) {
      const level = this.settings.levels[i];
      if (adjustedDistance >= level.distance) {
        return level;
      }
    }

    return this.settings.levels[0]; // Fallback au plus haut niveau
  }

  /**
   * Vérifie si un objet est dans le frustum de la caméra (visible)
   */
  isInFrustum(objectPosition: THREE.Vector3, boundingRadius: number = 2): boolean {
    if (!this.camera || !this.settings.frustumCulling) {
      return true; // Si pas de camera ou frustum culling désactivé
    }

    // Met à jour le frustum de la caméra
    this.cameraMatrix.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.cameraMatrix);

    // Teste si la sphère englobante de l'objet intersecte le frustum
    const sphere = new THREE.Sphere(objectPosition, boundingRadius);
    return this.frustum.intersectsSphere(sphere);
  }

  /**
   * Met à jour les statistiques de performance
   */
  updatePerformance(): void {
    if (!this.settings.performanceBased) return;

    const currentTime = performance.now();
    const deltaTime = currentTime - this.lastFrameTime;
    const currentFPS = 1000 / deltaTime;

    // Garde un historique des 60 dernières frames
    this.frameRates.push(currentFPS);
    if (this.frameRates.length > 60) {
      this.frameRates.shift();
    }

    // Calcule la FPS moyenne
    const averageFPS = this.frameRates.reduce((sum, fps) => sum + fps, 0) / this.frameRates.length;

    // Ajuste le niveau de performance
    if (averageFPS < this.settings.targetFPS * 0.7) {
      this.performanceLevel = 'low';
    } else if (averageFPS < this.settings.targetFPS * 0.85) {
      this.performanceLevel = 'medium';
    } else {
      this.performanceLevel = 'high';
    }

    this.lastFrameTime = currentTime;
  }

  /**
   * Optimise automatiquement les paramètres LOD selon le nombre de joueurs
   */
  autoOptimize(playerCount: number): void {
    if (playerCount > 15) {
      // Beaucoup de joueurs : LOD agressif
      this.settings.levels = [
        { distance: 0, detail: 'high', enableShadows: true, enableAnimations: true, textureResolution: 0.8, geometryComplexity: 0.8 },
        { distance: 10, detail: 'medium', enableShadows: false, enableAnimations: true, textureResolution: 0.4, geometryComplexity: 0.5 },
        { distance: 20, detail: 'low', enableShadows: false, enableAnimations: false, textureResolution: 0.2, geometryComplexity: 0.3 },
        { distance: 30, detail: 'hidden', enableShadows: false, enableAnimations: false, textureResolution: 0.1, geometryComplexity: 0.1 }
      ];
    } else if (playerCount > 8) {
      // Moyennement de joueurs : LOD modéré
      this.settings.levels = [
        { distance: 0, detail: 'high', enableShadows: true, enableAnimations: true, textureResolution: 1.0, geometryComplexity: 1.0 },
        { distance: 15, detail: 'medium', enableShadows: true, enableAnimations: true, textureResolution: 0.6, geometryComplexity: 0.7 },
        { distance: 25, detail: 'low', enableShadows: false, enableAnimations: false, textureResolution: 0.3, geometryComplexity: 0.4 },
        { distance: 40, detail: 'hidden', enableShadows: false, enableAnimations: false, textureResolution: 0.1, geometryComplexity: 0.1 }
      ];
    } else {
      // Peu de joueurs : LOD conservateur (haute qualité)
      this.settings.levels = [
        { distance: 0, detail: 'high', enableShadows: true, enableAnimations: true, textureResolution: 1.0, geometryComplexity: 1.0 },
        { distance: 20, detail: 'medium', enableShadows: true, enableAnimations: true, textureResolution: 0.7, geometryComplexity: 0.8 },
        { distance: 35, detail: 'low', enableShadows: false, enableAnimations: true, textureResolution: 0.4, geometryComplexity: 0.5 },
        { distance: 50, detail: 'hidden', enableShadows: false, enableAnimations: false, textureResolution: 0.2, geometryComplexity: 0.2 }
      ];
    }

    // LOD auto-optimized for player count
  }

  /**
   * Retourne les statistiques de performance actuelles
   */
  getPerformanceStats(): {
    averageFPS: number;
    performanceLevel: string;
    playerCount: number;
  } {
    const averageFPS = this.frameRates.length > 0 
      ? this.frameRates.reduce((sum, fps) => sum + fps, 0) / this.frameRates.length
      : 0;

    return {
      averageFPS: Math.round(averageFPS),
      performanceLevel: this.performanceLevel,
      playerCount: 0 // Cette valeur sera mise à jour par le composant parent
    };
  }

  /**
   * Applique les paramètres LOD à un objet Three.js
   */
  applyLOD(
    object: THREE.Object3D,
    lodLevel: LODLevel,
    isVisible: boolean
  ): void {
    if (!object) return;

    // Visibilité générale
    object.visible = isVisible && lodLevel.detail !== 'hidden';

    // Traverse tous les enfants de l'objet
    object.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        // Gestion des ombres
        child.castShadow = lodLevel.enableShadows;
        child.receiveShadow = lodLevel.enableShadows;

        // Gestion des matériaux et textures
        if (child.material) {
          const materials = Array.isArray(child.material) ? child.material : [child.material];
          materials.forEach((material) => {
            // Ajuste la qualité des textures si nécessaire
            // Note: Cette partie nécessiterait une implémentation plus avancée
            // pour redimensionner dynamiquement les textures
          });
        }
      }
    });

    // Marque l'objet comme ayant besoin d'une mise à jour
    object.updateMatrixWorld(true);
  }

  /**
   * Reset les paramètres LOD aux valeurs par défaut
   */
  reset(): void {
    this.performanceLevel = 'high';
    this.frameRates = [];
    console.log('🔄 LOD Manager reset');
  }
}

// Instance globale du LOD Manager
export const lodManager = new LODManager();