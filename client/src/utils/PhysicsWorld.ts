/**
 * PhysicsWorld.ts
 * 
 * DEPRECATED - Ce fichier n'est plus utilisé avec le système de raycasting pur
 * Classe vide pour compatibilité avec les imports existants
 */

import * as THREE from 'three';

// Classe vide pour compatibilité
export class PhysicsWorld {
  constructor() {}
  
  isReady(): boolean { return false; }
  step(deltaTime: number) {}
  createPlayerBody() { return null; }
  createStaticMeshCollider() { return null; }
  moveBody() {}
  getBodyPosition() { return null; }
  getBodyRotation() { return null; }
  removeBody() {}
  cleanup() {}
  getWorld() { return null; }
  createInvisibleGround() { return null; }
}

// Instance singleton vide
export const physicsWorld = new PhysicsWorld();