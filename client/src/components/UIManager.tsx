/**
 * UIManager.tsx
 * 
 * Composant centralisé pour gérer tous les éléments UI de WatchParty.fr
 * 
 * Fonctionnalités :
 * - Gère le layout et le positionnement de tous les éléments UI
 * - Évite les conflits de superposition
 * - Centralise la logique de gestion des états UI
 * - Applique le système de zones définies dans ui-layout.css
 * 
 * Zones définies :
 * - TOP-LEFT: Debug Panel
 * - TOP-RIGHT: Boutons de contrôle (Modération)
 * - BOTTOM-LEFT: Contrôles de stream
 * - BOTTOM-RIGHT: Système de chat
 * - BOTTOM-CENTER-SECONDARY: Instructions de jeu
 * - CENTER: Panneaux modaux (Modération)
 * 
 * Props :
 * - Tous les props nécessaires pour les composants UI enfants
 * 
 * Related files :
 * - ui-layout.css: Définit les zones et styles
 * - App.tsx: Utilise UIManager pour organiser l'interface
 */

import React, { useState, useRef, useEffect } from 'react';
import { Identity } from '@clockworklabs/spacetimedb-sdk';
import * as moduleBindings from '../generated';

// Import des composants UI
import { ChatSystem } from './ChatSystem';
import { ModerationPanel } from './ModerationPanel';
import { PlayerUI } from './PlayerUI';
import { CustomizationSelector } from './customization/CustomizationSelector';
import { VoiceChat } from './VoiceChat';
import { FriendsSystem } from './FriendsSystem';
import { UnifiedModerationPanel } from './UnifiedModerationPanel';
import { ModernSidebar } from './ModernSidebar';

// Types
type PlayerData = moduleBindings.PlayerData;
type ViewingRoom = moduleBindings.ViewingRoom;
type RoomMember = moduleBindings.RoomMember;
type DbConnection = moduleBindings.DbConnection;
type PlayerCustomization = moduleBindings.PlayerCustomization;

interface UIManagerProps {
  localPlayer: PlayerData | null;
  currentRoom: ViewingRoom | null;
  conn: DbConnection | null;
  roomMembers: ReadonlyMap<string, RoomMember>;
  showModerationPanel: boolean;
  setShowModerationPanel: (show: boolean) => void;
  isModerator: boolean;
  playerCustomization: PlayerCustomization | null;
  onCustomizationChange: (customization: Partial<PlayerCustomization>) => void;
  players?: ReadonlyMap<string, PlayerData>; // Pour les positions des autres joueurs
}

export const UIManager: React.FC<UIManagerProps> = ({
  localPlayer,
  currentRoom,
  conn,
  roomMembers,
  showModerationPanel,
  setShowModerationPanel,
  isModerator,
  playerCustomization,
  onCustomizationChange,
  players
}) => {
  const [showCustomizationSelector, setShowCustomizationSelector] = useState(false);
  const [showFriendsSystem, setShowFriendsSystem] = useState(false);
  const [showUnifiedModeration, setShowUnifiedModeration] = useState(false);
  const [showStreamControls, setShowStreamControls] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const [newStreamUrl, setNewStreamUrl] = useState('');
  const [userAvatarUrl, setUserAvatarUrl] = useState<string | null>(null);
  
  // Check if current user is moderator or creator (déclaré avant utilisation)
  const canModerate = currentRoom && localPlayer && 
    (currentRoom.creatorIdentity.toHexString() === localPlayer.identity.toHexString() || 
     Array.from(roomMembers.values()).some(member => 
       member.userIdentity.toHexString() === localPlayer.identity.toHexString() && member.isModerator
     ));
  
  // Fermer le menu si on clique ailleurs
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setIsMenuOpen(false);
      }
    };
    
    if (isMenuOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [isMenuOpen]);

  // Récupérer l'avatar Discord de l'utilisateur local
  useEffect(() => {
    if (!conn || !localPlayer) {
      // Discord avatar: pas de connexion ou de joueur local
      setUserAvatarUrl(null);
      return;
    }
    
    
    // SOLUTION: Lecture directe immédiate des données Discord
    const searchForDiscordUser = () => {
      let found = false;
      
      const allDiscordUsers = Array.from(conn.db.discordUser.iter());
      
      if (allDiscordUsers.length === 0) {
        return false;
      }
      
      // STRATÉGIE 1: Correspondance par identity
      for (const discordUser of conn.db.discordUser.iter()) {
        
        if (discordUser.spacetimeIdentity.toHexString() === localPlayer.identity.toHexString()) {
          if (discordUser.discordAvatar && discordUser.discordAvatar.trim() !== '') {
            const avatarUrl = `https://cdn.discordapp.com/avatars/${discordUser.discordId}/${discordUser.discordAvatar}.png?size=128`;
            setUserAvatarUrl(avatarUrl);
            found = true;
          } else {
            const defaultAvatarId = parseInt(discordUser.discordDiscriminator) % 5;
            const defaultAvatarUrl = `https://cdn.discordapp.com/embed/avatars/${defaultAvatarId}.png`;
            setUserAvatarUrl(defaultAvatarUrl);
            found = true;
          }
          return true; // Arrêter la recherche
        }
      }
      
      // STRATÉGIE 2: Correspondance par username
      if (!found) {
        for (const discordUser of conn.db.discordUser.iter()) {
          if (discordUser.discordUsername === localPlayer.username) {
            if (discordUser.discordAvatar && discordUser.discordAvatar.trim() !== '') {
              const avatarUrl = `https://cdn.discordapp.com/avatars/${discordUser.discordId}/${discordUser.discordAvatar}.png?size=128`;
              setUserAvatarUrl(avatarUrl);
              found = true;
            } else {
              const defaultAvatarId = parseInt(discordUser.discordDiscriminator) % 5;
              const defaultAvatarUrl = `https://cdn.discordapp.com/embed/avatars/${defaultAvatarId}.png`;
              setUserAvatarUrl(defaultAvatarUrl);
              found = true;
            }
            return true; // Arrêter la recherche
          }
        }
      }
      
      return found;
    };
    
    // LECTURE IMMÉDIATE
    const found = searchForDiscordUser();
    
    if (!found) {
      // Si pas trouvé immédiatement, essayer quelques fois avec délais
      let attempts = 0;
      const maxAttempts = 3;
      
      const retrySearch = () => {
        attempts++;
        
        const foundRetry = searchForDiscordUser();
        if (!foundRetry && attempts < maxAttempts) {
          setTimeout(retrySearch, 1000 * attempts); // 1s, 2s, 3s
        } else if (!foundRetry) {
          setUserAvatarUrl(null);
        }
      };
      
      setTimeout(retrySearch, 500);
    }
  }, [conn, localPlayer]);

  // Handler pour changer le stream
  const handleStreamChange = async () => {
    if (!newStreamUrl.trim() || !conn || !currentRoom) return;
    
    try {
      // Stream URL changed
      await conn.reducers.updateRoomStreamUrl(currentRoom.roomId, newStreamUrl.trim());
      setNewStreamUrl('');
      setShowStreamControls(false);
      setIsMenuOpen(false);
      // Stream mis à jour avec succès
    } catch (error) {
      console.error('Erreur lors du changement de stream:', error);
    }
  };

  // Sidebar items configuration  
  const sidebarItems = [
    {
      id: 'stream',
      icon: '📺',
      label: 'Stream',
      active: showStreamControls,
      action: () => {
        setShowStreamControls(true);
      }
    },
    {
      id: 'customization',
      icon: '🛒',
      label: 'Shop', 
      active: showCustomizationSelector,
      action: () => {
        setShowCustomizationSelector(true);
      }
    },
    {
      id: 'friends',
      icon: '👥',
      label: 'Amis',
      active: showFriendsSystem,
      action: () => {
        setShowFriendsSystem(true);
      }
    },
    {
      id: 'moderation',
      icon: '🛡️',
      label: 'Modération',
      active: showUnifiedModeration,
      action: () => {
        setShowUnifiedModeration(true);
      }
    }
  ].filter(item => {
    if (item.id === 'stream') return !!currentRoom && !!canModerate; // Contrôles stream uniquement pour les modérateurs
    if (item.id === 'moderation') return !!canModerate;
    return !!localPlayer;
  });

  // UIManager render states

  return (
    <>
      {/* MODERN SIDEBAR */}
      <ModernSidebar 
        items={sidebarItems}
        userName={localPlayer?.username || 'Utilisateur'}
        userStatus={currentRoom ? `Dans: ${currentRoom.roomName}` : 'Hors ligne'}
        userAvatarUrl={userAvatarUrl || undefined}
        isOpen={isSidebarOpen}
        onToggle={() => setIsSidebarOpen(!isSidebarOpen)}
      />

      {/* CONTRÔLES DE STREAM - Désactivé pour l'instant */}
      {/* On utilise déjà la roue d'emotes, pas besoin de réactions supplémentaires */}

      {/* SYSTÈME DE CHAT - Zone: BOTTOM-RIGHT */}
      <ChatSystem 
        currentUser={localPlayer?.username || null}
        currentRoom={currentRoom}
        conn={conn}
        localPlayer={localPlayer}
      />

      {/* INTERFACE JOUEUR - Zone: BOTTOM-LEFT-SECONDARY + BOTTOM-CENTER-SECONDARY */}
      {localPlayer && (
        <PlayerUI 
          playerData={localPlayer}
          conn={conn}
          currentRoom={currentRoom}
          isUserModerator={isModerator}
        />
      )}

      {/* SÉLECTEUR DE PERSONNALISATION - Zone: CENTER (Modal) */}
      <CustomizationSelector 
        isVisible={showCustomizationSelector}
        onClose={() => setShowCustomizationSelector(false)}
        currentCustomization={playerCustomization}
        onCustomizationChange={onCustomizationChange}
        conn={conn}
      />

      {/* VOICE CHAT SPATIAL - Zone: BOTTOM-LEFT */}
      {currentRoom && localPlayer && (
        <div style={{
          position: 'fixed',
          bottom: '20px',
          left: '20px',
          zIndex: 100
        }}>
          <VoiceChat
            localPlayerPosition={localPlayer.position}
            otherPlayers={players ? Array.from(players.values())
              .filter(p => p.identity.toHexString() !== localPlayer.identity.toHexString())
              .map(p => ({
                id: p.identity.toHexString(),
                username: p.username,
                position: p.position
              })) : []}
            roomId={currentRoom.roomId.toString()}
            isEnabled={true}
          />
        </div>
      )}

      {/* SYSTÈME D'AMIS - Zone: CENTER (Modal) */}
      <FriendsSystem
        localPlayer={localPlayer}
        conn={conn}
        currentRoom={currentRoom}
        isVisible={showFriendsSystem}
        onClose={() => setShowFriendsSystem(false)}
      />

      {/* MODÉRATION UNIFIÉE - Zone: CENTER (Modal) */}
      <UnifiedModerationPanel
        currentRoom={currentRoom}
        conn={conn}
        localPlayer={localPlayer}
        roomMembers={roomMembers}
        isVisible={showUnifiedModeration}
        onClose={() => setShowUnifiedModeration(false)}
      />

      {/* CONTRÔLES STREAM - Zone: CENTER (Modal) */}
      {showStreamControls && (
        <div className="ui-panel modal-center" style={{
          position: 'fixed',
          top: '50%',
          left: '50%',
          transform: 'translate(-50%, -50%)',
          width: '400px',
          height: 'auto',
          background: 'var(--bg-card)',
          border: '1px solid var(--border-ui)',
          boxShadow: 'var(--shadow-xl)',
          backdropFilter: 'blur(10px)',
          zIndex: 9999
        }}>
          <div className="ui-panel-header flex justify-between items-center">
            <h2 className="text-xl font-semibold">
              📺 Contrôles Stream
            </h2>
            <button
              onClick={() => setShowStreamControls(false)}
              className="btn-ghost"
              style={{ padding: 'var(--space-2) var(--space-3)' }}
            >
              ✕
            </button>
          </div>
          
          <div className="ui-panel-content">
            <div className="mb-4">
              <label className="text-sm font-medium mb-2 block">
                URL du stream :
              </label>
              <input
                type="text"
                value={newStreamUrl}
                onChange={(e) => setNewStreamUrl(e.target.value)}
                placeholder="https://youtube.com/watch?v=..."
                className="input-field w-full mb-3"
                onKeyPress={(e) => e.key === 'Enter' && handleStreamChange()}
              />
            </div>
            
            <div className="flex gap-3">
              <button
                onClick={handleStreamChange}
                disabled={!newStreamUrl.trim()}
                className={`btn-primary flex-1 ${!newStreamUrl.trim() ? 'opacity-50 cursor-not-allowed' : ''}`}
              >
                🔄 Changer Stream
              </button>
              <button
                onClick={() => setShowStreamControls(false)}
                className="btn-secondary"
              >
                Annuler
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default UIManager; 