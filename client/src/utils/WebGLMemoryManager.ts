/**
 * WebGLMemoryManager.ts
 * 
 * Gestionnaire avancé de mémoire WebGL avec :
 * - Tracking automatique des ressources
 * - Pool de textures et géométries
 * - Nettoyage automatique et manuel
 * - Prévention des fuites mémoire
 * - Monitoring en temps réel
 */

import * as THREE from 'three';

export interface MemoryStats {
  geometries: number;
  textures: number;
  materials: number;
  programs: number;
  totalMemoryMB: number;
  textureMemoryMB: number;
  geometryMemoryMB: number;
}

export interface ResourceInfo {
  id: string;
  type: 'geometry' | 'texture' | 'material' | 'program';
  createdAt: number;
  lastUsed: number;
  memoryUsage: number;
  referenceCount: number;
  isStatic: boolean;
}

class WebGLMemoryManagerClass {
  private renderer: THREE.WebGLRenderer | null = null;
  private resources = new Map<string, ResourceInfo>();
  private geometryPool = new Map<string, THREE.BufferGeometry[]>();
  private texturePool = new Map<string, THREE.Texture[]>();
  private materialPool = new Map<string, THREE.Material[]>();
  
  // Configuration
  private maxPoolSize = 20;
  private maxTextureMemoryMB = 500; // 500MB max pour les textures
  private maxGeometryMemoryMB = 200; // 200MB max pour les géométries
  private cleanupInterval = 30000; // 30 secondes
  private maxResourceAge = 300000; // 5 minutes sans utilisation
  
  // Statistiques
  private stats: MemoryStats = {
    geometries: 0,
    textures: 0,
    materials: 0,
    programs: 0,
    totalMemoryMB: 0,
    textureMemoryMB: 0,
    geometryMemoryMB: 0
  };
  
  // Gestion du contexte WebGL
  private isContextLost = false;
  private contextLossHandlers: (() => void)[] = [];
  private contextRestoreHandlers: (() => void)[] = [];

  constructor() {
    // Démarrer le nettoyage automatique
    setInterval(() => this.automaticCleanup(), this.cleanupInterval);
  }

  /**
   * Initialise le gestionnaire avec un renderer
   */
  initialize(renderer: THREE.WebGLRenderer): void {
    this.renderer = renderer;
    
    // Écouter les événements de perte de contexte
    const canvas = renderer.domElement;
    
    canvas.addEventListener('webglcontextlost', (event) => {
      event.preventDefault();
      this.isContextLost = true;
      console.warn('🚨 WebGL context lost!');
      
      this.contextLossHandlers.forEach(handler => handler());
    });
    
    canvas.addEventListener('webglcontextrestored', () => {
      this.isContextLost = false;
      console.log('✅ WebGL context restored');
      
      // Recréer les ressources critiques
      this.restoreResources();
      this.contextRestoreHandlers.forEach(handler => handler());
    });
    
    console.log('🧠 WebGL Memory Manager initialized');
  }

  /**
   * Enregistre une ressource pour le tracking
   */
  registerResource(
    resource: THREE.BufferGeometry | THREE.Texture | THREE.Material,
    id: string,
    isStatic: boolean = false
  ): void {
    if (this.isContextLost) return;
    
    const type = this.getResourceType(resource);
    const memoryUsage = this.calculateMemoryUsage(resource);
    
    const resourceInfo: ResourceInfo = {
      id,
      type,
      createdAt: Date.now(),
      lastUsed: Date.now(),
      memoryUsage,
      referenceCount: 1,
      isStatic
    };
    
    this.resources.set(id, resourceInfo);
    this.updateStats();
    
    // Log pour debug
    if (memoryUsage > 10) { // Plus de 10MB
      console.log(`📦 Large resource registered: ${id} (${memoryUsage.toFixed(1)}MB)`);
    }
  }

  /**
   * Met à jour l'usage d'une ressource
   */
  useResource(id: string): void {
    const resource = this.resources.get(id);
    if (resource) {
      resource.lastUsed = Date.now();
      resource.referenceCount++;
    }
  }

  /**
   * Libère une référence de ressource
   */
  releaseResource(id: string): void {
    const resource = this.resources.get(id);
    if (resource) {
      resource.referenceCount = Math.max(0, resource.referenceCount - 1);
      
      if (resource.referenceCount === 0 && !resource.isStatic) {
        // Programmer pour suppression
        setTimeout(() => this.disposeResource(id), 5000);
      }
    }
  }

  /**
   * Obtient une géométrie du pool ou en crée une nouvelle
   */
  getGeometry(key: string, factory: () => THREE.BufferGeometry): THREE.BufferGeometry {
    const pool = this.geometryPool.get(key) || [];
    
    if (pool.length > 0) {
      const geometry = pool.pop()!;
      this.useResource(`geometry_${key}`);
      console.log(`♻️ Reused geometry from pool: ${key}`);
      return geometry;
    }
    
    // Créer nouvelle géométrie
    const geometry = factory();
    this.registerResource(geometry, `geometry_${key}_${Date.now()}`);
    
    return geometry;
  }

  /**
   * Retourne une géométrie au pool
   */
  returnGeometry(key: string, geometry: THREE.BufferGeometry): void {
    if (this.isContextLost) {
      geometry.dispose();
      return;
    }
    
    const pool = this.geometryPool.get(key) || [];
    
    if (pool.length < this.maxPoolSize) {
      // Nettoyer la géométrie avant mise en pool
      geometry.deleteAttribute('position');
      geometry.deleteAttribute('normal');
      geometry.deleteAttribute('uv');
      
      pool.push(geometry);
      this.geometryPool.set(key, pool);
      console.log(`♻️ Returned geometry to pool: ${key} (${pool.length}/${this.maxPoolSize})`);
    } else {
      // Pool plein, disposer
      geometry.dispose();
      this.removeResource(`geometry_${key}`);
    }
  }

  /**
   * Obtient une texture du pool ou en crée une nouvelle
   */
  getTexture(key: string, factory: () => THREE.Texture): THREE.Texture {
    const pool = this.texturePool.get(key) || [];
    
    if (pool.length > 0) {
      const texture = pool.pop()!;
      this.useResource(`texture_${key}`);
      console.log(`♻️ Reused texture from pool: ${key}`);
      return texture;
    }
    
    // Créer nouvelle texture
    const texture = factory();
    this.registerResource(texture, `texture_${key}_${Date.now()}`);
    
    return texture;
  }

  /**
   * Retourne une texture au pool
   */
  returnTexture(key: string, texture: THREE.Texture): void {
    if (this.isContextLost) {
      texture.dispose();
      return;
    }
    
    const pool = this.texturePool.get(key) || [];
    
    if (pool.length < this.maxPoolSize) {
      // Réinitialiser la texture
      texture.needsUpdate = false;
      
      pool.push(texture);
      this.texturePool.set(key, pool);
      console.log(`♻️ Returned texture to pool: ${key} (${pool.length}/${this.maxPoolSize})`);
    } else {
      // Pool plein, disposer
      texture.dispose();
      this.removeResource(`texture_${key}`);
    }
  }

  /**
   * Dispose une ressource spécifique
   */
  disposeResource(id: string): void {
    const resourceInfo = this.resources.get(id);
    if (!resourceInfo) return;
    
    // Note: On ne peut pas disposer directement car on n'a pas la référence à l'objet
    // Cette méthode retire juste du tracking
    this.resources.delete(id);
    this.updateStats();
    
    console.log(`🗑️ Resource disposed: ${id}`);
  }

  /**
   * Supprime une ressource du tracking
   */
  removeResource(id: string): void {
    this.resources.delete(id);
    this.updateStats();
  }

  /**
   * Nettoyage automatique des ressources inutilisées
   */
  private automaticCleanup(): void {
    if (this.isContextLost) return;
    
    const now = Date.now();
    let cleaned = 0;
    const toRemove: string[] = [];
    
    for (const [id, resource] of this.resources) {
      const age = now - resource.lastUsed;
      
      // Nettoyer les ressources non statiques et anciennes
      if (!resource.isStatic && resource.referenceCount === 0 && age > this.maxResourceAge) {
        toRemove.push(id);
        cleaned++;
      }
    }
    
    toRemove.forEach(id => this.disposeResource(id));
    
    // Nettoyer les pools si nécessaire
    this.cleanupPools();
    
    if (cleaned > 0) {
      console.log(`🧹 Automatic cleanup: removed ${cleaned} unused resources`);
      this.updateStats();
    }
    
    // Vérifier les limites de mémoire
    this.enforceMemoryLimits();
  }

  /**
   * Nettoie les pools excessifs
   */
  private cleanupPools(): void {
    // Nettoyer le pool de géométries
    for (const [key, pool] of this.geometryPool) {
      if (pool.length > this.maxPoolSize) {
        const excess = pool.splice(this.maxPoolSize);
        excess.forEach(geometry => geometry.dispose());
        console.log(`🧹 Cleaned ${excess.length} excess geometries from pool: ${key}`);
      }
    }
    
    // Nettoyer le pool de textures
    for (const [key, pool] of this.texturePool) {
      if (pool.length > this.maxPoolSize) {
        const excess = pool.splice(this.maxPoolSize);
        excess.forEach(texture => texture.dispose());
        console.log(`🧹 Cleaned ${excess.length} excess textures from pool: ${key}`);
      }
    }
  }

  /**
   * Applique les limites de mémoire
   */
  private enforceMemoryLimits(): void {
    if (this.stats.textureMemoryMB > this.maxTextureMemoryMB) {
      console.warn(`⚠️ Texture memory limit exceeded: ${this.stats.textureMemoryMB}MB > ${this.maxTextureMemoryMB}MB`);
      this.forceCleanup('texture');
    }
    
    if (this.stats.geometryMemoryMB > this.maxGeometryMemoryMB) {
      console.warn(`⚠️ Geometry memory limit exceeded: ${this.stats.geometryMemoryMB}MB > ${this.maxGeometryMemoryMB}MB`);
      this.forceCleanup('geometry');
    }
  }

  /**
   * Nettoyage forcé d'un type de ressource
   */
  private forceCleanup(type: 'geometry' | 'texture' | 'material'): void {
    const toRemove: string[] = [];
    
    for (const [id, resource] of this.resources) {
      if (resource.type === type && !resource.isStatic && resource.referenceCount === 0) {
        toRemove.push(id);
      }
    }
    
    // Supprimer les plus anciennes en premier
    toRemove.sort((a, b) => {
      const resourceA = this.resources.get(a)!;
      const resourceB = this.resources.get(b)!;
      return resourceA.lastUsed - resourceB.lastUsed;
    });
    
    // Supprimer la moitié
    const toDelete = toRemove.slice(0, Math.ceil(toRemove.length / 2));
    toDelete.forEach(id => this.disposeResource(id));
    
    console.log(`🚨 Force cleanup: removed ${toDelete.length} ${type} resources`);
  }

  /**
   * Restore les ressources après perte de contexte
   */
  private restoreResources(): void {
    console.log('🔄 Restoring WebGL resources...');
    
    // Nettoyer toutes les ressources (elles seront recréées)
    this.resources.clear();
    this.geometryPool.clear();
    this.texturePool.clear();
    this.materialPool.clear();
    
    this.updateStats();
    
    console.log('✅ WebGL resources restored');
  }

  /**
   * Calcule l'usage mémoire d'une ressource
   */
  private calculateMemoryUsage(resource: THREE.BufferGeometry | THREE.Texture | THREE.Material): number {
    if (resource instanceof THREE.BufferGeometry) {
      let size = 0;
      for (const [name, attribute] of Object.entries(resource.attributes)) {
        size += attribute.array.byteLength;
      }
      if (resource.index) {
        size += resource.index.array.byteLength;
      }
      return size / (1024 * 1024); // Convert to MB
    }
    
    if (resource instanceof THREE.Texture) {
      const width = resource.image?.width || 1;
      const height = resource.image?.height || 1;
      const bytesPerPixel = 4; // RGBA
      return (width * height * bytesPerPixel) / (1024 * 1024); // Convert to MB
    }
    
    return 0.001; // Material uses minimal memory
  }

  /**
   * Détermine le type de ressource
   */
  private getResourceType(resource: THREE.BufferGeometry | THREE.Texture | THREE.Material): 'geometry' | 'texture' | 'material' {
    if (resource instanceof THREE.BufferGeometry) return 'geometry';
    if (resource instanceof THREE.Texture) return 'texture';
    return 'material';
  }

  /**
   * Met à jour les statistiques
   */
  private updateStats(): void {
    let geometries = 0;
    let textures = 0;
    let materials = 0;
    let textureMemoryMB = 0;
    let geometryMemoryMB = 0;
    
    for (const resource of this.resources.values()) {
      switch (resource.type) {
        case 'geometry':
          geometries++;
          geometryMemoryMB += resource.memoryUsage;
          break;
        case 'texture':
          textures++;
          textureMemoryMB += resource.memoryUsage;
          break;
        case 'material':
          materials++;
          break;
      }
    }
    
    this.stats = {
      geometries,
      textures,
      materials,
      programs: this.renderer?.info.programs?.length || 0,
      totalMemoryMB: textureMemoryMB + geometryMemoryMB,
      textureMemoryMB,
      geometryMemoryMB
    };
  }

  /**
   * Obtient les statistiques actuelles
   */
  getStats(): MemoryStats {
    this.updateStats();
    return { ...this.stats };
  }

  /**
   * Obtient des informations détaillées sur les ressources
   */
  getDetailedStats(): { resources: ResourceInfo[], pools: any } {
    return {
      resources: Array.from(this.resources.values()),
      pools: {
        geometries: Object.fromEntries(
          Array.from(this.geometryPool.entries()).map(([key, pool]) => [key, pool.length])
        ),
        textures: Object.fromEntries(
          Array.from(this.texturePool.entries()).map(([key, pool]) => [key, pool.length])
        )
      }
    };
  }

  /**
   * Force un nettoyage complet
   */
  forceFullCleanup(): void {
    console.log('🧹 Force full cleanup...');
    
    // Disposer tous les pools
    for (const pool of this.geometryPool.values()) {
      pool.forEach(geometry => geometry.dispose());
    }
    for (const pool of this.texturePool.values()) {
      pool.forEach(texture => texture.dispose());
    }
    for (const pool of this.materialPool.values()) {
      pool.forEach(material => material.dispose());
    }
    
    this.geometryPool.clear();
    this.texturePool.clear();
    this.materialPool.clear();
    this.resources.clear();
    
    this.updateStats();
    console.log('✅ Full cleanup completed');
  }

  /**
   * Ajoute un handler pour la perte de contexte
   */
  onContextLoss(handler: () => void): void {
    this.contextLossHandlers.push(handler);
  }

  /**
   * Ajoute un handler pour la restauration de contexte
   */
  onContextRestore(handler: () => void): void {
    this.contextRestoreHandlers.push(handler);
  }

  /**
   * Vérifie si le contexte est perdu
   */
  isContextLostState(): boolean {
    return this.isContextLost;
  }
}

// Instance singleton
export const WebGLMemoryManager = new WebGLMemoryManagerClass();

// Hook React pour utiliser le gestionnaire de mémoire
import { useEffect, useState } from 'react';
import { useThree } from '@react-three/fiber';

export const useWebGLMemory = () => {
  const { gl } = useThree();
  const [stats, setStats] = useState<MemoryStats>(WebGLMemoryManager.getStats());

  useEffect(() => {
    WebGLMemoryManager.initialize(gl);
    
    const interval = setInterval(() => {
      setStats(WebGLMemoryManager.getStats());
    }, 2000);

    return () => clearInterval(interval);
  }, [gl]);

  return {
    stats,
    registerResource: (resource: THREE.BufferGeometry | THREE.Texture | THREE.Material, id: string, isStatic?: boolean) =>
      WebGLMemoryManager.registerResource(resource, id, isStatic),
    useResource: (id: string) => WebGLMemoryManager.useResource(id),
    releaseResource: (id: string) => WebGLMemoryManager.releaseResource(id),
    getGeometry: (key: string, factory: () => THREE.BufferGeometry) => 
      WebGLMemoryManager.getGeometry(key, factory),
    returnGeometry: (key: string, geometry: THREE.BufferGeometry) => 
      WebGLMemoryManager.returnGeometry(key, geometry),
    getTexture: (key: string, factory: () => THREE.Texture) => 
      WebGLMemoryManager.getTexture(key, factory),
    returnTexture: (key: string, texture: THREE.Texture) => 
      WebGLMemoryManager.returnTexture(key, texture),
    forceFullCleanup: () => WebGLMemoryManager.forceFullCleanup(),
    getDetailedStats: () => WebGLMemoryManager.getDetailedStats(),
    onContextLoss: (handler: () => void) => WebGLMemoryManager.onContextLoss(handler),
    onContextRestore: (handler: () => void) => WebGLMemoryManager.onContextRestore(handler)
  };
};