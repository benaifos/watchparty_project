import React, { useState, useEffect } from 'react';
import * as moduleBindings from '../generated';
import './AdminDashboard.css';

interface AdminDashboardProps {
  conn: moduleBindings.DbConnection | null;
  localPlayer: moduleBindings.PlayerData | null;
  isVisible: boolean;
  onClose: () => void;
}

interface DashboardStats {
  totalPlayers: number;
  activeRooms: number;
  totalMessages: number;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  conn,
  localPlayer,
  isVisible,
  onClose
}) => {
  const [stats, setStats] = useState<DashboardStats>({
    totalPlayers: 0,
    activeRooms: 0,
    totalMessages: 0
  });

  useEffect(() => {
    if (!conn || !isVisible) return;

    const updateStats = () => {
      // Calculate basic statistics
      const totalPlayers = Array.from(conn.db.player.iter()).length;
      const activeRooms = Array.from(conn.db.viewingRoom.iter()).length;
      const totalMessages = Array.from(conn.db.chatMessage.iter()).length;

      setStats({
        totalPlayers,
        activeRooms,
        totalMessages
      });
    };

    updateStats();
    
    // Update stats every 30 seconds
    const interval = setInterval(updateStats, 30000);
    
    return () => clearInterval(interval);
  }, [conn, isVisible]);

  if (!isVisible) return null;

  return (
    <div className="admin-dashboard-overlay">
      <div className="admin-dashboard">
        <div className="dashboard-header">
          <h2>🛠️ Dashboard Administrateur</h2>
          <button className="close-btn" onClick={onClose} type="button">
            ×
          </button>
        </div>

        <div className="dashboard-content">
          {/* Statistics Overview */}
          <div className="stats-section">
            <h3>📊 Statistiques Générales</h3>
            <div className="stats-grid">
              <div className="stat-card">
                <div className="stat-value">{stats.totalPlayers}</div>
                <div className="stat-label">Joueurs Total</div>
              </div>
              <div className="stat-card">
                <div className="stat-value">{stats.activeRooms}</div>
                <div className="stat-label">Salles Actives</div>
              </div>
              <div className="stat-card">
                <div className="stat-value">{stats.totalMessages}</div>
                <div className="stat-label">Messages Total</div>
              </div>
            </div>
          </div>

          <div className="info-section">
            <p>Dashboard administrateur simplifié. Les fonctionnalités de modération avancées seront ajoutées ultérieurement.</p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AdminDashboard;