/**
 * ModelCache.ts
 * 
 * Système de cache avancé pour les modèles 3D et animations
 * avec pool d'objets, préchargement et gestion mémoire optimisée
 */

import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';

export interface CachedModel {
  geometry: THREE.BufferGeometry;
  materials: THREE.Material[];
  animations: THREE.AnimationClip[];
  skeleton?: THREE.Skeleton;
  loadTime: number;
  lastUsed: number;
  referenceCount: number;
}

export interface CachedAnimation {
  clip: THREE.AnimationClip;
  duration: number;
  loadTime: number;
  lastUsed: number;
}

export interface ModelInstance {
  mesh: THREE.SkinnedMesh | THREE.Mesh;
  mixer?: THREE.AnimationMixer;
  animations: Record<string, THREE.AnimationAction>;
  dispose: () => void;
}

class ModelCacheManager {
  private models = new Map<string, CachedModel>();
  private animations = new Map<string, CachedAnimation>();
  private instancePools = new Map<string, ModelInstance[]>();
  private loader = new FBXLoader();
  private maxCacheSize = 100; // Nombre maximum d'éléments en cache
  private maxPoolSize = 10; // Nombre maximum d'instances par pool
  private cleanupInterval = 30000; // 30 secondes

  constructor() {
    // Nettoyage automatique périodique
    setInterval(() => this.cleanup(), this.cleanupInterval);
  }

  /**
   * Précharge les modèles principaux
   */
  async preloadEssentialModels(): Promise<void> {
    const essentialModels = [
      '/models/erika/erika.fbx',
      '/models/paladin/paladin.fbx',
      '/models/vampire/vampire.fbx',
      '/models/ibot/ibot.fbx',
      '/models/viking/viking.fbx',
      '/models/ezreal/ezreal.fbx'
    ];

    const essentialAnimations = [
      '/models/wizard/wizard-standing-idle.fbx',
      '/models/wizard/wizard-standing-walk-forward.fbx',
      '/models/paladin/paladin-idle.fbx',
      '/models/paladin/paladin-walk-forward.fbx'
    ];

    console.log('🚀 Starting essential model preloading...');
    
    const modelPromises = essentialModels.map(path => this.loadModel(path));
    const animPromises = essentialAnimations.map(path => this.loadAnimation(path));
    
    try {
      await Promise.allSettled([...modelPromises, ...animPromises]);
      console.log('✅ Essential models preloaded successfully');
    } catch (error) {
      console.warn('⚠️ Some essential models failed to preload:', error);
    }
  }

  /**
   * Charge et cache un modèle
   */
  async loadModel(path: string): Promise<CachedModel> {
    // Vérifier si déjà en cache
    const cached = this.models.get(path);
    if (cached) {
      cached.lastUsed = Date.now();
      cached.referenceCount++;
      return cached;
    }

    console.log(`📦 Loading model: ${path}`);
    const startTime = Date.now();

    return new Promise((resolve, reject) => {
      this.loader.load(
        path,
        (fbx) => {
          try {
            const geometry = this.extractGeometry(fbx);
            const materials = this.extractMaterials(fbx);
            const animations = fbx.animations || [];
            const skeleton = this.extractSkeleton(fbx);

            const cachedModel: CachedModel = {
              geometry: geometry.clone(),
              materials: materials.map(mat => mat.clone()),
              animations: animations.map(anim => anim.clone()),
              skeleton: skeleton?.clone(),
              loadTime: Date.now() - startTime,
              lastUsed: Date.now(),
              referenceCount: 1
            };

            this.models.set(path, cachedModel);
            console.log(`✅ Model cached: ${path} (${cachedModel.loadTime}ms)`);
            
            // Nettoyer le FBX original
            this.disposeFBX(fbx);
            
            resolve(cachedModel);
          } catch (error) {
            console.error(`❌ Error processing model ${path}:`, error);
            reject(error);
          }
        },
        (progress) => {
          // Optionnel: log du progrès pour gros fichiers
          if (progress.total > 1000000) {
            const percent = Math.round((progress.loaded / progress.total) * 100);
            console.log(`📊 Loading ${path}: ${percent}%`);
          }
        },
        (error) => {
          console.error(`❌ Failed to load model ${path}:`, error);
          reject(error);
        }
      );
    });
  }

  /**
   * Charge et cache une animation
   */
  async loadAnimation(path: string): Promise<CachedAnimation> {
    const cached = this.animations.get(path);
    if (cached) {
      cached.lastUsed = Date.now();
      return cached;
    }

    console.log(`🎭 Loading animation: ${path}`);
    const startTime = Date.now();

    return new Promise((resolve, reject) => {
      this.loader.load(
        path,
        (fbx) => {
          try {
            if (!fbx.animations || fbx.animations.length === 0) {
              throw new Error('No animations found in FBX');
            }

            const clip = fbx.animations[0].clone();
            const cachedAnimation: CachedAnimation = {
              clip,
              duration: clip.duration,
              loadTime: Date.now() - startTime,
              lastUsed: Date.now()
            };

            this.animations.set(path, cachedAnimation);
            console.log(`✅ Animation cached: ${path} (${cachedAnimation.loadTime}ms)`);
            
            this.disposeFBX(fbx);
            resolve(cachedAnimation);
          } catch (error) {
            console.error(`❌ Error processing animation ${path}:`, error);
            reject(error);
          }
        },
        undefined,
        (error) => {
          console.error(`❌ Failed to load animation ${path}:`, error);
          reject(error);
        }
      );
    });
  }

  /**
   * Crée une instance de modèle depuis le cache
   */
  async createModelInstance(modelPath: string): Promise<ModelInstance> {
    // Vérifier le pool d'instances
    const pool = this.instancePools.get(modelPath) || [];
    if (pool.length > 0) {
      const instance = pool.pop()!;
      console.log(`♻️ Reusing pooled instance: ${modelPath}`);
      return instance;
    }

    // Charger le modèle si nécessaire
    const cachedModel = await this.loadModel(modelPath);
    
    // Créer une nouvelle instance
    const geometry = cachedModel.geometry.clone();
    const materials = cachedModel.materials.map(mat => mat.clone());
    
    let mesh: THREE.SkinnedMesh | THREE.Mesh;
    
    if (cachedModel.skeleton) {
      // Modèle avec squelette
      const skinnedMesh = new THREE.SkinnedMesh(geometry, materials);
      skinnedMesh.skeleton = cachedModel.skeleton.clone();
      mesh = skinnedMesh;
    } else {
      // Modèle statique
      mesh = new THREE.Mesh(geometry, materials);
    }

    const instance: ModelInstance = {
      mesh,
      animations: {},
      dispose: () => this.returnToPool(modelPath, instance)
    };

    // Créer le mixer si il y a des animations
    if (cachedModel.animations.length > 0) {
      instance.mixer = new THREE.AnimationMixer(mesh);
      
      cachedModel.animations.forEach(clip => {
        const action = instance.mixer!.clipAction(clip);
        instance.animations[clip.name] = action;
      });
    }

    console.log(`🆕 Created new model instance: ${modelPath}`);
    return instance;
  }

  /**
   * Retourne une instance au pool
   */
  private returnToPool(modelPath: string, instance: ModelInstance) {
    // Réinitialiser l'instance
    if (instance.mixer) {
      instance.mixer.stopAllAction();
    }
    
    instance.mesh.position.set(0, 0, 0);
    instance.mesh.rotation.set(0, 0, 0);
    instance.mesh.scale.set(1, 1, 1);
    
    // Ajouter au pool si pas plein
    const pool = this.instancePools.get(modelPath) || [];
    if (pool.length < this.maxPoolSize) {
      pool.push(instance);
      this.instancePools.set(modelPath, pool);
      console.log(`♻️ Returned instance to pool: ${modelPath} (${pool.length}/${this.maxPoolSize})`);
    } else {
      // Pool plein, disposer l'instance
      this.disposeInstance(instance);
      console.log(`🗑️ Disposed excess instance: ${modelPath}`);
    }
  }

  /**
   * Extrait la géométrie d'un FBX
   */
  private extractGeometry(fbx: THREE.Group): THREE.BufferGeometry {
    let geometry: THREE.BufferGeometry | null = null;
    
    fbx.traverse((child) => {
      if (child instanceof THREE.Mesh && child.geometry) {
        if (!geometry) {
          geometry = child.geometry;
        } else {
          // Merger plusieurs géométries si nécessaire
          const merged = new THREE.BufferGeometry();
          // Logique de merge ici si besoin
        }
      }
    });
    
    return geometry || new THREE.BufferGeometry();
  }

  /**
   * Extrait les matériaux d'un FBX
   */
  private extractMaterials(fbx: THREE.Group): THREE.Material[] {
    const materials: THREE.Material[] = [];
    const seen = new Set<string>();
    
    fbx.traverse((child) => {
      if (child instanceof THREE.Mesh && child.material) {
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        
        mats.forEach(mat => {
          if (!seen.has(mat.uuid)) {
            materials.push(mat);
            seen.add(mat.uuid);
          }
        });
      }
    });
    
    return materials;
  }

  /**
   * Extrait le squelette d'un FBX
   */
  private extractSkeleton(fbx: THREE.Group): THREE.Skeleton | null {
    let skeleton: THREE.Skeleton | null = null;
    
    fbx.traverse((child) => {
      if (child instanceof THREE.SkinnedMesh && child.skeleton) {
        skeleton = child.skeleton;
      }
    });
    
    return skeleton;
  }

  /**
   * Dispose un FBX chargé
   */
  private disposeFBX(fbx: THREE.Group) {
    fbx.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        if (child.geometry) child.geometry.dispose();
        if (child.material) {
          const materials = Array.isArray(child.material) ? child.material : [child.material];
          materials.forEach(mat => mat.dispose());
        }
      }
    });
  }

  /**
   * Dispose une instance de modèle
   */
  private disposeInstance(instance: ModelInstance) {
    if (instance.mixer) {
      instance.mixer.stopAllAction();
    }
    
    if (instance.mesh.geometry) {
      instance.mesh.geometry.dispose();
    }
    
    if (instance.mesh.material) {
      const materials = Array.isArray(instance.mesh.material) ? instance.mesh.material : [instance.mesh.material];
      materials.forEach(mat => mat.dispose());
    }
  }

  /**
   * Nettoyage périodique du cache
   */
  private cleanup() {
    const now = Date.now();
    const maxAge = 300000; // 5 minutes
    
    // Nettoyer les modèles non utilisés
    for (const [path, model] of this.models.entries()) {
      if (model.referenceCount === 0 && (now - model.lastUsed) > maxAge) {
        this.disposeModel(model);
        this.models.delete(path);
        console.log(`🧹 Cleaned up unused model: ${path}`);
      }
    }
    
    // Nettoyer les animations non utilisées
    for (const [path, animation] of this.animations.entries()) {
      if ((now - animation.lastUsed) > maxAge) {
        // Animation clips don't need disposal
        this.animations.delete(path);
        console.log(`🧹 Cleaned up unused animation: ${path}`);
      }
    }
    
    // Nettoyer les pools vides
    for (const [path, pool] of this.instancePools.entries()) {
      if (pool.length === 0) {
        this.instancePools.delete(path);
      }
    }
    
    // Log des statistiques
    const modelCount = this.models.size;
    const animCount = this.animations.size;
    const poolCount = this.instancePools.size;
    
    if (modelCount > 0 || animCount > 0 || poolCount > 0) {
      console.log(`📊 Cache stats: ${modelCount} models, ${animCount} animations, ${poolCount} pools`);
    }
  }

  /**
   * Dispose un modèle du cache
   */
  private disposeModel(model: CachedModel) {
    model.geometry.dispose();
    model.materials.forEach(mat => mat.dispose());
    // Animations don't need disposal
  }

  /**
   * Libère la référence d'un modèle
   */
  releaseModel(path: string) {
    const model = this.models.get(path);
    if (model) {
      model.referenceCount = Math.max(0, model.referenceCount - 1);
    }
  }

  /**
   * Force le nettoyage complet du cache
   */
  clearCache() {
    console.log('🧹 Clearing entire model cache...');
    
    // Disposer tous les modèles
    for (const model of this.models.values()) {
      this.disposeModel(model);
    }
    
    // Disposer toutes les animations
    for (const animation of this.animations.values()) {
      // Animation clips don't need disposal
    }
    
    // Disposer toutes les instances des pools
    for (const pool of this.instancePools.values()) {
      pool.forEach(instance => this.disposeInstance(instance));
    }
    
    this.models.clear();
    this.animations.clear();
    this.instancePools.clear();
    
    console.log('✅ Model cache cleared');
  }

  /**
   * Obtient les statistiques du cache
   */
  getStats() {
    const modelStats = Array.from(this.models.entries()).map(([path, model]) => ({
      path,
      loadTime: model.loadTime,
      lastUsed: model.lastUsed,
      referenceCount: model.referenceCount,
      animationCount: model.animations.length
    }));

    const poolStats = Array.from(this.instancePools.entries()).map(([path, pool]) => ({
      path,
      instanceCount: pool.length
    }));

    return {
      models: modelStats,
      pools: poolStats,
      totalModels: this.models.size,
      totalAnimations: this.animations.size,
      totalPools: this.instancePools.size
    };
  }
}

// Instance singleton
export const ModelCache = new ModelCacheManager();

// Hook React pour utiliser le cache de modèles
export const useModelCache = () => {
  return {
    createInstance: (path: string) => ModelCache.createModelInstance(path),
    releaseModel: (path: string) => ModelCache.releaseModel(path),
    preloadEssentials: () => ModelCache.preloadEssentialModels(),
    getStats: () => ModelCache.getStats(),
    clearCache: () => ModelCache.clearCache()
  };
};