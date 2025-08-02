import React, { useState, useEffect, useRef } from 'react';
import './EmoteWheel.css';

interface EmoteWheelProps {
  isVisible: boolean;
  onEmoteSelect: (emoteName: string) => void;
  onClose: () => void;
  equippedEmotes?: string[]; // Liste des emotes équipées (optionnel)
}

interface EmoteOption {
  id: string;
  name: string;
  icon: string;
  animation: string;
  duration: number;
}

// Emotes par défaut disponibles dans la roue (5 emotes gratuites maximum)
const EMOTES: EmoteOption[] = [
  {
    id: 'wave',
    name: 'Wave',
    icon: '✋',
    animation: 'wave',
    duration: 2000
  },
  {
    id: 'clapping',
    name: 'Clapping',
    icon: '👐',
    animation: 'clapping',
    duration: 2500
  },
  {
    id: 'victory',
    name: 'Victory',
    icon: '✌',
    animation: 'victory',
    duration: 1800
  },
  {
    id: 'thinking',
    name: 'Thinking',
    icon: '🤷',
    animation: 'thinking',
    duration: 3000
  },
  {
    id: 'dance',
    name: 'Hip Hop Dance',
    icon: '🎵',
    animation: 'hip-hop-dance',
    duration: 4000
  }
];

// Icônes pour les emotes équipées
const EMOTE_ICONS: Record<string, string> = {
  kawai: '🥰',
  cheering: '🎉',
  beakDance: '🐦',
  sillyDance: '🤪',
  capeoeira: '🥋',
  wave: '✋',
  clapping: '👐',
  victory: '✌',
  thinking: '🤷',
  dance: '🎵'
};

// Mapping des noms d'emotes vers les noms de fichiers d'animation
const EMOTE_ANIMATIONS: Record<string, string> = {
  // Emotes par défaut
  wave: 'wave',
  clapping: 'clapping',
  victory: 'victory',
  thinking: 'thinking',
  dance: 'hip-hop-dance',
  // Emotes de la boutique
  kawai: 'kawai',
  cheering: 'cheering',
  beakDance: 'breakDance',
  sillyDance: 'sillyDance',
  capeoeira: 'capoeira'
};

export const EmoteWheel: React.FC<EmoteWheelProps> = ({ isVisible, onEmoteSelect, onClose, equippedEmotes }) => {
  const [selectedEmote, setSelectedEmote] = useState<string | null>(null);
  const timeoutRef = useRef<number | null>(null);
  
  // Debug logs désactivés pour éviter le spam

  // Si aucune emote équipée ou liste vide, utiliser les emotes par défaut
  const displayEmotes = equippedEmotes && equippedEmotes.length > 0 
    ? equippedEmotes
        .filter(emoteName => emoteName !== 'idle') // Exclure "idle"
        .slice(0, 6)
        .map((emoteName, index) => ({
          id: emoteName,
          name: emoteName.charAt(0).toUpperCase() + emoteName.slice(1),
          icon: EMOTE_ICONS[emoteName] || '🎭',
          animation: EMOTE_ANIMATIONS[emoteName] || emoteName,
          duration: 2000
        }))
    : EMOTES;

  // console.log('🎭 EmoteWheel Final displayEmotes:', displayEmotes);

  // Désactiver le pointer lock quand le menu emotes est ouvert
  useEffect(() => {
    if (isVisible) {
      // Désactiver le pointer lock
      if (document.pointerLockElement) {
        document.exitPointerLock();
      }
      
      // Auto-close after 8 seconds if no selection
      timeoutRef.current = setTimeout(() => {
        onClose();
      }, 8000);
    } else {
      setSelectedEmote(null);
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    }

    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, [isVisible, onClose]);

  const handleEmoteClick = (emote: EmoteOption) => {

    setSelectedEmote(emote.id);
    
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
    }

    // Trigger emote selection
    onEmoteSelect(emote.animation);
    
    // Close after a short delay
    setTimeout(() => {
      onClose();
    }, 300);
  };

  const handleKeyDown = (event: KeyboardEvent) => {
    if (!isVisible) return;

    switch (event.code) {
      case 'Digit1':
        if (displayEmotes[0]) handleEmoteClick(displayEmotes[0]);
        break;
      case 'Digit2':
        if (displayEmotes[1]) handleEmoteClick(displayEmotes[1]);
        break;
      case 'Digit3':
        if (displayEmotes[2]) handleEmoteClick(displayEmotes[2]);
        break;
      case 'Digit4':
        if (displayEmotes[3]) handleEmoteClick(displayEmotes[3]);
        break;
      case 'Digit5':
        if (displayEmotes[4]) handleEmoteClick(displayEmotes[4]);
        break;
      case 'Digit6':
        if (displayEmotes[5]) handleEmoteClick(displayEmotes[5]);
        break;
      case 'Escape':
        onClose();
        break;
    }
  };

  useEffect(() => {
    if (isVisible) {
      document.addEventListener('keydown', handleKeyDown);
      return () => document.removeEventListener('keydown', handleKeyDown);
    }
  }, [isVisible]);

  if (!isVisible) return null;

  return (
    <div className="emote-wheel-overlay" onClick={onClose}>
      <div className="emote-wheel-container" onClick={(e) => e.stopPropagation()}>
        <div className="emote-wheel">
          {displayEmotes.map((emote, index) => {
            const angle = (360 / displayEmotes.length) * index;
            const isSelected = selectedEmote === emote.id;
            
            return (
              <div
                key={emote.id}
                className={`emote-option ${isSelected ? 'selected' : ''}`}
                style={{
                  transform: `rotate(${angle}deg) translateY(-120px)`
                }}
                onClick={() => handleEmoteClick(emote)}
              >
                <div className="emote-icon">{emote.icon}</div>
                <div className="emote-name">{emote.name}</div>
                <div className="key-hint">{index + 1}</div>
              </div>
            );
          })}
        </div>
        
        <div className="emote-wheel-center">
          <div className="center-icon">🎭</div>
          <div className="center-text">Emotes</div>
        </div>
      </div>
    </div>
  );
}; 