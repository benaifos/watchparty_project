/**
 * RoomSelector.tsx
 * 
 * Menu de sélection de salles moderne avec fonctionnalités avancées :
 * - Recherche et filtrage en temps réel
 * - Statistiques visuelles
 * - Tri par différents critères
 * - Actualisation automatique
 * - Interface utilisateur moderne
 * 
 * Props :
 * - conn: Connexion SpacetimeDB
 * - currentUser: Utilisateur actuel
 * - onRoomJoined: Callback appelé quand l'utilisateur rejoint une salle
 */

import React, { useState, useEffect, useRef, useMemo } from 'react';
import * as moduleBindings from '../generated';
import './RoomSelector.css';

// Type Aliases
type DbConnection = moduleBindings.DbConnection;
type ViewingRoom = moduleBindings.ViewingRoom;
type RoomMember = moduleBindings.RoomMember;

interface RoomSelectorProps {
  conn: DbConnection | null;
  currentUser: string | null;
  onRoomJoined: (roomId: bigint) => void;
}

type SortCriteria = 'recent' | 'popular' | 'name' | 'creator';

const RoomSelectorComponent: React.FC<RoomSelectorProps> = ({ conn, currentUser, onRoomJoined }) => {
  const [rooms, setRooms] = useState<ViewingRoom[]>([]);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [creatingRoom, setCreatingRoom] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [lastRefresh, setLastRefresh] = useState<Date>(new Date());

  // Nouvelles fonctionnalités

  const [sortCriteria, setSortCriteria] = useState<SortCriteria>('recent');

  // État du formulaire de création
  const [formData, setFormData] = useState({
    roomName: '',
    description: '',
    isPublic: true,
    maxViewers: 10,
    streamUrl: '',
    roomType: 'twitch'
  });



  // Tri des salles
  const filteredAndSortedRooms = useMemo(() => {
    let filtered = [...rooms];

    // Tri
    switch (sortCriteria) {
      case 'recent':
        filtered.sort((a, b) => Number(b.createdAt.__timestamp_micros_since_unix_epoch__) - Number(a.createdAt.__timestamp_micros_since_unix_epoch__));
        break;
      case 'popular':
        filtered.sort((a, b) => b.currentViewers - a.currentViewers);
        break;
      case 'name':
        filtered.sort((a, b) => a.roomName.localeCompare(b.roomName));
        break;
      case 'creator':
        filtered.sort((a, b) => a.creatorUsername.localeCompare(b.creatorUsername));
        break;
    }

    return filtered;
  }, [rooms, sortCriteria]);

  // Actualisation manuelle
  const handleRefresh = async () => {
    if (!conn || refreshing) return;
    
    setRefreshing(true);
    try {
      // Forcer le rechargement des données
      await loadRooms();
      setLastRefresh(new Date());
      // Actualisation terminée
    } catch (error) {
      console.error('Erreur lors de l\'actualisation:', error);
    } finally {
      setRefreshing(false);
    }
  };

  // Actualisation automatique toutes les 30 secondes
  useEffect(() => {
    if (!conn || !currentUser) return;
    
    const interval = setInterval(() => {
      if (!refreshing && !loading) {
        // Actualisation automatique
        loadRooms();
      }
    }, 30000); // 30 secondes

    return () => clearInterval(interval);
  }, [conn, currentUser, refreshing, loading]);

  // Rejoindre une salle
  const joinRoom = async (roomId: bigint) => {
    if (!conn) return;

    setLoading(true);
    try {
      await conn.reducers.joinViewingRoom(roomId);
      onRoomJoined(roomId);
    } catch (error) {
      console.error('Erreur rejoindre salle:', error);
    } finally {
      setLoading(false);
    }
  };

  // Refs pour éviter les re-registrations des callbacks
  const creatingRoomRef = useRef(creatingRoom);
  const currentUserRef = useRef(currentUser);

  // Mettre à jour les refs
  useEffect(() => {
    creatingRoomRef.current = creatingRoom;
  }, [creatingRoom]);

  useEffect(() => {
    currentUserRef.current = currentUser;
  }, [currentUser]);

  // Fonction de chargement des salles
  const loadRooms = async () => {
    if (!conn) return;
    
    const allRooms: ViewingRoom[] = [];
    const publicRooms: ViewingRoom[] = [];
    
    for (const room of conn.db.viewingRoom.iter()) {
      allRooms.push(room);
      if (room.isPublic) {
        publicRooms.push(room);
      }
    }
    
    // Salles chargées
    setRooms(publicRooms);
    return allRooms.length;
  };

  // Load rooms when user and connection are ready
  useEffect(() => {
    if (currentUser && conn) {
      // Utilisateur connecté, chargement des salles
      loadRooms();
    }
  }, [currentUser, conn]);

  // Charger les salles existantes et écouter les événements
  useEffect(() => {
    if (!conn) return;

    // Écouter l'événement de souscription prête
    const handleSubscriptionReady = () => {
      // Subscription ready
      loadRooms();
    };

    // Écouter les nouvelles salles
    const onRoomInsert = (_ctx: any, room: ViewingRoom) => {
      // Nouvelle salle détectée
      
      if (room.isPublic) {
        setRooms(prev => [room, ...prev]);
      }
      
      // Redirection automatique si on est en train de créer une salle
      if (creatingRoomRef.current && 
          currentUserRef.current && 
          room.creatorUsername === currentUserRef.current) {
        // Redirection automatique vers la nouvelle salle
        setCreatingRoom(false);
        onRoomJoined(room.roomId);
      } else {
        // Conditions de redirection non remplies
      }
    };

    const onRoomUpdate = (_ctx: any, oldRoom: ViewingRoom, newRoom: ViewingRoom) => {
      // Salle mise à jour
      if (newRoom.isPublic) {
        setRooms(prev => prev.map(room => 
          room.roomId === newRoom.roomId ? newRoom : room
        ));
      }
    };

    const onRoomDelete = (_ctx: any, room: ViewingRoom) => {
      // Salle supprimée
      setRooms(prev => prev.filter(r => r.roomId !== room.roomId));
    };

    // Enregistrer les callbacks
    window.addEventListener('spacetimedb-subscription-ready', handleSubscriptionReady);
    conn.db.viewingRoom.onInsert(onRoomInsert);
    conn.db.viewingRoom.onUpdate(onRoomUpdate);
    conn.db.viewingRoom.onDelete(onRoomDelete);

    // Chargement initial
    loadRooms();

    return () => {
      window.removeEventListener('spacetimedb-subscription-ready', handleSubscriptionReady);
    };
  }, [conn]);

  // Créer une salle
  const createRoom = async () => {
    if (!conn || !formData.roomName.trim()) return;

    setLoading(true);
    setCreatingRoom(true);
    
    try {
      // Création de la salle
      
      const result = await conn.reducers.createViewingRoom(
        formData.roomName.trim(),
        formData.description.trim(),
        formData.isPublic,
        formData.maxViewers,
        formData.streamUrl.trim(),
        formData.roomType
      );
      
      // Salle créée avec succès
      
      setFormData({
        roomName: '',
        description: '',
        isPublic: true,
        maxViewers: 10,
        streamUrl: '',
        roomType: 'twitch'
      });
      
      setShowCreateForm(false);
      
      // Timeout de sécurité pour la redirection
      setTimeout(() => {
        if (creatingRoom) {
          // Timeout de redirection automatique
          setCreatingRoom(false);
        }
      }, 5000);
      
    } catch (error) {
      console.error('Erreur création salle:', error);
      setCreatingRoom(false);
    } finally {
      setLoading(false);
    }
  };

  // Fonctions utilitaires
  const formatTime = (timestamp: any) => {
    const micros = timestamp.__timestamp_micros_since_unix_epoch__;
    const date = new Date(Number(micros) / 1000);
    return date.toLocaleString('fr-FR', { 
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit', 
      minute: '2-digit'
    });
  };

  const getRoomTypeEmoji = (roomType: string) => {
    switch (roomType.toLowerCase()) {
      case 'twitch': return '🎮';
      case 'youtube': return '📺';
      case 'custom': return '🔗';
      default: return '📹';
    }
  };

  const getSortLabel = (criteria: SortCriteria) => {
    switch (criteria) {
      case 'recent': return '📅 Récent';
      case 'popular': return '👥 Populaire';
      case 'name': return '🔤 Nom';
      case 'creator': return '👤 Créateur';
    }
  };

  return (
    <div className="room-selector">
      <div className="room-selector-container">
        <div className="room-selector-header">
          <h1>🏠 Sélection de Salle</h1>
          <p>Choisissez une salle ou créez la vôtre pour regarder des streams ensemble !</p>
          {currentUser ? (
            <p className="welcome">Bienvenue, <strong>{currentUser}</strong> !</p>
          ) : (
            <p className="connection-status">⏳ Finalisation de la connexion...</p>
          )}
        </div>

        {/* Actions */}
        <div className="room-actions">
          <button 
            className="create-room-btn"
            onClick={() => setShowCreateForm(!showCreateForm)}
            disabled={loading || !currentUser}
            title={!currentUser ? 'Veuillez patienter que votre connexion soit établie...' : ''}
          >
            {!currentUser ? '⏳ Connexion...' : (showCreateForm ? '❌ Annuler' : '➕ Créer une Salle')}
          </button>
          
          <button 
            className="refresh-btn"
            onClick={handleRefresh}
            disabled={refreshing || loading || !currentUser}
            title={`Dernière actualisation: ${lastRefresh.toLocaleTimeString()}`}
          >
            {refreshing ? '🔄 Actualisation...' : '🔄 Actualiser'}
          </button>
        </div>

        {/* Formulaire de création */}
        {showCreateForm && (
          <div className="create-room-form">
            <h3>Créer une Nouvelle Salle</h3>
            <div className="form-group">
              <label>Nom de la salle *</label>
              <input
                type="text"
                value={formData.roomName}
                onChange={(e) => setFormData({...formData, roomName: e.target.value})}
                className="input-field"
                placeholder="Ex: Ma Super Salle"
                maxLength={100}
              />
            </div>
            
            <div className="form-group">
              <label>Description</label>
              <textarea
                value={formData.description}
                onChange={(e) => setFormData({...formData, description: e.target.value})}
                placeholder="Description de votre salle..."
                rows={3}
                maxLength={500}
              />
            </div>

            <div className="form-row">
              <div className="form-group">
                <label>Type de stream</label>
                <select
                  value={formData.roomType}
                  onChange={(e) => setFormData({...formData, roomType: e.target.value})}
                >
                  <option value="twitch">🎮 Twitch</option>
                  <option value="youtube">📺 YouTube</option>
                  <option value="custom">🔗 Personnalisé</option>
                </select>
              </div>

              <div className="form-group">
                <label>Viewers max</label>
                <input
                  type="number"
                  value={formData.maxViewers}
                  onChange={(e) => setFormData({...formData, maxViewers: Math.max(1, Math.min(100, parseInt(e.target.value) || 10))})}
                  className="input-field"
                  min={1}
                  max={100}
                />
              </div>
            </div>

            <div className="form-group">
              <label>URL du stream</label>
              <input
                type="url"
                value={formData.streamUrl}
                onChange={(e) => setFormData({...formData, streamUrl: e.target.value})}
                className="input-field"
                placeholder="https://twitch.tv/username ou URL YouTube..."
              />
            </div>

            <div className="form-group">
              <label>
                <input
                  type="checkbox"
                  checked={formData.isPublic}
                  onChange={(e) => setFormData({...formData, isPublic: e.target.checked})}
                />
                Salle publique (visible par tous)
              </label>
            </div>

            <div className="form-actions">
              <button 
                onClick={createRoom}
                disabled={loading || !formData.roomName.trim() || !currentUser}
                className="create-btn"
              >
                {!currentUser ? '⏳ Connexion...' : (loading ? (creatingRoom ? '🎯 Création et redirection...' : '⏳ Création...') : '�� Créer la Salle')}
              </button>
            </div>
          </div>
        )}

        {/* Liste des salles */}
        <div className="rooms-list">
          <div className="rooms-list-header">
            <h3>
              📋 Salles Disponibles ({filteredAndSortedRooms.length})
            </h3>
            
            <div className="sort-controls">
              <span style={{ color: 'rgba(255,255,255,0.8)', fontSize: '0.9rem' }}>Trier par:</span>
              {(['recent', 'popular', 'name', 'creator'] as SortCriteria[]).map(criteria => (
                <button
                  key={criteria}
                  className={`sort-btn ${sortCriteria === criteria ? 'active' : ''}`}
                  onClick={() => setSortCriteria(criteria)}
                >
                  {getSortLabel(criteria)}
                </button>
              ))}
            </div>
          </div>
          
          {filteredAndSortedRooms.length === 0 ? (
            <div className="no-rooms">
              <p>🏷️ Aucune salle disponible pour le moment.</p>
              <p>Soyez le premier à créer une salle !</p>
            </div>
          ) : (
            <div className="rooms-grid">
              {filteredAndSortedRooms.map((room) => (
                <div key={room.roomId} className="room-card">
                  <div className="status-indicator" title={room.currentViewers > 0 ? 'Salle active' : 'Salle inactive'} />
                  
                  <div className="room-header">
                    <div className="room-title">
                      <span className="room-type">{getRoomTypeEmoji(room.roomType)}</span>
                      <h4>{room.roomName}</h4>
                    </div>
                    <div className={`room-viewers ${room.currentViewers >= room.maxViewers ? 'full' : ''}`}>
                      👥 {room.currentViewers}/{room.maxViewers}
                    </div>
                  </div>

                  {room.description && (
                    <p className="room-description">{room.description}</p>
                  )}

                  <div className="room-details">
                    <div className="room-creator">
                      👤 Par <strong>{room.creatorUsername}</strong>
                    </div>
                    <div className="room-time">
                      🕒 {formatTime(room.createdAt)}
                    </div>
                  </div>

                  {room.streamUrl && (
                    <div className="room-stream">
                      🔗 <a href={room.streamUrl} target="_blank" rel="noopener noreferrer">
                        Voir le stream
                      </a>
                    </div>
                  )}

                  <button
                    onClick={() => joinRoom(room.roomId)}
                    disabled={loading || room.currentViewers >= room.maxViewers}
                    className={room.currentViewers >= room.maxViewers ? 'join-btn full' : 'join-btn'}
                  >
                    {room.currentViewers >= room.maxViewers ? '🚫 Pleine' : '🚪 Rejoindre'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

// Memoize component to prevent unnecessary re-renders
export const RoomSelector = React.memo(RoomSelectorComponent); 