/**
 * AdvancedModeration.tsx - Modération avancée avec timeout et filtres
 * 
 * Fonctionnalités :
 * - Timeout temporaire des utilisateurs
 * - Filtres de mots automatiques
 * - Gestion des niveaux de sanctions
 * - Historique des actions de modération
 * - Système d'avertissements progressifs
 */

import React, { useState, useEffect } from 'react';
import { DbConnection, ViewingRoom, RoomMember, PlayerData } from '../generated';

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

interface AdvancedModerationProps {
  currentRoom: ViewingRoom | null;
  conn: DbConnection | null;
  localPlayer: PlayerData | null;
  roomMembers: ReadonlyMap<string, RoomMember>;
  isVisible: boolean;
  onClose: () => void;
}

export const AdvancedModeration: React.FC<AdvancedModerationProps> = ({
  currentRoom,
  conn,
  localPlayer,
  roomMembers,
  isVisible,
  onClose
}) => {
  const [activeTab, setActiveTab] = useState<'actions' | 'filters' | 'logs' | 'timeouts'>('actions');
  const [selectedUser, setSelectedUser] = useState('');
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

  // Vérifier les permissions
  const currentMembers = Array.from(roomMembers.values()).filter(member => 
    currentRoom && member.roomId === currentRoom.roomId
  );
  
  const isCreator = currentRoom && localPlayer && 
    currentRoom.creatorIdentity.toHexString() === localPlayer.identity.toHexString();
  const isModerator = currentMembers.some(member => 
    localPlayer && member.userIdentity.toHexString() === localPlayer.identity.toHexString() && member.isModerator
  );
  const canModerate = isCreator || isModerator;

  // Appliquer un timeout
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

    // Log de l'action
    const log: ModerationLog = {
      id: `log-${Date.now()}`,
      action: 'timeout',
      targetUserId: userId,
      targetUsername: targetMember.userUsername,
      moderatorId: localPlayer.identity.toHexString(),
      moderatorName: localPlayer.username,
      reason,
      timestamp: new Date(),
      details: { duration }
    };

    setModerationLogs(prev => [log, ...prev]);

    // Dans une vraie implémentation, appeler SpacetimeDB
    console.log('Timeout appliqué:', timeoutAction);
    alert(`Timeout de ${duration} minutes appliqué à ${targetMember.userUsername}`);
  };

  // Supprimer un timeout
  const removeTimeout = (timeoutId: string) => {
    setActiveTimeouts(prev => prev.map(t => 
      t.id === timeoutId ? { ...t, isActive: false } : t
    ));
  };

  // Ajouter un avertissement
  const addWarning = (userId: string, reason: string) => {
    const currentWarnings = warningCount.get(userId) || 0;
    const newWarnings = currentWarnings + 1;
    setWarningCount(prev => new Map(prev).set(userId, newWarnings));

    const targetMember = currentMembers.find(m => m.userIdentity.toHexString() === userId);
    if (targetMember) {
      const log: ModerationLog = {
        id: `log-${Date.now()}`,
        action: 'warning',
        targetUserId: userId,
        targetUsername: targetMember.userUsername,
        moderatorId: localPlayer?.identity.toHexString() || '',
        moderatorName: localPlayer?.username || '',
        reason,
        timestamp: new Date(),
        details: { warningCount: newWarnings }
      };

      setModerationLogs(prev => [log, ...prev]);

      // Escalade automatique après 3 avertissements
      if (newWarnings >= 3) {
        applyTimeout(userId, 30, 'Avertissements répétés (escalade automatique)');
        setWarningCount(prev => new Map(prev).set(userId, 0)); // Reset
      }
    }
  };

  // Ajouter un nouveau filtre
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

  // Toggle filtre
  const toggleFilter = (filterId: string) => {
    setWordFilters(prev => prev.map(f => 
      f.id === filterId ? { ...f, isActive: !f.isActive } : f
    ));
  };

  if (!isVisible || !currentRoom || !canModerate) {
    return null;
  }

  const otherMembers = currentMembers.filter(member => 
    !localPlayer || member.userIdentity.toHexString() !== localPlayer.identity.toHexString()
  );

  return (
    <div className="ui-panel modal-center" style={{
      width: '800px',
      height: '700px',
      background: 'var(--bg-card)',
      border: '1px solid var(--border-ui)',
      boxShadow: 'var(--shadow-xl)',
      backdropFilter: 'blur(10px)',
      display: 'flex',
      flexDirection: 'column'
    }}>
      {/* Header */}
      <div className="ui-panel-header flex justify-between items-center">
        <h2 className="text-xl font-semibold">
          🛡️ Modération Avancée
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
          { key: 'actions', label: 'Actions', icon: '⚡' },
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
        {activeTab === 'actions' && (
          <div>
            <div className="card mb-4">
              <div className="card-content">
                <h3 className="text-lg font-semibold mb-3">Actions de Modération</h3>
                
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
                          ` (${warningCount.get(member.userIdentity.toHexString())} avertissements)` : ''
                        }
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
                        <div className="text-sm text-muted mb-1">
                          Raison: {timeout.reason}
                        </div>
                        <div className="text-xs text-muted">
                          Fin: {timeout.endTime.toLocaleString()}
                        </div>
                      </div>
                      <div className="flex gap-2">
                        <span className="badge badge-warning">
                          {Math.ceil((timeout.endTime.getTime() - Date.now()) / (1000 * 60))}min
                        </span>
                        <button
                          onClick={() => removeTimeout(timeout.id)}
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
                    
                    <button
                      onClick={addWordFilter}
                      className="btn-primary"
                    >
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
                      onClick={() => toggleFilter(filter.id)}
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
    </div>
  );
};