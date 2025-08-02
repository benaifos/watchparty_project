/**
 * StreamControlsSimple.tsx - Version simplifiée des contrôles de stream
 * 
 * Contrôles basiques sans synchronisation serveur pour l'instant
 */

import React, { useState } from 'react';
import { DbConnection } from '../generated';

interface StreamControlsSimpleProps {
  connection: DbConnection | null;
  roomId: number;
  isModerator: boolean;
  streamType: 'twitch' | 'youtube' | 'direct' | 'none';
}

export const StreamControlsSimple: React.FC<StreamControlsSimpleProps> = ({
  connection,
  roomId,
  isModerator,
  streamType
}) => {
  const [showControls, setShowControls] = useState(false);
  const [recentReactions, setRecentReactions] = useState<Array<{id: number, emoji: string}>>([]);
  
  // Réactions disponibles
  const reactions = [
    { emoji: '😂', name: 'laugh' },
    { emoji: '😍', name: 'love' },
    { emoji: '😮', name: 'wow' },
    { emoji: '😢', name: 'sad' },
    { emoji: '😡', name: 'angry' },
    { emoji: '👏', name: 'clap' },
    { emoji: '🔥', name: 'fire' },
    { emoji: '💯', name: 'hundred' }
  ];

  // Envoyer une réaction locale (sans sync serveur pour l'instant)
  const sendReaction = (emoji: string) => {
    const newReaction = {
      id: Date.now(),
      emoji
    };
    
    setRecentReactions(prev => [...prev, newReaction].slice(-20));
    
    // Supprimer après 3 secondes
    setTimeout(() => {
      setRecentReactions(prev => prev.filter(r => r.id !== newReaction.id));
    }, 3000);
  };

  // Ne rien afficher pour les streams Twitch live et none
  if (streamType === 'twitch' || streamType === 'none') {
    return null;
  }

  return (
    <div className="stream-controls">
      {/* Bouton pour afficher/masquer les contrôles */}
      <button
        className="toggle-controls-btn"
        onClick={() => setShowControls(!showControls)}
        style={{
          position: 'absolute',
          bottom: '20px',
          left: '20px',
          background: 'rgba(0, 0, 0, 0.7)',
          color: 'white',
          border: 'none',
          padding: '10px 15px',
          borderRadius: '5px',
          cursor: 'pointer',
          zIndex: 100
        }}
      >
        {showControls ? '🎬 Masquer' : '🎬 Réactions'}
      </button>

      {showControls && (
        <div className="controls-panel" style={{
          position: 'absolute',
          bottom: '70px',
          left: '20px',
          background: 'rgba(0, 0, 0, 0.85)',
          color: 'white',
          padding: '15px',
          borderRadius: '10px',
          minWidth: '300px',
          zIndex: 100
        }}>
          {/* Note temporaire */}
          <div style={{ marginBottom: '15px', fontSize: '12px', opacity: 0.7 }}>
            💡 Synchronisation des contrôles à venir dans une prochaine mise à jour
          </div>

          {/* Réactions */}
          <div className="reactions">
            <h4 style={{ margin: '0 0 10px 0' }}>🎉 Réactions</h4>
            <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap' }}>
              {reactions.map(reaction => (
                <button
                  key={reaction.name}
                  onClick={() => sendReaction(reaction.emoji)}
                  style={{
                    fontSize: '20px',
                    background: 'transparent',
                    border: '1px solid rgba(255, 255, 255, 0.3)',
                    borderRadius: '5px',
                    padding: '5px 10px',
                    cursor: 'pointer',
                    transition: 'all 0.2s'
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.background = 'rgba(255, 255, 255, 0.1)';
                    e.currentTarget.style.transform = 'scale(1.1)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.background = 'transparent';
                    e.currentTarget.style.transform = 'scale(1)';
                  }}
                >
                  {reaction.emoji}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Affichage des réactions flottantes */}
      <div className="floating-reactions" style={{
        position: 'absolute',
        bottom: '100px',
        right: '20px',
        pointerEvents: 'none'
      }}>
        {recentReactions.map((reaction) => (
          <div
            key={reaction.id}
            className="floating-reaction"
            style={{
              fontSize: '30px',
              animation: 'float-up 3s ease-out forwards',
              position: 'absolute',
              bottom: '0',
              right: `${Math.random() * 100}px`
            }}
          >
            {reaction.emoji}
          </div>
        ))}
      </div>

      <style>{`
        @keyframes float-up {
          0% {
            opacity: 1;
            transform: translateY(0);
          }
          100% {
            opacity: 0;
            transform: translateY(-150px);
          }
        }
      `}</style>
    </div>
  );
};