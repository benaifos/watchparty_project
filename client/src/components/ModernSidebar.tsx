import React, { useState, useRef, useEffect } from 'react';
import './customization/ModernSidebar.css';

interface SidebarItem {
  id: string;
  icon: string;
  label: string;
  badge?: number;
  action: () => void;
  active?: boolean;
}

interface ModernSidebarProps {
  items: SidebarItem[];
  userName?: string;
  userStatus?: string;
  userAvatarUrl?: string;  // URL de l'avatar Discord
  className?: string;
  isOpen?: boolean;
  onToggle?: () => void;
}

export const ModernSidebar: React.FC<ModernSidebarProps> = ({
  items,
  userName = 'Utilisateur',
  userStatus = 'En ligne',
  userAvatarUrl,
  className = '',
  isOpen = false,
  onToggle
}) => {
  const [isExpanded, setIsExpanded] = useState(isOpen);
  const [isMobileOpen, setIsMobileOpen] = useState(isOpen);
  const sidebarRef = useRef<HTMLDivElement>(null);

  // Fermer le sidebar mobile en cliquant ailleurs
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (sidebarRef.current && !sidebarRef.current.contains(event.target as Node)) {
        setIsMobileOpen(false);
      }
    };

    if (isMobileOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [isMobileOpen]);

  // Auto-collapse sur mobile
  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth <= 1024) {
        setIsExpanded(false);
      }
    };

    window.addEventListener('resize', handleResize);
    handleResize(); // Check initial size

    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Fermer avec ESC
  useEffect(() => {
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closeSidebar();
      }
    };

    if (isExpanded || isMobileOpen) {
      document.addEventListener('keydown', handleEsc);
      return () => document.removeEventListener('keydown', handleEsc);
    }
  }, [isExpanded, isMobileOpen]);

  const toggleSidebar = () => {
    if (onToggle) {
      onToggle();
    } else {
      if (window.innerWidth <= 1024) {
        setIsMobileOpen(!isMobileOpen);
      } else {
        setIsExpanded(!isExpanded);
      }
    }
  };

  const closeSidebar = () => {
    if (onToggle) {
      onToggle();
    } else {
      setIsExpanded(false);
      setIsMobileOpen(false);
    }
  };

  const handleItemClick = (action: () => void) => {
    action();
    if (window.innerWidth <= 1024) {
      setIsMobileOpen(false);
    }
  };

  const getUserInitials = (name: string) => {
    return name.split(' ').map(part => part[0]).join('').toUpperCase().slice(0, 2);
  };

  return (
    <>
      {/* Overlay pour mobile */}
      <div 
        className={`sidebar-overlay ${isMobileOpen ? 'active' : ''}`}
        onClick={() => setIsMobileOpen(false)}
      />

      {/* Sidebar */}
      <div 
        ref={sidebarRef}
        className={`modern-sidebar ${(isExpanded || isOpen) ? 'expanded' : ''} ${(isMobileOpen || isOpen) ? 'mobile-open' : ''} ${className}`}
        data-no-pointer-lock="true"
      >
        {/* Header */}
        <div className="sidebar-header">
          <div className="sidebar-toggle-container">
            <button 
              className="sidebar-toggle"
              onClick={toggleSidebar}
              aria-label={(isExpanded || isOpen) ? 'Réduire le menu' : 'Étendre le menu'}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
                {(isExpanded || isOpen) ? (
                  <path d="M15.41 7.41L14 6L10 10L14 14L15.41 12.59L13.83 11H20V9H13.83L15.41 7.41Z" />
                ) : (
                  <path d="M3 18H21V16H3V18ZM3 13H21V11H3V13ZM3 6V8H21V6H3Z" />
                )}
              </svg>
            </button>
            <span className="sidebar-app-name">{(isExpanded || isOpen) ? 'WatchParty' : 'WP'}</span>
          </div>
          {(isExpanded || isOpen) && (
            <>
              <img 
                src="/logo.png" 
                alt="WatchParty Logo" 
                className="sidebar-logo"
              />
            </>
          )}
        </div>

        {/* Navigation */}
        <nav className="sidebar-nav">
          {items.map((item) => (
            <div key={item.id} className="sidebar-nav-item">
              <button
                className={`sidebar-nav-button ${item.active ? 'active' : ''}`}
                onClick={() => handleItemClick(item.action)}
                aria-label={item.label}
              >
                <div className="sidebar-nav-icon">
                  {item.icon}
                  {item.badge && item.badge > 0 && (
                    <span className="sidebar-badge">
                      {item.badge > 99 ? '99+' : item.badge}
                    </span>
                  )}
                </div>
                <span className="sidebar-nav-label">{item.label}</span>
              </button>
              {!isExpanded && (
                <div className="sidebar-tooltip">{item.label}</div>
              )}
            </div>
          ))}
        </nav>

        {/* Footer */}
        <div className="sidebar-footer">
          <div className="sidebar-user-info">
            <div className="sidebar-user-avatar">
              {userAvatarUrl ? (
                <img 
                  src={userAvatarUrl} 
                  alt={`Avatar de ${userName}`}
                  className="sidebar-avatar-image"
                  onError={(e) => {
                    // Fallback to initials if image fails to load
                    const target = e.target as HTMLImageElement;
                    target.style.display = 'none';
                    const parent = target.parentElement;
                    if (parent) {
                      parent.innerHTML = getUserInitials(userName);
                      parent.classList.add('fallback-initials');
                    }
                  }}
                />
              ) : (
                getUserInitials(userName)
              )}
            </div>
            <div className="sidebar-user-details">
              <div className="sidebar-user-name">{userName}</div>
              <div className="sidebar-user-status">{userStatus}</div>
            </div>
          </div>
        </div>
      </div>

    </>
  );
};

export default ModernSidebar;