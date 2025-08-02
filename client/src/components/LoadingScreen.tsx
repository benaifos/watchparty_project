import React from 'react';
import './LoadingScreen.css';

interface LoadingScreenProps {
  progress: number; // 0-100
  message?: string;
  isVisible: boolean;
}

export const LoadingScreen: React.FC<LoadingScreenProps> = ({
  progress,
  message = "Chargement de la map...",
  isVisible
}) => {
  if (!isVisible) return null;

  return (
    <div className="loading-screen">
      <div className="loading-content">
        <div className="loading-logo">
          <img src="/watchplogo.png" alt="WatchParty" className="logo-image" />
          <div className="logo-text">WatchParty</div>
        </div>
        
        <div className="loading-message">
          {message}
        </div>
        
        <div className="loading-progress">
          <div className="progress-bar">
            <div 
              className="progress-fill" 
              style={{ width: `${Math.min(100, Math.max(0, progress))}%` }}
            />
          </div>
          <div className="progress-text">
            {Math.round(progress)}%
          </div>
        </div>
        
        <div className="loading-tip">
          ✨ Préparez-vous à vivre une expérience de visionnage partagée unique
        </div>
        
        <div className="loading-subtitle">
          Chargement de l'environnement 3D...
        </div>
      </div>
    </div>
  );
};