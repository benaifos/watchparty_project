import React, { useState, useEffect } from 'react';
import type { DbConnection } from '../generated';
import type { ViewingRoom } from '../generated';
import './PlaybackSync.css';

interface PlaybackSyncProps {
  currentRoom: ViewingRoom | null;
  conn: DbConnection | null;
  localPlayer: any;
}

export const PlaybackSync: React.FC<PlaybackSyncProps> = ({ 
  currentRoom, 
  conn, 
  localPlayer 
}) => {
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackPosition, setPlaybackPosition] = useState(0);
  const [lastSyncTime, setLastSyncTime] = useState<Date | null>(null);
  const [feedback, setFeedback] = useState('');

  // Sync with current room state
  useEffect(() => {
    if (currentRoom) {
      setIsPlaying(currentRoom.isPlaying);
      setPlaybackPosition(currentRoom.playbackPosition);
      // Convert Timestamp to Date - Timestamp is in microseconds
      setLastSyncTime(new Date(Number(currentRoom.lastSyncTime) / 1000));
    }
  }, [currentRoom]);

  // Handle toggle play/pause
  const handleTogglePlayback = () => {
    if (!conn || !currentRoom || !localPlayer) return;

    try {
      conn.reducers.togglePlayback(currentRoom.roomId);
      setFeedback('🎬 Synchronisation...');
      setTimeout(() => setFeedback(''), 2000);
    } catch (error) {
      console.error('Erreur lors du toggle playback:', error);
      setFeedback('❌ Erreur de synchronisation');
      setTimeout(() => setFeedback(''), 3000);
    }
  };

  // Handle manual sync with current position
  const handleManualSync = () => {
    if (!conn || !currentRoom || !localPlayer) return;

    try {
      // Get current playback position (in a real app, this would come from the video player)
      const currentPosition = playbackPosition;
      
      conn.reducers.syncPlaybackState(
        currentRoom.roomId,
        isPlaying,
        currentPosition
      );
      
      setFeedback('🔄 Position synchronisée');
      setTimeout(() => setFeedback(''), 2000);
    } catch (error) {
      console.error('Erreur lors de la synchronisation manuelle:', error);
      setFeedback('❌ Erreur de synchronisation');
      setTimeout(() => setFeedback(''), 3000);
    }
  };

  // Format time display
  const formatTime = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  // Format sync time
  const formatSyncTime = (date: Date): string => {
    return date.toLocaleTimeString();
  };

  if (!currentRoom) {
    return null;
  }

  return (
    <div className="playback-sync">
      <div className="playback-sync-header">
        <h3>🎬 Synchronisation Collaborative</h3>
        <div className="sync-status">
          <span className={`status-indicator ${isPlaying ? 'playing' : 'paused'}`}>
            {isPlaying ? '▶️ EN COURS' : '⏸️ PAUSE'}
          </span>
        </div>
      </div>

      <div className="playback-info">
        <div className="time-display">
          <span className="current-time">{formatTime(playbackPosition)}</span>
          {lastSyncTime && (
            <span className="sync-time">
              Dernière sync: {formatSyncTime(lastSyncTime)}
            </span>
          )}
        </div>
      </div>

      <div className="playback-controls">
        <button 
          onClick={handleTogglePlayback}
          className={`control-button ${isPlaying ? 'pause' : 'play'}`}
          title={isPlaying ? 'Mettre en pause pour tous' : 'Reprendre pour tous'}
        >
          {isPlaying ? '⏸️' : '▶️'}
          <span>{isPlaying ? 'Pause' : 'Play'}</span>
        </button>

        <button 
          onClick={handleManualSync}
          className="control-button sync"
          title="Synchroniser la position actuelle"
        >
          🔄
          <span>Sync</span>
        </button>
      </div>

      {feedback && (
        <div className="sync-feedback">
          {feedback}
        </div>
      )}

      <div className="sync-info">
        <small>
          💡 Tous les spectateurs voient les mêmes contrôles en temps réel
        </small>
      </div>
    </div>
  );
}; 