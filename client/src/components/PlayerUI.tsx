/**
 * PlayerUI.tsx
 * 
 * This component renders the player's heads-up display (HUD) interface:
 * 
 * Key functionality:
 * - Displays player name and status information
 * - Shows navigation tips and game instructions
 * 
 * Props:
 * - playerData: Contains player state information including username
 * 
 * Related files:
 * - App.tsx: Parent component that provides player data
 * - Player.tsx: Character component that relates to this UI
 */

import React from 'react';
import { PlayerData, DbConnection, ViewingRoom } from '../generated';

interface PlayerUIProps {
  playerData: PlayerData | null;
  conn?: DbConnection | null;
  currentRoom?: ViewingRoom | null;
  isUserModerator?: boolean;
}

export const PlayerUI: React.FC<PlayerUIProps> = ({ 
  playerData, 
  conn, 
  currentRoom, 
  isUserModerator = false 
}) => {
  // Don't render if no player data
  if (!playerData) return null;
  
  return (
    <>
      {/* Navigation info seulement */}
      <div className="game-instructions">
        <div className="instruction-info">
          🎮 ZQSD: Déplacer | Shift: Courir | E: Emotes
        </div>
      </div>
    </>
  );
}; 