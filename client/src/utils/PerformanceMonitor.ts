/**
 * PerformanceMonitor.ts - Moniteur de performances temps réel
 * 
 * Surveille les performances du jeu et ajuste automatiquement les paramètres
 * - FPS monitoring avec historique
 * - Détection des chutes de performance
 * - Auto-ajustement des paramètres graphiques
 * - Métriques de rendu (draw calls, triangles, textures)
 */

export interface PerformanceMetrics {
  fps: number;
  averageFPS: number;
  frameTime: number;
  drawCalls: number;
  triangles: number;
  memoryUsage: number;
  gpuMemory: number;
}

export interface PerformanceSettings {
  targetFPS: number;
  minFPS: number;
  adaptiveQuality: boolean;
  maxHistoryLength: number;
  adjustmentThreshold: number; // Seuil pour déclencher les ajustements
}

export class PerformanceMonitor {
  private metrics: PerformanceMetrics[] = [];
  private lastFrameTime = performance.now();
  private frameCount = 0;
  private settings: PerformanceSettings;
  
  // Callbacks pour les ajustements automatiques
  private onPerformanceDrop?: (severity: 'low' | 'medium' | 'high') => void;
  private onPerformanceRecover?: () => void;
  
  // État de performance
  private currentQualityLevel: 'ultra' | 'high' | 'medium' | 'low' = 'high';
  private consecutiveLowFrames = 0;
  private consecutiveGoodFrames = 0;
  
  constructor(settings: Partial<PerformanceSettings> = {}) {
    this.settings = {
      targetFPS: 60,
      minFPS: 30,
      adaptiveQuality: true,
      maxHistoryLength: 300, // 5 secondes à 60fps
      adjustmentThreshold: 0.8,
      ...settings
    };
  }

  /**
   * Enregistre les callbacks pour les ajustements de qualité
   */
  setCallbacks(
    onDrop?: (severity: 'low' | 'medium' | 'high') => void,
    onRecover?: () => void
  ): void {
    this.onPerformanceDrop = onDrop;
    this.onPerformanceRecover = onRecover;
  }

  /**
   * Met à jour les métriques de performance
   */
  update(renderer?: any): PerformanceMetrics {
    const currentTime = performance.now();
    const frameTime = currentTime - this.lastFrameTime;
    const fps = 1000 / frameTime;
    
    // Collecte des métriques de rendu
    const drawCalls = renderer?.info?.render?.calls || 0;
    const triangles = renderer?.info?.render?.triangles || 0;
    
    // Estimation de l'utilisation mémoire
    const memoryInfo = (performance as any).memory;
    const memoryUsage = memoryInfo ? memoryInfo.usedJSHeapSize / 1048576 : 0; // MB
    const gpuMemory = renderer?.info?.memory?.textures || 0;

    const currentMetrics: PerformanceMetrics = {
      fps: Math.round(fps),
      averageFPS: this.getAverageFPS(),
      frameTime: Math.round(frameTime * 100) / 100,
      drawCalls,
      triangles,
      memoryUsage: Math.round(memoryUsage * 10) / 10,
      gpuMemory
    };

    // Ajoute aux métriques historiques
    this.metrics.push(currentMetrics);
    if (this.metrics.length > this.settings.maxHistoryLength) {
      this.metrics.shift();
    }

    // Analyse des performances pour auto-ajustement
    if (this.settings.adaptiveQuality) {
      this.analyzePerformance(currentMetrics);
    }

    this.lastFrameTime = currentTime;
    this.frameCount++;

    return currentMetrics;
  }

  /**
   * Calcule la FPS moyenne sur les dernières frames
   */
  private getAverageFPS(): number {
    if (this.metrics.length === 0) return 0;
    
    const recentMetrics = this.metrics.slice(-60); // Dernières 60 frames (1 seconde)
    const totalFPS = recentMetrics.reduce((sum, metric) => sum + metric.fps, 0);
    return Math.round(totalFPS / recentMetrics.length);
  }

  /**
   * Analyse les performances et déclenche les ajustements si nécessaire
   */
  private analyzePerformance(metrics: PerformanceMetrics): void {
    const targetFPS = this.settings.targetFPS;
    const minFPS = this.settings.minFPS;
    
    // Détection des chutes de performance
    if (metrics.averageFPS < minFPS) {
      this.consecutiveLowFrames++;
      this.consecutiveGoodFrames = 0;
      
      // Déclenchement après plusieurs frames consécutives faibles
      if (this.consecutiveLowFrames >= 10 && this.onPerformanceDrop) {
        const severity = this.getSeverity(metrics.averageFPS, minFPS, targetFPS);
        this.onPerformanceDrop(severity);
        this.consecutiveLowFrames = 0; // Reset pour éviter les ajustements en cascade
      }
    } else if (metrics.averageFPS > targetFPS * this.settings.adjustmentThreshold) {
      this.consecutiveGoodFrames++;
      this.consecutiveLowFrames = 0;
      
      // Récupération des performances
      if (this.consecutiveGoodFrames >= 60 && this.onPerformanceRecover) { // 1 seconde de bonnes performances
        this.onPerformanceRecover();
        this.consecutiveGoodFrames = 0;
      }
    } else {
      // Performances stables
      this.consecutiveLowFrames = 0;
      this.consecutiveGoodFrames = 0;
    }
  }

  /**
   * Détermine la sévérité de la chute de performance
   */
  private getSeverity(currentFPS: number, minFPS: number, targetFPS: number): 'low' | 'medium' | 'high' {
    const performanceRatio = currentFPS / targetFPS;
    
    if (performanceRatio < 0.3) {
      return 'high'; // Moins de 30% de la FPS cible
    } else if (performanceRatio < 0.5) {
      return 'medium'; // 30-50% de la FPS cible
    } else {
      return 'low'; // 50-80% de la FPS cible
    }
  }

  /**
   * Retourne les statistiques de performance actuelles
   */
  getStats(): {
    current: PerformanceMetrics | null;
    average: PerformanceMetrics | null;
    qualityLevel: string;
    trend: 'improving' | 'stable' | 'degrading';
  } {
    const current = this.metrics[this.metrics.length - 1] || null;
    
    // Calcule les moyennes sur les 60 dernières frames
    const recentMetrics = this.metrics.slice(-60);
    const average = recentMetrics.length > 0 ? {
      fps: Math.round(recentMetrics.reduce((sum, m) => sum + m.fps, 0) / recentMetrics.length),
      averageFPS: Math.round(recentMetrics.reduce((sum, m) => sum + m.averageFPS, 0) / recentMetrics.length),
      frameTime: Math.round(recentMetrics.reduce((sum, m) => sum + m.frameTime, 0) / recentMetrics.length * 100) / 100,
      drawCalls: Math.round(recentMetrics.reduce((sum, m) => sum + m.drawCalls, 0) / recentMetrics.length),
      triangles: Math.round(recentMetrics.reduce((sum, m) => sum + m.triangles, 0) / recentMetrics.length),
      memoryUsage: Math.round(recentMetrics.reduce((sum, m) => sum + m.memoryUsage, 0) / recentMetrics.length * 10) / 10,
      gpuMemory: Math.round(recentMetrics.reduce((sum, m) => sum + m.gpuMemory, 0) / recentMetrics.length)
    } : null;

    // Détermine la tendance
    let trend: 'improving' | 'stable' | 'degrading' = 'stable';
    if (this.metrics.length >= 120) { // 2 secondes de données
      const oldAverage = this.metrics.slice(-120, -60).reduce((sum, m) => sum + m.fps, 0) / 60;
      const newAverage = this.metrics.slice(-60).reduce((sum, m) => sum + m.fps, 0) / 60;
      
      if (newAverage > oldAverage + 2) {
        trend = 'improving';
      } else if (newAverage < oldAverage - 2) {
        trend = 'degrading';
      }
    }

    return {
      current,
      average,
      qualityLevel: this.currentQualityLevel,
      trend
    };
  }

  /**
   * Force un niveau de qualité spécifique
   */
  setQualityLevel(level: 'ultra' | 'high' | 'medium' | 'low'): void {
    this.currentQualityLevel = level;
    console.log(`🎮 Niveau de qualité forcé: ${level}`);
  }

  /**
   * Réinitialise les métriques
   */
  reset(): void {
    this.metrics = [];
    this.frameCount = 0;
    this.consecutiveLowFrames = 0;
    this.consecutiveGoodFrames = 0;
    this.currentQualityLevel = 'high';
    console.log('📊 Moniteur de performance réinitialisé');
  }

  /**
   * Retourne des recommandations d'optimisation
   */
  getOptimizationRecommendations(): string[] {
    const stats = this.getStats();
    const recommendations: string[] = [];

    if (!stats.current) return recommendations;

    if (stats.current.fps < 30) {
      recommendations.push('Réduire la distance de rendu LOD');
      recommendations.push('Désactiver les ombres pour les objets lointains');
      recommendations.push('Réduire la résolution des textures');
    }

    if (stats.current.drawCalls > 500) {
      recommendations.push('Implémenter l\'instanced rendering');
      recommendations.push('Réduire le nombre d\'objets visibles');
    }

    if (stats.current.triangles > 100000) {
      recommendations.push('Utiliser des modèles plus simples');
      recommendations.push('Implémenter le frustum culling');
    }

    if (stats.current.memoryUsage > 100) {
      recommendations.push('Optimiser les textures');
      recommendations.push('Nettoyer les objets non utilisés');
    }

    return recommendations;
  }
}

// Instance globale du moniteur de performance
export const performanceMonitor = new PerformanceMonitor();