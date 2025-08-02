import React from 'react';
import './EffectsTab.css';

interface EffectsTabProps {
  auraEffect: string;
  auraColor: string;
  auraIntensity: number;
  onEffectChange: (effect: string, color: string, intensity: number) => void;
}

export const EffectsTab: React.FC<EffectsTabProps> = () => {
  return (
    <div className="effects-tab">
      <div className="effects-empty">
        <p>Aucun effet disponible pour le moment</p>
      </div>
    </div>
  );
};