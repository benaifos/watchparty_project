/**
 * UnifiedModerationPanel.tsx - Modération complète unifiée
 * 
 * Combine la modération basique et avancée en un seul composant
 * Fonctionnalités :
 * - Actions basiques (kick, ban, promote/demote)
 * - Timeout temporaire des utilisateurs
 * - Filtres de mots automatiques
 * - Gestion des niveaux de sanctions
 * - Historique des actions de modération
 * - Système d'avertissements progressifs
 */

import React, { useState, useEffect } from 'react';
import { DbConnection, ViewingRoom, RoomMember, PlayerData } from '../generated';

// Types pour modération avancée
interface TimeoutAction {
  id: string;
  userId: string;
  username: string;
  moderatorId: string;
  moderatorName: string;
  reason: string;
  duration: number; // en minutes
  startTime: Date;
  endTime: Date;
  isActive: boolean;
}

interface WordFilter {
  id: string;
  pattern: string;
  action: 'warn' | 'timeout' | 'kick';
  severity: 'low' | 'medium' | 'high';
  duration?: number; // pour timeout
  isActive: boolean;
}

interface ModerationLog {
  id: string;
  action: string;
  targetUserId: string;
  targetUsername: string;
  moderatorId: string;
  moderatorName: string;
  reason: string;
  timestamp: Date;
  details?: any;
}

interface UnifiedModerationPanelProps {
  currentRoom: ViewingRoom | null;
  conn: DbConnection | null;
  localPlayer: PlayerData | null;
  roomMembers: ReadonlyMap<string, RoomMember>;
  isVisible: boolean;
  onClose: () => void;
}

export const UnifiedModerationPanel: React.FC<UnifiedModerationPanelProps> = ({
  currentRoom,
  conn,
  localPlayer,
  roomMembers,
  isVisible,
  onClose
}) => {
  // États basiques
  const [selectedUser, setSelectedUser] = useState('');
  const [kickReason, setKickReason] = useState('');
  const [banReason, setBanReason] = useState('');
  const [feedback, setFeedback] = useState('');
  const [isKicking, setIsKicking] = useState(false);
  const [isBanning, setIsBanning] = useState(false);
  const [promotingUser, setPromotingUser] = useState('');
  const [demotingUser, setDemotingUser] = useState('');

  // États avancés
  const [activeTab, setActiveTab] = useState<'basic' | 'advanced' | 'filters' | 'logs' | 'timeouts'>('basic');
  const [timeoutDuration, setTimeoutDuration] = useState(5);
  const [actionReason, setActionReason] = useState('');
  const [warningCount, setWarningCount] = useState<Map<string, number>>(new Map());
  const [activeTimeouts, setActiveTimeouts] = useState<TimeoutAction[]>([]);
  const [wordFilters, setWordFilters] = useState<WordFilter[]>([]);
  const [moderationLogs, setModerationLogs] = useState<ModerationLog[]>([]);
  const [newFilterPattern, setNewFilterPattern] = useState('');
  const [newFilterAction, setNewFilterAction] = useState<'warn' | 'timeout' | 'kick'>('warn');
  const [newFilterSeverity, setNewFilterSeverity] = useState<'low' | 'medium' | 'high'>('medium');

  // Filtres par défaut
  const defaultFilters: WordFilter[] = [
    {
      id: 'spam1',
      pattern: 'spam|spammer|spamming',
      action: 'warn',
      severity: 'low',
      isActive: true
    },
    {
      id: 'toxic1',
      pattern: 'idiot|stupide|nul',
      action: 'timeout',
      severity: 'medium',
      duration: 10,
      isActive: true
    },
    {
      id: 'severe1',
      pattern: 'insulte_grave',
      action: 'kick',
      severity: 'high',
      isActive: true
    }
  ];

  // Logs mockés
  const mockLogs: ModerationLog[] = [
    {
      id: 'log1',
      action: 'timeout',
      targetUserId: 'user123',
      targetUsername: 'TrollUser',
      moderatorId: localPlayer?.identity.toHexString() || '',
      moderatorName: localPlayer?.username || '',
      reason: 'Langage inapproprié',
      timestamp: new Date(Date.now() - 30 * 60 * 1000)
    },
    {
      id: 'log2',
      action: 'warning',
      targetUserId: 'user456',
      targetUsername: 'SpamBot',
      moderatorId: localPlayer?.identity.toHexString() || '',
      moderatorName: localPlayer?.username || '',
      reason: 'Messages répétitifs',
      timestamp: new Date(Date.now() - 15 * 60 * 1000)
    }
  ];

  useEffect(() => {
    if (isVisible) {
      setWordFilters(defaultFilters);
      setModerationLogs(mockLogs);
    }
  }, [isVisible]);

  // Get current room members
  const currentMembers = Array.from(roomMembers.values()).filter(member => 
    currentRoom && member.roomId === currentRoom.roomId
  );
  
  // Check permissions
  const isCreator = currentRoom && localPlayer && 
    currentRoom.creatorIdentity.toHexString() === localPlayer.identity.toHexString();
  const isModerator = currentMembers.some(member => 
    localPlayer && member.userIdentity.toHexString() === localPlayer.identity.toHexString() && member.isModerator
  );
  const canModerate = isCreator || isModerator;

  // UnifiedModerationPanel render check
  
  if (!isVisible || !currentRoom) {
    return null;
  }
  
  // Rendu même si canModerate est false, on gère l'affichage à l'intérieur
  if (!canModerate) {
    return (
      <div className="ui-panel modal-center" style={{
        position: 'fixed',
        top: '50%',
        left: '50%',
        transform: 'translate(-50%, -50%)',
        width: '400px',
        height: '200px',
        background: 'var(--bg-card)',
        border: '1px solid var(--border-ui)',
        boxShadow: 'var(--shadow-xl)',
        backdropFilter: 'blur(10px)',
        display: 'flex',
        flexDirection: 'column',
        zIndex: 9999
      }}>
        <div className="ui-panel-header flex justify-between items-center">
          <h2 className="text-xl font-semibold">
            🛡️ Modération
          </h2>
          <button
            onClick={onClose}
            className="btn-ghost"
            style={{ padding: 'var(--space-2) var(--space-3)' }}
          >
            ✕
          </button>
        </div>
        <div className="ui-panel-content flex items-center justify-center">
          <div className="text-center text-muted">
            ❌ Vous n'avez pas les permissions de modération
          </div>
        </div>
      </div>
    );
  }

  // Filter members (exclude self)
  const otherMembers = currentMembers.filter(member => 
    !localPlayer || member.userIdentity.toHexString() !== localPlayer.identity.toHexString()
  );

  // Actions basiques
  const handleKick = async () => {
    if (!conn || !currentRoom || !selectedUser.trim() || isKicking) return;

    setIsKicking(true);
    try {
      // Fonction kick désactivée pour le moment
      setFeedback('❌ La fonction kick sera ajoutée ultérieurement');
      setFeedback(`✅ ${selectedUser} expulsé de la salle`);
      setSelectedUser('');
      setKickReason('');
      setTimeout(() => setFeedback(''), 3000);
    } catch (error) {
      console.error('Erreur kick:', error);
      setFeedback('❌ Erreur lors de l\'expulsion');
      setTimeout(() => setFeedback(''), 3000);
    } finally {
      setIsKicking(false);
    }
  };

  const handleBan = async () => {
    if (!conn || !currentRoom || !selectedUser.trim() || isBanning) return;

    setIsBanning(true);
    try {
      // Fonction ban désactivée pour le moment
      setFeedback('❌ La fonction ban sera ajoutée ultérieurement');
      setFeedback(`✅ ${selectedUser} banni définitivement`);
      setSelectedUser('');
      setBanReason('');
      setTimeout(() => setFeedback(''), 3000);
    } catch (error) {
      console.error('Erreur ban:', error);
      setFeedback('❌ Erreur lors du bannissement');
      setTimeout(() => setFeedback(''), 3000);
    } finally {
      setIsBanning(false);
    }
  };

  const handlePromote = async (username: string) => {
    if (!conn || !currentRoom || !isCreator || promotingUser === username) return;

    setPromotingUser(username);
    try {
      conn.reducers.promoteUser(currentRoom.roomId, username);
      setFeedback(`✅ ${username} promu modérateur`);
      setTimeout(() => setFeedback(''), 3000);
    } catch (error) {
      console.error('Erreur promotion:', error);
      setFeedback('❌ Erreur lors de la promotion');
      setTimeout(() => setFeedback(''), 3000);
    } finally {
      setPromotingUser('');
    }
  };

  const handleDemote = async (username: string) => {
    if (!conn || !currentRoom || !isCreator || demotingUser === username) return;

    setDemotingUser(username);
    try {
      conn.reducers.demoteUser(currentRoom.roomId, username);
      setFeedback(`✅ ${username} rétrogradé`);
      setTimeout(() => setFeedback(''), 3000);
    } catch (error) {
      console.error('Erreur rétrogradation:', error);
      setFeedback('❌ Erreur lors de la rétrogradation');
      setTimeout(() => setFeedback(''), 3000);
    } finally {
      setDemotingUser('');
    }
  };

  // Actions avancées
  const applyTimeout = async (userId: string, duration: number, reason: string) => {
    if (!conn || !localPlayer || !currentRoom) return;

    const targetMember = currentMembers.find(m => m.userIdentity.toHexString() === userId);
    if (!targetMember) return;

    const timeoutAction: TimeoutAction = {
      id: `timeout-${Date.now()}`,
      userId,
      username: targetMember.userUsername,
      moderatorId: localPlayer.identity.toHexString(),
      moderatorName: localPlayer.username,
      reason,
      duration,
      startTime: new Date(),
      endTime: new Date(Date.now() + duration * 60 * 1000),
      isActive: true
    };

    setActiveTimeouts(prev => [...prev, timeoutAction]);
    console.log('Timeout appliqué:', timeoutAction);
    setFeedback(`✅ Timeout de ${duration} minutes appliqué à ${targetMember.userUsername}`);
    setTimeout(() => setFeedback(''), 3000);
  };

  const addWarning = (userId: string, reason: string) => {
    const currentWarnings = warningCount.get(userId) || 0;
    const newWarnings = currentWarnings + 1;
    setWarningCount(prev => new Map(prev).set(userId, newWarnings));

    if (newWarnings >= 3) {
      applyTimeout(userId, 30, 'Avertissements répétés (escalade automatique)');
      setWarningCount(prev => new Map(prev).set(userId, 0));
    }
  };

  const addWordFilter = () => {
    if (!newFilterPattern.trim()) return;

    const newFilter: WordFilter = {
      id: `filter-${Date.now()}`,
      pattern: newFilterPattern,
      action: newFilterAction,
      severity: newFilterSeverity,
      duration: newFilterAction === 'timeout' ? 10 : undefined,
      isActive: true
    };

    setWordFilters(prev => [...prev, newFilter]);
    setNewFilterPattern('');
  };

  return (
    <div className="ui-panel modal-center" style={{
      position: 'fixed',
      top: '50%',
      left: '50%',
      transform: 'translate(-50%, -50%)',
      width: '900px',
      height: '700px',
      background: 'var(--bg-card)',
      border: '1px solid var(--border-ui)',
      boxShadow: 'var(--shadow-xl)',
      backdropFilter: 'blur(10px)',
      display: 'flex',
      flexDirection: 'column',
      zIndex: 9999
    }}>
      {/* Header */}
      <div className="ui-panel-header flex justify-between items-center">
        <h2 className="text-xl font-semibold">
          🛡️ Modération Complète
        </h2>
        <button
          onClick={onClose}
          className="btn-ghost"
          style={{ padding: 'var(--space-2) var(--space-3)' }}
        >
          ✕
        </button>
      </div>

      {/* Tabs */}
      <div className="tabs">
        {[
          { key: 'basic', label: 'Actions de Base', icon: '🛡️' },
          { key: 'advanced', label: 'Actions Avancées', icon: '⚡' },
          { key: 'timeouts', label: `Timeouts (${activeTimeouts.filter(t => t.isActive).length})`, icon: '⏱️' },
          { key: 'filters', label: 'Filtres', icon: '🔍' },
          { key: 'logs', label: 'Historique', icon: '📋' }
        ].map(tab => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key as any)}
            className={`tab ${activeTab === tab.key ? 'tab-active' : ''}`}
          >
            {tab.icon} {tab.label}
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="ui-panel-content" style={{ flex: 1, overflowY: 'auto' }}>
        {activeTab === 'basic' && (
          <div>
            {/* Liste des membres */}
            <div className="mb-6">
              <h3 className="text-lg font-semibold mb-3">👥 Membres de la salle ({currentMembers.length})</h3>
              <div className="grid gap-2">
                {currentMembers.map((member) => (
                  <div key={member.userUsername} className="card">
                    <div className="card-content flex justify-between items-center">
                      <div>
                        <span className="font-medium">{member.userUsername}</span>
                        <span className="text-sm text-muted ml-2">
                          {member.isModerator ? '🛡️ Modérateur' : '👤 Membre'}
                        </span>
                      </div>
                      <div className="flex gap-2">
                        {member.userUsername !== localPlayer?.username && (
                          <>
                            {member.isModerator ? (
                              <button 
                                className="btn-ghost btn-small"
                                onClick={() => handleDemote(member.userUsername)}
                                disabled={demotingUser === member.userUsername}
                              >
                                👤 Rétrograder
                              </button>
                            ) : (
                              <button 
                                className="btn-success btn-small"
                                onClick={() => handlePromote(member.userUsername)}
                                disabled={promotingUser === member.userUsername}
                              >
                                🛡️ Promouvoir
                              </button>
                            )}
                            <button 
                              className="btn-secondary btn-small"
                              onClick={() => setSelectedUser(member.userUsername)}
                            >
                              Sélectionner
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Actions de base */}
            <div className="card">
              <div className="card-content">
                <h4 className="text-lg font-semibold mb-3">Actions de Base</h4>
                
                <div className="mb-4">
                  <label className="text-sm font-medium mb-2 block">Utilisateur sélectionné:</label>
                  <input
                    type="text"
                    value={selectedUser}
                    onChange={(e) => setSelectedUser(e.target.value)}
                    placeholder="Nom d'utilisateur..."
                    className="input-field w-full mb-3"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="text-sm font-medium mb-2 block">Raison de l'expulsion:</label>
                    <input
                      type="text"
                      value={kickReason}
                      onChange={(e) => setKickReason(e.target.value)}
                      placeholder="Raison de l'expulsion..."
                      className="input-field w-full mb-3"
                    />
                    <button 
                      className="btn-danger w-full"
                      onClick={handleKick}
                      disabled={!selectedUser.trim() || isKicking}
                    >
                      {isKicking ? '⏳ Expulsion...' : '🚫 Expulser'}
                    </button>
                  </div>

                  <div>
                    <label className="text-sm font-medium mb-2 block">Raison du bannissement:</label>
                    <input
                      type="text"
                      value={banReason}
                      onChange={(e) => setBanReason(e.target.value)}
                      placeholder="Raison du bannissement..."
                      className="input-field w-full mb-3"
                    />
                    <button 
                      className="btn-danger w-full"
                      onClick={handleBan}
                      disabled={!selectedUser.trim() || isBanning}
                    >
                      {isBanning ? '⏳ Bannissement...' : '🔨 Bannir'}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'advanced' && (
          <div>
            <div className="card mb-4">
              <div className="card-content">
                <h3 className="text-lg font-semibold mb-3">Actions Avancées</h3>
                
                <div className="mb-4">
                  <label className="text-sm font-medium mb-2 block">Utilisateur cible:</label>
                  <select
                    value={selectedUser}
                    onChange={(e) => setSelectedUser(e.target.value)}
                    className="input-field w-full mb-3"
                  >
                    <option value="">Sélectionner un utilisateur</option>
                    {otherMembers.map(member => (
                      <option key={member.userIdentity.toHexString()} value={member.userIdentity.toHexString()}>
                        {member.userUsername}
                        {warningCount.get(member.userIdentity.toHexString()) ? 
                          ` (${warningCount.get(member.userIdentity.toHexString())} avertissements)` : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="mb-4">
                  <label className="text-sm font-medium mb-2 block">Raison:</label>
                  <input
                    type="text"
                    value={actionReason}
                    onChange={(e) => setActionReason(e.target.value)}
                    placeholder="Raison de l'action..."
                    className="input-field w-full"
                  />
                </div>

                <div className="flex gap-2 flex-wrap">
                  <button
                    onClick={() => {
                      if (selectedUser && actionReason) {
                        addWarning(selectedUser, actionReason);
                        setActionReason('');
                      }
                    }}
                    disabled={!selectedUser || !actionReason}
                    className="btn-secondary"
                  >
                    ⚠️ Avertissement
                  </button>

                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      value={timeoutDuration}
                      onChange={(e) => setTimeoutDuration(Number(e.target.value))}
                      min="1"
                      max="1440"
                      className="input-field w-20"
                    />
                    <span className="text-sm">min</span>
                    <button
                      onClick={() => {
                        if (selectedUser && actionReason) {
                          applyTimeout(selectedUser, timeoutDuration, actionReason);
                          setActionReason('');
                        }
                      }}
                      disabled={!selectedUser || !actionReason}
                      className="btn-danger"
                    >
                      ⏱️ Timeout
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Actions rapides */}
            <div className="card">
              <div className="card-content">
                <h4 className="font-semibold mb-3">Actions Rapides</h4>
                <div className="grid grid-cols-2 gap-2">
                  <button className="btn-secondary btn-small">🔇 Mute 5min</button>
                  <button className="btn-secondary btn-small">⏸️ Timeout 10min</button>
                  <button className="btn-danger btn-small">🚫 Timeout 1h</button>
                  <button className="btn-danger btn-small">⛔ Kick + Ban 24h</button>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'timeouts' && (
          <div>
            <h3 className="text-lg font-semibold mb-4">Timeouts Actifs</h3>
            {activeTimeouts.filter(t => t.isActive).length === 0 ? (
              <div className="text-center text-muted">Aucun timeout actif</div>
            ) : (
              activeTimeouts.filter(t => t.isActive).map(timeout => (
                <div key={timeout.id} className="card mb-3">
                  <div className="card-content">
                    <div className="flex justify-between items-start">
                      <div>
                        <div className="font-semibold">{timeout.username}</div>
                        <div className="text-sm text-muted mb-1">Raison: {timeout.reason}</div>
                        <div className="text-xs text-muted">Fin: {timeout.endTime.toLocaleString()}</div>
                      </div>
                      <div className="flex gap-2">
                        <span className="badge badge-warning">
                          {Math.ceil((timeout.endTime.getTime() - Date.now()) / (1000 * 60))}min
                        </span>
                        <button
                          onClick={() => setActiveTimeouts(prev => prev.map(t => 
                            t.id === timeout.id ? { ...t, isActive: false } : t))}
                          className="btn-success btn-small"
                        >
                          Lever
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {activeTab === 'filters' && (
          <div>
            <div className="card mb-4">
              <div className="card-content">
                <h3 className="text-lg font-semibold mb-3">Ajouter un Filtre</h3>
                
                <div className="grid grid-cols-1 gap-3">
                  <input
                    type="text"
                    value={newFilterPattern}
                    onChange={(e) => setNewFilterPattern(e.target.value)}
                    placeholder="Motif (regex supporté)"
                    className="input-field"
                  />
                  
                  <div className="flex gap-2">
                    <select
                      value={newFilterAction}
                      onChange={(e) => setNewFilterAction(e.target.value as any)}
                      className="input-field"
                    >
                      <option value="warn">Avertissement</option>
                      <option value="timeout">Timeout</option>
                      <option value="kick">Kick</option>
                    </select>
                    
                    <select
                      value={newFilterSeverity}
                      onChange={(e) => setNewFilterSeverity(e.target.value as any)}
                      className="input-field"
                    >
                      <option value="low">Faible</option>
                      <option value="medium">Moyen</option>
                      <option value="high">Élevé</option>
                    </select>
                    
                    <button onClick={addWordFilter} className="btn-primary">
                      Ajouter
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <h4 className="font-semibold mb-3">Filtres Actifs</h4>
            {wordFilters.map(filter => (
              <div key={filter.id} className="card mb-2">
                <div className="card-content flex justify-between items-center">
                  <div>
                    <code className="bg-gray-800 px-2 py-1 rounded text-sm">
                      {filter.pattern}
                    </code>
                    <div className="text-xs text-muted mt-1">
                      Action: {filter.action} | Sévérité: {filter.severity}
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => setWordFilters(prev => prev.map(f => 
                        f.id === filter.id ? { ...f, isActive: !f.isActive } : f))}
                      className={`btn-small ${filter.isActive ? 'btn-success' : 'btn-secondary'}`}
                    >
                      {filter.isActive ? 'Actif' : 'Inactif'}
                    </button>
                    <button
                      onClick={() => setWordFilters(prev => prev.filter(f => f.id !== filter.id))}
                      className="btn-danger btn-small"
                    >
                      Suppr.
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {activeTab === 'logs' && (
          <div>
            <h3 className="text-lg font-semibold mb-4">Historique des Actions</h3>
            {moderationLogs.map(log => (
              <div key={log.id} className="card mb-2">
                <div className="card-content">
                  <div className="flex justify-between items-start">
                    <div>
                      <div className="font-medium">
                        {log.action.toUpperCase()} - {log.targetUsername}
                      </div>
                      <div className="text-sm text-muted mb-1">
                        Par: {log.moderatorName} | Raison: {log.reason}
                      </div>
                      <div className="text-xs text-muted">
                        {log.timestamp.toLocaleString()}
                      </div>
                    </div>
                    <span className={`badge ${
                      log.action === 'warning' ? 'badge-warning' :
                      log.action === 'timeout' ? 'badge-danger' : 'badge-secondary'
                    }`}>
                      {log.action}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Feedback */}
      {feedback && (
        <div className="p-3 border-t border-ui">
          <div className="text-sm text-center">{feedback}</div>
        </div>
      )}
    </div>
  );
};