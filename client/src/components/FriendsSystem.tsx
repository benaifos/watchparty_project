/**
 * FriendsSystem.tsx - Système d'amis et statuts
 * 
 * Fonctionnalités :
 * - Liste d'amis avec statuts (en ligne/hors ligne/en jeu)
 * - Envoi/acceptation d'invitations d'amitié
 * - Chat privé avec les amis
 * - Invitation à rejoindre une salle
 * - Gestion des statuts personnalisés
 */

import React, { useState, useEffect, useCallback } from 'react';
import { DbConnection, PlayerData, ViewingRoom } from '../generated';
import { Identity } from '@clockworklabs/spacetimedb-sdk';
import { PrivateMessaging } from './PrivateMessaging';

// Interfaces temporaires en attendant la régénération des types SpacetimeDB
interface Friendship {
  friendship_id: bigint;
  user_identity: Identity;
  friend_identity: Identity;
  status: 'Active' | 'Blocked';
  created_at: number; // Timestamp simplifié
  blocked_at?: number;
  blocked_by?: Identity;
}

interface FriendRequestData {
  request_id: bigint;
  from_identity: Identity;
  to_identity: Identity;
  status: 'Pending' | 'Accepted' | 'Rejected';
  message: string;
  created_at: number;
  responded_at?: number;
}

// Interfaces pour l'UI
interface Friend {
  id: string;
  identity: Identity;
  username: string;
  status: 'online' | 'offline' | 'in_game' | 'away';
  customStatus?: string;
  currentRoom?: string;
  avatarUrl?: string;
  lastSeen?: Date;
}

interface FriendRequest {
  id: bigint;
  fromIdentity: Identity;
  fromUsername: string;
  toIdentity: Identity;
  toUsername: string;
  message?: string;
  timestamp: Date;
  status: 'pending' | 'accepted' | 'rejected';
}

interface FriendsSystemProps {
  localPlayer: PlayerData | null;
  conn: DbConnection | null;
  currentRoom: ViewingRoom | null;
  isVisible?: boolean;
  onClose?: () => void;
}

export const FriendsSystem: React.FC<FriendsSystemProps> = ({
  localPlayer,
  conn,
  currentRoom,
  isVisible = false,
  onClose
}) => {
  const [friends, setFriends] = useState<Friend[]>([]);
  const [friendRequests, setFriendRequests] = useState<FriendRequest[]>([]);
  const [activeTab, setActiveTab] = useState<'friends' | 'requests' | 'find'>('friends');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<PlayerData[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [personalStatus, setPersonalStatus] = useState<'online' | 'away' | 'busy'>('online');
  const [customStatusText, setCustomStatusText] = useState('');
  const [showMessages, setShowMessages] = useState(false);
  const [unreadMessages, setUnreadMessages] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  // Charger les données d'amis depuis SpacetimeDB
  const loadFriendsData = useCallback(() => {
    if (!conn || !localPlayer) return;

    try {
      // Charger les amitiés pour le joueur actuel
      const friendships: Friend[] = [];
      
      // Accéder aux tables via conn.db avec les noms de table snake_case
      // Note: les types seront générés automatiquement, en attendant on utilise any
      const friendshipTable = (conn.db as any).friendship;
      const playerTable = (conn.db as any).player;
      const discordUserTable = (conn.db as any).discordUser;
      
      if (friendshipTable) {
        for (const friendship of friendshipTable.iter()) {
          // Vérifier si cette amitié concerne le joueur local
          if (friendship.user_identity.toHexString() === localPlayer.identity.toHexString() && 
              friendship.status === 'Active') {
            
            // Trouver les infos du friend
            const friendPlayer = Array.from(playerTable.iter()).find(
              (p: any) => p.identity.toHexString() === friendship.friend_identity.toHexString()
            );
            
            if (friendPlayer) {
              // Déterminer le statut en ligne en vérifiant si le joueur est dans la table player
              // Si il est dans la table, il est connecté
              const isOnline = Array.from(playerTable.iter()).some(
                (p: any) => p.identity.toHexString() === friendship.friend_identity.toHexString()
              );
              
              // Chercher l'avatar Discord de l'ami
              let avatarUrl = undefined;
              if (discordUserTable) {
                const discordUser = Array.from(discordUserTable.iter()).find(
                  (du: any) => du.spacetime_identity.toHexString() === friendship.friend_identity.toHexString()
                );
                if (discordUser && (discordUser as any).discord_avatar) {
                  // Construire l'URL de l'avatar Discord
                  const avatar = (discordUser as any).discord_avatar;
                  const discordId = (discordUser as any).discord_id;
                  avatarUrl = avatar.startsWith('http') 
                    ? avatar 
                    : `https://cdn.discordapp.com/avatars/${discordId}/${avatar}.png`;
                }
              }
              
              friendships.push({
                id: friendship.friend_identity.toHexString(),
                identity: friendship.friend_identity,
                username: (friendPlayer as any).username,
                status: isOnline ? 'online' : 'offline',
                avatarUrl,
                lastSeen: new Date(friendship.created_at)
              });
            }
          }
        }
      }
      
      setFriends(friendships);

      // Charger les demandes d'amitié
      const requests: FriendRequest[] = [];
      const friendRequestTable = (conn.db as any).friend_request;
      
      if (friendRequestTable) {
        for (const request of friendRequestTable.iter()) {
          // Demandes reçues par le joueur local
          if (request.to_identity.toHexString() === localPlayer.identity.toHexString() && 
              request.status === 'Pending') {
            
            const fromPlayer = Array.from(playerTable.iter()).find(
              (p: any) => p.identity.toHexString() === request.from_identity.toHexString()
            );
            
            if (fromPlayer) {
              requests.push({
                id: request.request_id,
                fromIdentity: request.from_identity,
                fromUsername: (fromPlayer as any).username,
                toIdentity: request.to_identity,
                toUsername: localPlayer.username,
                message: request.message,
                timestamp: new Date(request.created_at),
                status: 'pending'
              });
            }
          }
        }
      }
      
      setFriendRequests(requests);
    } catch (error) {
      console.error('Erreur lors du chargement des données d\'amis:', error);
    }
  }, [conn, localPlayer]);

  useEffect(() => {
    loadFriendsData();
  }, [loadFriendsData]);

  // Callbacks temps réel pour synchronisation automatique
  useEffect(() => {
    if (!conn) return;

    // Callback pour les changements dans la table friendship
    const onFriendshipChange = () => {
      loadFriendsData();
    };

    // Callback pour les changements dans la table friend_request
    const onFriendRequestChange = () => {
      loadFriendsData();
    };

    try {
      // Enregistrer les callbacks sur les tables
      const friendshipTable = (conn.db as any).friendship;
      const friendRequestTable = (conn.db as any).friend_request;

      if (friendshipTable) {
        friendshipTable.onInsert(onFriendshipChange);
        friendshipTable.onUpdate(onFriendshipChange);
        friendshipTable.onDelete(onFriendshipChange);
      }

      if (friendRequestTable) {
        friendRequestTable.onInsert(onFriendRequestChange);
        friendRequestTable.onUpdate(onFriendRequestChange);
        friendRequestTable.onDelete(onFriendRequestChange);
      }

      // Cleanup function
      return () => {
        // Note: SpacetimeDB ne fournit pas de méthode removeListener
        // Les callbacks seront automatiquement nettoyés à la déconnexion
      };
    } catch (error) {
      console.error('Erreur lors de l\'enregistrement des callbacks temps réel:', error);
    }
  }, [conn, loadFriendsData]);

  // Rechercher des joueurs
  const searchPlayers = async (query: string) => {
    if (!query.trim() || !conn || !localPlayer) return;
    
    setIsSearching(true);
    try {
      const playerTable = (conn.db as any).player;
      const results: PlayerData[] = [];
      
      if (playerTable) {
        // Rechercher par username (insensible à la casse)
        const queryLower = query.toLowerCase();
        
        for (const player of playerTable.iter()) {
          // Exclure le joueur local et chercher par username
          if (player.identity.toHexString() !== localPlayer.identity.toHexString() &&
              player.username.toLowerCase().includes(queryLower)) {
            results.push(player);
          }
        }
      }
      
      setSearchResults(results);
    } catch (error) {
      console.error('Erreur recherche:', error);
    } finally {
      setIsSearching(false);
    }
  };

  // Envoyer une demande d'amitié
  const sendFriendRequest = async (targetUsername: string, message: string = '') => {
    if (!conn || !localPlayer) {
      setError('Connexion non disponible');
      return;
    }
    
    setIsLoading(true);
    setError(null);
    
    try {
      // Utiliser le reducer SpacetimeDB pour envoyer la demande
      const reducers = (conn as any).reducers;
      if (reducers && reducers.sendFriendRequest) {
        await reducers.sendFriendRequest(targetUsername, message);
        setError(null);
        alert('Demande d\'amitié envoyée !');
        // Recharger les données pour mettre à jour l'UI
        loadFriendsData();
      } else {
        setError('Service d\'amis temporairement indisponible');
        console.error('Reducer sendFriendRequest non disponible');
      }
    } catch (error: any) {
      const errorMessage = error.message || error.toString() || 'Erreur inconnue';
      setError(`Impossible d'envoyer la demande: ${errorMessage}`);
      console.error('Erreur envoi demande:', error);
    } finally {
      setIsLoading(false);
    }
  };

  // Accepter une demande d'amitié
  const acceptFriendRequest = async (requestId: bigint) => {
    if (!conn) return;
    
    try {
      const reducers = (conn as any).reducers;
      if (reducers && reducers.acceptFriendRequest) {
        await reducers.acceptFriendRequest(requestId);
        // Recharger les données pour mettre à jour l'UI
        loadFriendsData();
        alert('Demande d\'amitié acceptée !');
      } else {
        console.error('Reducer acceptFriendRequest non disponible');
      }
    } catch (error) {
      console.error('Erreur acceptation:', error);
      alert(`Erreur: ${error.message || error}`);
    }
  };

  // Rejeter une demande d'amitié
  const rejectFriendRequest = async (requestId: bigint) => {
    if (!conn) return;
    
    try {
      const reducers = (conn as any).reducers;
      if (reducers && reducers.rejectFriendRequest) {
        await reducers.rejectFriendRequest(requestId);
        // Recharger les données pour mettre à jour l'UI
        loadFriendsData();
        alert('Demande d\'amitié rejetée');
      } else {
        console.error('Reducer rejectFriendRequest non disponible');
      }
    } catch (error) {
      console.error('Erreur rejet:', error);
      alert(`Erreur: ${error.message || error}`);
    }
  };

  // Supprimer un ami
  const removeFriend = async (friendUsername: string) => {
    if (!conn || !confirm('Êtes-vous sûr de vouloir supprimer cet ami ?')) return;
    
    try {
      const reducers = (conn as any).reducers;
      if (reducers && reducers.removeFriend) {
        await reducers.removeFriend(friendUsername);
        // Recharger les données pour mettre à jour l'UI
        loadFriendsData();
        alert('Ami supprimé');
      } else {
        console.error('Reducer removeFriend non disponible');
      }
    } catch (error) {
      console.error('Erreur suppression ami:', error);
      alert(`Erreur: ${error.message || error}`);
    }
  };

  // Inviter un ami dans la salle actuelle
  const inviteToRoom = async (friendId: string) => {
    if (!currentRoom) {
      alert('Vous devez être dans une salle pour inviter des amis');
      return;
    }
    
    const friend = friends.find(f => f.id === friendId);
    if (!friend) return;
    
    // Simulation d'invitation
    alert(`Invitation envoyée à ${friend.username} pour rejoindre "${currentRoom.roomName}"`);
  };

  // Obtenir la couleur du statut
  const getStatusColor = (status: string): string => {
    switch (status) {
      case 'online': return '#4CAF50';
      case 'away': return '#FF9800';
      case 'busy': return '#F44336';
      case 'in_game': return '#2196F3';
      default: return '#9E9E9E';
    }
  };

  // Obtenir l'icône du statut
  const getStatusIcon = (status: string): string => {
    switch (status) {
      case 'online': return '🟢';
      case 'away': return '🟡';
      case 'busy': return '🔴';
      case 'in_game': return '🎮';
      default: return '⚫';
    }
  };

  // FriendsSystem render check
  if (!isVisible) return null;

  return (
    <div className="ui-panel modal-center" style={{
      position: 'fixed',
      top: '50%',
      left: '50%',
      transform: 'translate(-50%, -50%)',
      width: '600px',
      height: '650px',
      background: 'rgba(26, 32, 50, 0.98)',
      border: '1px solid rgba(79, 172, 254, 0.3)',
      borderRadius: '16px',
      boxShadow: '0 20px 40px rgba(0, 0, 0, 0.3), 0 0 20px rgba(79, 172, 254, 0.1)',
      backdropFilter: 'blur(20px)',
      display: 'flex',
      flexDirection: 'column',
      zIndex: 9999,
      overflow: 'hidden'
    }}>
      {/* Header */}
      <div className="ui-panel-header flex justify-between items-center" style={{
        padding: '16px 20px',
        background: 'rgba(79, 172, 254, 0.1)',
        borderBottom: '1px solid rgba(79, 172, 254, 0.2)',
        backdropFilter: 'blur(10px)'
      }}>
        <h2 className="text-xl font-semibold" style={{
          color: '#ffffff',
          margin: 0,
          display: 'flex',
          alignItems: 'center',
          gap: '8px'
        }}>
          👥 Amis
        </h2>
        <button
          onClick={onClose}
          className="btn-ghost"
          style={{ 
            padding: '8px 12px',
            color: '#ffffff',
            fontSize: '18px',
            background: 'rgba(255, 255, 255, 0.1)',
            borderRadius: '8px',
            border: 'none',
            cursor: 'pointer',
            transition: 'all 0.2s ease',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.background = 'rgba(255, 255, 255, 0.2)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.background = 'rgba(255, 255, 255, 0.1)';
          }}
        >
          ✕
        </button>
      </div>

      {/* Error Display */}
      {error && (
        <div style={{
          margin: '16px 20px 0',
          padding: '12px 16px',
          background: 'rgba(255, 99, 99, 0.15)',
          border: '1px solid rgba(255, 99, 99, 0.3)',
          borderRadius: '8px',
          color: '#ff9999',
          fontSize: '14px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between'
        }}>
          <span>⚠️ {error}</span>
          <button
            onClick={() => setError(null)}
            style={{
              background: 'none',
              border: 'none',
              color: '#ff9999',
              cursor: 'pointer',
              fontSize: '16px'
            }}
          >
            ✕
          </button>
        </div>
      )}

      {/* Loading Indicator */}
      {isLoading && (
        <div style={{
          margin: '16px 20px 0',
          padding: '12px 16px',
          background: 'rgba(79, 172, 254, 0.15)',
          border: '1px solid rgba(79, 172, 254, 0.3)',
          borderRadius: '8px',
          color: '#4facfe',
          fontSize: '14px',
          display: 'flex',
          alignItems: 'center',
          gap: '8px'
        }}>
          <div style={{
            width: '16px',
            height: '16px',
            border: '2px solid transparent',
            borderTop: '2px solid #4facfe',
            borderRadius: '50%',
            animation: 'spin 1s linear infinite'
          }} />
          Traitement en cours...
        </div>
      )}

      {/* Status personnel */}
      <div style={{
        margin: '0',
        background: 'rgba(79, 172, 254, 0.08)',
        borderBottom: '1px solid rgba(79, 172, 254, 0.15)',
        padding: '12px 20px'
      }}>
        <div className="flex gap-3 items-center">
          <span style={{ 
            color: 'rgba(255, 255, 255, 0.7)', 
            fontSize: '13px',
            fontWeight: '500',
            minWidth: '70px'
          }}>
            Mon statut:
          </span>
          <select
            value={personalStatus}
            onChange={(e) => setPersonalStatus(e.target.value as any)}
            style={{
              background: 'rgba(26, 32, 50, 0.8)',
              border: '1px solid rgba(79, 172, 254, 0.3)',
              borderRadius: '6px',
              color: '#ffffff',
              padding: '6px 10px',
              fontSize: '13px',
              cursor: 'pointer',
              minWidth: '100px'
            }}
          >
            <option value="online">🟢 En ligne</option>
            <option value="away">🟡 Absent</option>
            <option value="busy">🔴 Occupé</option>
          </select>
          <input
            type="text"
            value={customStatusText}
            onChange={(e) => setCustomStatusText(e.target.value)}
            placeholder="Message personnalisé..."
            style={{
              flex: 1,
              background: 'rgba(26, 32, 50, 0.8)',
              border: '1px solid rgba(79, 172, 254, 0.3)',
              borderRadius: '6px',
              color: '#ffffff',
              padding: '6px 10px',
              fontSize: '13px'
            }}
          />
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex" style={{ borderBottom: '1px solid rgba(79, 172, 254, 0.2)' }}>
        {['friends', 'requests', 'find'].map(tab => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab as any)}
            style={{
              flex: 1,
              padding: '14px 16px',
              fontSize: '14px',
              fontWeight: '500',
              background: activeTab === tab ? 'rgba(79, 172, 254, 0.15)' : 'transparent',
              color: activeTab === tab ? '#ffffff' : 'rgba(255, 255, 255, 0.7)',
              border: 'none',
              borderBottom: activeTab === tab ? '2px solid #4FACFE' : '2px solid transparent',
              cursor: 'pointer',
              transition: 'all 0.2s ease',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px'
            }}
            onMouseEnter={(e) => {
              if (activeTab !== tab) {
                e.currentTarget.style.background = 'rgba(79, 172, 254, 0.08)';
                e.currentTarget.style.color = '#ffffff';
              }
            }}
            onMouseLeave={(e) => {
              if (activeTab !== tab) {
                e.currentTarget.style.background = 'transparent';
                e.currentTarget.style.color = 'rgba(255, 255, 255, 0.7)';
              }
            }}
          >
            {tab === 'friends' && <>👥 Amis ({friends.length})</>}
            {tab === 'requests' && <>📨 Demandes ({friendRequests.length})</>}
            {tab === 'find' && <>🔍 Rechercher</>}
          </button>
        ))}
      </div>

      {/* Bouton Messages */}
      <div style={{ 
        padding: '16px 20px', 
        borderBottom: '1px solid rgba(79, 172, 254, 0.15)'
      }}>
        <button
          onClick={() => setShowMessages(true)}
          style={{
            width: '100%',
            padding: '12px 16px',
            background: 'linear-gradient(135deg, rgba(79, 172, 254, 0.2), rgba(79, 172, 254, 0.1))',
            border: '1px solid rgba(79, 172, 254, 0.4)',
            borderRadius: '8px',
            color: '#ffffff',
            fontSize: '14px',
            fontWeight: '500',
            cursor: 'pointer',
            transition: 'all 0.2s ease',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px'
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.background = 'linear-gradient(135deg, rgba(79, 172, 254, 0.3), rgba(79, 172, 254, 0.15))';
            e.currentTarget.style.transform = 'translateY(-1px)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.background = 'linear-gradient(135deg, rgba(79, 172, 254, 0.2), rgba(79, 172, 254, 0.1))';
            e.currentTarget.style.transform = 'translateY(0px)';
          }}
        >
          💬 Messages Privés
          {unreadMessages > 0 && (
            <span style={{
              background: '#ef4444',
              color: '#ffffff',
              fontSize: '11px',
              fontWeight: '600',
              padding: '2px 6px',
              borderRadius: '10px',
              minWidth: '18px',
              textAlign: 'center'
            }}>
              {unreadMessages}
            </span>
          )}
        </button>
      </div>

      {/* Content */}
      <div className="ui-panel-content" style={{ flex: 1, overflowY: 'auto', padding: '16px 20px' }}>
        {activeTab === 'friends' && (
          <div>
            {friends.length === 0 ? (
              <div className="text-center text-muted" style={{ marginTop: 'var(--space-10)' }}>
                Aucun ami pour le moment
              </div>
            ) : (
              friends.map(friend => (
                <div key={friend.id} className="card mb-3">
                  <div className="card-content flex items-center">
                    <div 
                      className="status-indicator"
                      style={{
                        width: '12px',
                        height: '12px',
                        borderRadius: '50%',
                        background: getStatusColor(friend.status),
                        marginRight: 'var(--space-3)'
                      }} 
                    />
                    
                    <div className="flex-1" style={{ marginRight: '16px' }}>
                      <div className="font-semibold">
                        {friend.username}
                      </div>
                      <div className="text-sm text-muted">
                        {friend.customStatus || friend.status}
                        {friend.currentRoom && (
                          <span className="text-primary">
                            {' • Dans: ' + friend.currentRoom}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex gap-2">
                      <button
                        onClick={() => {
                          setShowMessages(true);
                          // TODO: Sélectionner automatiquement cette conversation
                        }}
                        style={{
                          padding: '6px 10px',
                          background: 'rgba(79, 172, 254, 0.15)',
                          border: '1px solid rgba(79, 172, 254, 0.25)',
                          borderRadius: '5px',
                          color: 'rgba(255, 255, 255, 0.9)',
                          fontSize: '12px',
                          cursor: 'pointer',
                          transition: 'all 0.2s ease',
                          minWidth: '32px',
                          height: '28px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center'
                        }}
                        onMouseEnter={(e) => {
                          e.currentTarget.style.background = 'rgba(79, 172, 254, 0.25)';
                          e.currentTarget.style.color = '#ffffff';
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.style.background = 'rgba(79, 172, 254, 0.15)';
                          e.currentTarget.style.color = 'rgba(255, 255, 255, 0.9)';
                        }}
                      >
                        💬
                      </button>
                      {friend.status !== 'offline' && (
                        <button
                          onClick={() => inviteToRoom(friend.id)}
                          style={{
                            padding: '6px 12px',
                            background: 'rgba(79, 172, 254, 0.12)',
                            border: '1px solid rgba(79, 172, 254, 0.2)',
                            borderRadius: '5px',
                            color: 'rgba(255, 255, 255, 0.85)',
                            fontSize: '11px',
                            fontWeight: '500',
                            cursor: 'pointer',
                            transition: 'all 0.2s ease',
                            height: '28px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center'
                          }}
                          onMouseEnter={(e) => {
                            e.currentTarget.style.background = 'rgba(79, 172, 254, 0.2)';
                            e.currentTarget.style.color = '#ffffff';
                          }}
                          onMouseLeave={(e) => {
                            e.currentTarget.style.background = 'rgba(79, 172, 254, 0.12)';
                            e.currentTarget.style.color = 'rgba(255, 255, 255, 0.85)';
                          }}
                        >
                          Inviter
                        </button>
                      )}
                      <button
                        onClick={() => removeFriend(friend.username)}
                        style={{
                          padding: '6px 10px',
                          background: 'rgba(255, 255, 255, 0.08)',
                          border: '1px solid rgba(255, 255, 255, 0.15)',
                          borderRadius: '5px',
                          color: 'rgba(255, 255, 255, 0.7)',
                          fontSize: '11px',
                          fontWeight: '500',
                          cursor: 'pointer',
                          transition: 'all 0.2s ease',
                          height: '28px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center'
                        }}
                        onMouseEnter={(e) => {
                          e.currentTarget.style.background = 'rgba(239, 68, 68, 0.2)';
                          e.currentTarget.style.borderColor = 'rgba(239, 68, 68, 0.3)';
                          e.currentTarget.style.color = '#ffffff';
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.style.background = 'rgba(255, 255, 255, 0.08)';
                          e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.15)';
                          e.currentTarget.style.color = 'rgba(255, 255, 255, 0.7)';
                        }}
                      >
                        Suppr.
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {activeTab === 'requests' && (
          <div>
            {friendRequests.length === 0 ? (
              <div className="text-center text-muted" style={{ marginTop: 'var(--space-10)' }}>
                Aucune demande d'amitié
              </div>
            ) : (
              friendRequests.map(request => (
                <div key={request.id} className="card mb-3">
                  <div className="card-content">
                    <div className="font-semibold mb-2">
                      {request.fromUsername}
                    </div>
                    {request.message && (
                      <div className="text-sm text-muted mb-3">
                        "{request.message}"
                      </div>
                    )}
                    <div className="text-xs text-muted mb-3">
                      {request.timestamp.toLocaleString()}
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={() => acceptFriendRequest(request.id)}
                        style={{
                          padding: '6px 12px',
                          background: 'rgba(79, 172, 254, 0.15)',
                          border: '1px solid rgba(79, 172, 254, 0.25)',
                          borderRadius: '5px',
                          color: 'rgba(255, 255, 255, 0.9)',
                          fontSize: '11px',
                          fontWeight: '500',
                          cursor: 'pointer',
                          transition: 'all 0.2s ease',
                          height: '28px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center'
                        }}
                        onMouseEnter={(e) => {
                          e.currentTarget.style.background = 'rgba(79, 172, 254, 0.25)';
                          e.currentTarget.style.color = '#ffffff';
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.style.background = 'rgba(79, 172, 254, 0.15)';
                          e.currentTarget.style.color = 'rgba(255, 255, 255, 0.9)';
                        }}
                      >
                        Accepter
                      </button>
                      <button
                        onClick={() => rejectFriendRequest(request.id)}
                        style={{
                          padding: '6px 12px',
                          background: 'rgba(255, 255, 255, 0.08)',
                          border: '1px solid rgba(255, 255, 255, 0.15)',
                          borderRadius: '5px',
                          color: 'rgba(255, 255, 255, 0.7)',
                          fontSize: '11px',
                          fontWeight: '500',
                          cursor: 'pointer',
                          transition: 'all 0.2s ease',
                          height: '28px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center'
                        }}
                        onMouseEnter={(e) => {
                          e.currentTarget.style.background = 'rgba(255, 255, 255, 0.15)';
                          e.currentTarget.style.color = '#ffffff';
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.style.background = 'rgba(255, 255, 255, 0.08)';
                          e.currentTarget.style.color = 'rgba(255, 255, 255, 0.7)';
                        }}
                      >
                        Refuser
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {activeTab === 'find' && (
          <div>
            <div className="mb-4">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Rechercher des joueurs..."
                className="input-field w-full mb-3"
              />
              <button
                onClick={() => searchPlayers(searchQuery)}
                disabled={!searchQuery.trim() || isSearching}
                className={`btn-primary w-full ${(!searchQuery.trim() || isSearching) ? 'opacity-50 cursor-not-allowed' : ''}`}
              >
                {isSearching ? '🔍 Recherche...' : '🔍 Rechercher'}
              </button>
            </div>

            {searchResults.length > 0 && (
              <div>
                <h4 className="text-lg font-semibold mb-3">Résultats:</h4>
                {searchResults.map(player => (
                  <div
                    key={player.identity.toHexString()}
                    className="card mb-2"
                  >
                    <div className="card-content flex items-center justify-between">
                      <span className="font-medium" style={{ flex: 1, marginRight: '16px' }}>{player.username}</span>
                      <button
                        onClick={() => sendFriendRequest(player.username)}
                        style={{
                          padding: '6px 12px',
                          background: 'rgba(79, 172, 254, 0.15)',
                          border: '1px solid rgba(79, 172, 254, 0.25)',
                          borderRadius: '5px',
                          color: 'rgba(255, 255, 255, 0.9)',
                          fontSize: '11px',
                          fontWeight: '500',
                          cursor: 'pointer',
                          transition: 'all 0.2s ease',
                          height: '28px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center'
                        }}
                        onMouseEnter={(e) => {
                          e.currentTarget.style.background = 'rgba(79, 172, 254, 0.25)';
                          e.currentTarget.style.color = '#ffffff';
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.style.background = 'rgba(79, 172, 254, 0.15)';
                          e.currentTarget.style.color = 'rgba(255, 255, 255, 0.9)';
                        }}
                      >
                        Ajouter
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Système de messages privés */}
      <PrivateMessaging
        localPlayer={localPlayer}
        conn={conn}
        friendsList={friends}
        isVisible={showMessages}
        onClose={() => setShowMessages(false)}
        onUnreadCountChange={setUnreadMessages}
      />
    </div>
  );
};