/**
 * PhysicsEnvironment.tsx
 * 
 * DEPRECATED - Ce composant n'est plus utilisé avec le système de raycasting pur
 * Les collisions sont maintenant gérées directement dans useEnvironmentCollision
 */

import React from 'react';

interface PhysicsEnvironmentProps {
  mapPath: string;
  excludeObjects?: string[];
  forceTrimesh?: boolean;
  onCollisionsCreated?: (count: number) => void;
}

// Composant vide pour compatibilité
export const PhysicsEnvironment: React.FC<PhysicsEnvironmentProps> = () => {
  return null;
};

// Types conservés pour compatibilité
export const COMMON_EXCLUSIONS = [
  'light',
  'camera',
  'helper',
  'trigger',
  'spawn',
  'invisible',
  'decoration',
  'particle'
];

export const useEnvironmentPhysics = (mapPath: string, options?: {
  excludeCommonObjects?: boolean;
  additionalExclusions?: string[];
  forceTrimesh?: boolean;
}) => {
  const exclusions = [
    ...(options?.excludeCommonObjects ? COMMON_EXCLUSIONS : []),
    ...(options?.additionalExclusions || [])
  ];

  return {
    exclusions,
    forceTrimesh: options?.forceTrimesh || false
  };
};