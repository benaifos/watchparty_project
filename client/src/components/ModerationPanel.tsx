import React from 'react';
import type { DbConnection } from '../generated';
import type { ViewingRoom, RoomMember } from '../generated';
import './ModerationPanel.css';

interface ModerationPanelProps {
  currentRoom: ViewingRoom | null;
  conn: DbConnection | null;
  localPlayer: any;
  roomMembers: ReadonlyMap<string, RoomMember>;
  isVisible: boolean;
  onClose: () => void;
}

export const ModerationPanel: React.FC<ModerationPanelProps> = ({ 
  currentRoom, 
  conn, 
  localPlayer,
  roomMembers,
  isVisible,
  onClose
}) => {
  // Get current room members - convert to array for easier handling
  const currentMembers = Array.from(roomMembers.values()).filter(member => 
    currentRoom && member.roomId === currentRoom.roomId
  );
  
  // Check if current user is moderator or creator
  const isCreator = currentRoom && localPlayer && currentRoom.creatorIdentity.toHexString() === localPlayer.identity.toHexString();
  const isModerator = currentMembers.some(member => 
    localPlayer && member.userIdentity.toHexString() === localPlayer.identity.toHexString() && member.isModerator
  );
  const canModerate = isCreator || isModerator;

  if (!isVisible || !currentRoom || !canModerate) {
    return null;
  }

  // Filter members (exclude self)
  const otherMembers = currentMembers.filter(member => 
    !localPlayer || member.userIdentity.toHexString() !== localPlayer.identity.toHexString()
  );

  const handlePromote = async (username: string) => {
    if (!conn || !currentRoom || !isCreator) return;

    try {
      await conn.reducers.promoteUser(BigInt(currentRoom.roomId), username);
    } catch (error) {
      console.error('Erreur promotion:', error);
    }
  };

  const handleDemote = async (username: string) => {
    if (!conn || !currentRoom || !isCreator) return;

    try {
      await conn.reducers.demoteUser(BigInt(currentRoom.roomId), username);
    } catch (error) {
      console.error('Erreur rétrogradation:', error);
    }
  };

  return (
    <div className="moderation-panel-overlay">
      <div className="moderation-panel">
        <div className="panel-header">
          <h3>🛡️ Modération</h3>
          <button className="close-btn" onClick={onClose}>×</button>
        </div>

        <div className="panel-content">
          <div className="info-section">
            <p>🔧 Panneau de modération simplifié</p>
            <p>Seules les fonctions de promotion/rétrogradation sont disponibles.</p>
          </div>

          <div className="members-section">
            <h4>👥 Membres de la salle ({otherMembers.length})</h4>
            
            <div className="members-list">
              {otherMembers.length === 0 ? (
                <div className="empty-state">Aucun autre membre dans la salle</div>
              ) : (
                otherMembers.map((member) => {
                  const username = `Joueur-${member.userIdentity.toHexString().slice(0, 8)}`;
                  
                  return (
                    <div key={member.memberId} className="member-item">
                      <div className="member-info">
                        <span className="member-name">{username}</span>
                        {member.isModerator && <span className="mod-badge">👑 Mod</span>}
                      </div>
                      
                      {isCreator && (
                        <div className="member-actions">
                          {!member.isModerator ? (
                            <button 
                              className="btn btn-promote"
                              onClick={() => handlePromote(username)}
                            >
                              👑 Promouvoir
                            </button>
                          ) : (
                            <button 
                              className="btn btn-demote"
                              onClick={() => handleDemote(username)}
                            >
                              👤 Rétrograder
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ModerationPanel;