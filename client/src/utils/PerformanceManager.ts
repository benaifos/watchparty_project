/**
 * PerformanceManager.ts
 * 
 * Gestionnaire centralisé des performances qui adapte dynamiquement
 * la qualité des effets selon les FPS et la charge GPU
 */

export interface PerformanceMetrics {
  fps: number;
  frameTime: number;
  gpuTime?: number;
  memoryUsed?: number;
}

export interface PerformanceSettings {
  maxParticles: number;
  rayMarchingSteps: number;
  shadowResolution: number;
  enablePostProcessing: boolean;
  auraLODDistance: number;
  enableVolumetricEffects: boolean;
  particleLODLevels: number[];
}

export type PerformanceLevel = 'ultra' | 'high' | 'medium' | 'low' | 'potato';

class PerformanceManagerClass {
  private metrics: PerformanceMetrics = {
    fps: 60,
    frameTime: 16.67
  };
  
  private settings: Record<PerformanceLevel, PerformanceSettings> = {
    ultra: {
      maxParticles: 10000,
      rayMarchingSteps: 64,
      shadowResolution: 2048,
      enablePostProcessing: true,
      auraLODDistance: 50,
      enableVolumetricEffects: true,
      particleLODLevels: [10000, 5000, 2000, 500]
    },
    high: {
      maxParticles: 5000,
      rayMarchingSteps: 32,
      shadowResolution: 1024,
      enablePostProcessing: true,
      auraLODDistance: 30,
      enableVolumetricEffects: true,
      particleLODLevels: [5000, 2500, 1000, 200]
    },
    medium: {
      maxParticles: 2000,
      rayMarchingSteps: 16,
      shadowResolution: 512,
      enablePostProcessing: true,
      auraLODDistance: 20,
      enableVolumetricEffects: false,
      particleLODLevels: [2000, 1000, 500, 100]
    },
    low: {
      maxParticles: 500,
      rayMarchingSteps: 8,
      shadowResolution: 256,
      enablePostProcessing: false,
      auraLODDistance: 15,
      enableVolumetricEffects: false,
      particleLODLevels: [500, 250, 100, 50]
    },
    potato: {
      maxParticles: 100,
      rayMarchingSteps: 4,
      shadowResolution: 128,
      enablePostProcessing: false,
      auraLODDistance: 10,
      enableVolumetricEffects: false,
      particleLODLevels: [100, 50, 25, 10]
    }
  };

  private currentLevel: PerformanceLevel = 'high';
  private frameTimeHistory: number[] = [];
  private adaptiveEnabled = true;
  private lastAdaptationTime = 0;
  private adaptationInterval = 2000; // 2 secondes entre adaptations
  private silentMode = true; // Mode silencieux par défaut

  /**
   * Met à jour les métriques de performance
   */
  updateMetrics(deltaTime: number) {
    const frameTime = deltaTime * 1000; // Convertir en ms
    this.metrics.frameTime = frameTime;
    this.metrics.fps = 1000 / frameTime;
    
    // Garder un historique des 60 dernières frames
    this.frameTimeHistory.push(frameTime);
    if (this.frameTimeHistory.length > 60) {
      this.frameTimeHistory.shift();
    }
    
    // Adaptation automatique si activée
    if (this.adaptiveEnabled && Date.now() - this.lastAdaptationTime > this.adaptationInterval) {
      this.adaptQuality();
      this.lastAdaptationTime = Date.now();
    }
  }

  /**
   * Adapte automatiquement la qualité selon les performances
   */
  private adaptQuality() {
    if (this.frameTimeHistory.length < 30) return; // Pas assez de données
    
    const avgFrameTime = this.frameTimeHistory.reduce((a, b) => a + b) / this.frameTimeHistory.length;
    const avgFPS = 1000 / avgFrameTime;
    
    const levels: PerformanceLevel[] = ['potato', 'low', 'medium', 'high', 'ultra'];
    const currentIndex = levels.indexOf(this.currentLevel);
    
    // Si FPS < 30, descendre d'un niveau
    if (avgFPS < 30 && currentIndex > 0) {
      this.currentLevel = levels[currentIndex - 1];
      if (!this.silentMode) console.log(`📉 Performance adaptation: Reduced to ${this.currentLevel} (FPS: ${avgFPS.toFixed(1)})`);
    }
    // Si FPS > 50 et stable, monter d'un niveau
    else if (avgFPS > 50 && currentIndex < levels.length - 1) {
      const isStable = this.frameTimeHistory.every(ft => Math.abs(ft - avgFrameTime) < 5);
      if (isStable) {
        this.currentLevel = levels[currentIndex + 1];
        if (!this.silentMode) console.log(`📈 Performance adaptation: Increased to ${this.currentLevel} (FPS: ${avgFPS.toFixed(1)})`);
      }
    }
  }

  /**
   * Calcule le niveau de détail basé sur la distance
   */
  getLODLevel(distance: number): number {
    const maxDistance = this.getCurrentSettings().auraLODDistance;
    const normalized = Math.min(distance / maxDistance, 1);
    
    if (normalized < 0.25) return 0; // Ultra détail
    if (normalized < 0.5) return 1;  // Haut détail
    if (normalized < 0.75) return 2; // Moyen détail
    return 3; // Bas détail
  }

  /**
   * Calcule le nombre de particules selon la distance et le niveau de performance
   */
  getParticleCount(distance: number, baseCount: number): number {
    const lodLevel = this.getLODLevel(distance);
    const settings = this.getCurrentSettings();
    const maxForLevel = settings.particleLODLevels[lodLevel] || settings.maxParticles;
    
    return Math.min(baseCount, maxForLevel);
  }

  /**
   * Calcule le nombre de steps de raymarching selon la distance
   */
  getRayMarchingSteps(distance: number): number {
    const lodLevel = this.getLODLevel(distance);
    const baseSteps = this.getCurrentSettings().rayMarchingSteps;
    
    const stepMultipliers = [1.0, 0.75, 0.5, 0.25];
    return Math.max(4, Math.floor(baseSteps * stepMultipliers[lodLevel]));
  }

  /**
   * Détermine si les effets volumétriques doivent être activés
   */
  shouldUseVolumetricEffects(distance: number): boolean {
    const settings = this.getCurrentSettings();
    if (!settings.enableVolumetricEffects) return false;
    
    const lodLevel = this.getLODLevel(distance);
    return lodLevel <= 1; // Seulement pour les 2 premiers niveaux
  }

  /**
   * Détermine si le post-processing doit être activé
   */
  shouldUsePostProcessing(): boolean {
    return this.getCurrentSettings().enablePostProcessing;
  }

  /**
   * Obtient les paramètres actuels
   */
  getCurrentSettings(): PerformanceSettings {
    return this.settings[this.currentLevel];
  }

  /**
   * Obtient le niveau de performance actuel
   */
  getCurrentLevel(): PerformanceLevel {
    return this.currentLevel;
  }

  /**
   * Force un niveau de performance spécifique
   */
  setLevel(level: PerformanceLevel) {
    this.currentLevel = level;
    this.adaptiveEnabled = false;
    if (!this.silentMode) console.log(`🎛️ Performance level manually set to: ${level}`);
  }

  /**
   * Active/désactive l'adaptation automatique
   */
  setAdaptiveMode(enabled: boolean) {
    this.adaptiveEnabled = enabled;
    if (!this.silentMode) console.log(`🤖 Adaptive performance: ${enabled ? 'enabled' : 'disabled'}`);
  }

  /**
   * Obtient les métriques actuelles
   */
  getMetrics(): PerformanceMetrics {
    return { ...this.metrics };
  }

  /**
   * Calcule si un objet doit être rendu selon sa distance
   */
  shouldRender(distance: number, type: 'shadow' | 'aura' | 'model' | 'particle'): boolean {
    const settings = this.getCurrentSettings();
    
    switch (type) {
      case 'shadow':
        return distance < 20; // Ombres seulement à proximité
      case 'aura':
        return distance < settings.auraLODDistance;
      case 'model':
        return distance < 100; // Modèles visibles plus loin
      case 'particle':
        return distance < settings.auraLODDistance * 0.8;
      default:
        return true;
    }
  }

  /**
   * Obtient la résolution d'ombre recommandée
   */
  getShadowResolution(): number {
    return this.getCurrentSettings().shadowResolution;
  }
}

// Instance singleton
export const PerformanceManager = new PerformanceManagerClass();

// Hook React pour utiliser le gestionnaire de performance
import { useEffect, useState } from 'react';

export const usePerformanceManager = () => {
  const [metrics, setMetrics] = useState<PerformanceMetrics>(PerformanceManager.getMetrics());
  const [level, setLevel] = useState<PerformanceLevel>(PerformanceManager.getCurrentLevel());

  useEffect(() => {
    const interval = setInterval(() => {
      setMetrics(PerformanceManager.getMetrics());
      setLevel(PerformanceManager.getCurrentLevel());
    }, 500);

    return () => clearInterval(interval);
  }, []);

  return {
    metrics,
    level,
    settings: PerformanceManager.getCurrentSettings(),
    setLevel: (newLevel: PerformanceLevel) => PerformanceManager.setLevel(newLevel),
    setAdaptiveMode: (enabled: boolean) => PerformanceManager.setAdaptiveMode(enabled)
  };
};