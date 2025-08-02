/**
 * PrivateMessaging.tsx - Système de messages privés
 * 
 * Fonctionnalités :
 * - Chat privé 1-to-1 avec les amis
 * - Notifications de nouveaux messages
 * - Historique des conversations
 * - Indicateurs de lecture
 * - Invitations à rejoindre des salles
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { DbConnection, PlayerData } from '../generated';

interface Message {
  id: string;
  fromUserId: string;
  fromUsername: string;
  toUserId: string;
  content: string;
  timestamp: Date;
  isRead: boolean;
  type: 'text' | 'room-invite' | 'system';
  roomInvite?: {
    roomId: string;
    roomName: string;
  };
}

interface Conversation {
  userId: string;
  username: string;
  lastMessage?: Message;
  unreadCount: number;
  isOnline: boolean;
}

interface PrivateMessagingProps {
  localPlayer: PlayerData | null;
  conn: DbConnection | null;
  friendsList: Array<{ id: string; username: string; status: string }>;
  isVisible: boolean;
  onClose: () => void;
  onUnreadCountChange?: (count: number) => void;
}

export const PrivateMessaging: React.FC<PrivateMessagingProps> = ({
  localPlayer,
  conn,
  friendsList,
  isVisible,
  onClose,
  onUnreadCountChange
}) => {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedConversation, setSelectedConversation] = useState<string | null>(null);
  const [messages, setMessages] = useState<Map<string, Message[]>>(new Map());
  const [newMessage, setNewMessage] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const typingTimeoutRef = useRef<number | null>(null);

  // Messages mockés pour la démonstration
  const mockMessages: Message[] = [
    {
      id: 'msg1',
      fromUserId: 'friend1',
      fromUsername: 'Alice',
      toUserId: localPlayer?.identity.toHexString() || '',
      content: 'Salut ! Tu viens regarder le stream ?',
      timestamp: new Date(Date.now() - 30 * 60 * 1000),
      isRead: true,
      type: 'text'
    },
    {
      id: 'msg2',
      fromUserId: localPlayer?.identity.toHexString() || '',
      fromUsername: localPlayer?.username || '',
      toUserId: 'friend1',
      content: 'Oui j\'arrive !',
      timestamp: new Date(Date.now() - 25 * 60 * 1000),
      isRead: true,
      type: 'text'
    },
    {
      id: 'msg3',
      fromUserId: 'friend1',
      fromUsername: 'Alice',
      toUserId: localPlayer?.identity.toHexString() || '',
      content: 'room-invite',
      timestamp: new Date(Date.now() - 20 * 60 * 1000),
      isRead: false,
      type: 'room-invite',
      roomInvite: {
        roomId: 'room123',
        roomName: 'Cinema 1 - Film du soir'
      }
    }
  ];

  // Initialiser les conversations
  useEffect(() => {
    if (!friendsList || !localPlayer) return;

    const convos: Conversation[] = friendsList.map(friend => {
      const friendMessages = mockMessages.filter(
        m => m.fromUserId === friend.id || m.toUserId === friend.id
      );
      
      const unreadCount = friendMessages.filter(
        m => m.toUserId === localPlayer.identity.toHexString() && !m.isRead
      ).length;

      return {
        userId: friend.id,
        username: friend.username,
        lastMessage: friendMessages[friendMessages.length - 1],
        unreadCount,
        isOnline: friend.status === 'online' || friend.status === 'in_game'
      };
    });

    setConversations(convos);

    // Initialiser les messages
    const messageMap = new Map<string, Message[]>();
    friendsList.forEach(friend => {
      const friendMessages = mockMessages.filter(
        m => m.fromUserId === friend.id || m.toUserId === friend.id
      );
      if (friendMessages.length > 0) {
        messageMap.set(friend.id, friendMessages);
      }
    });
    setMessages(messageMap);

    // Calculer le nombre total de messages non lus
    const totalUnread = convos.reduce((sum, c) => sum + c.unreadCount, 0);
    if (onUnreadCountChange) {
      onUnreadCountChange(totalUnread);
    }
  }, [friendsList, localPlayer, onUnreadCountChange]);

  // Scroll automatique vers le bas
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, selectedConversation]);

  // Envoyer un message
  const sendMessage = async () => {
    if (!newMessage.trim() || !selectedConversation || !localPlayer) return;

    const message: Message = {
      id: `msg-${Date.now()}`,
      fromUserId: localPlayer.identity.toHexString(),
      fromUsername: localPlayer.username,
      toUserId: selectedConversation,
      content: newMessage,
      timestamp: new Date(),
      isRead: false,
      type: 'text'
    };

    // Ajouter le message localement
    setMessages(prev => {
      const convoMessages = prev.get(selectedConversation) || [];
      return new Map(prev).set(selectedConversation, [...convoMessages, message]);
    });

    // Mettre à jour la conversation
    setConversations(prev => prev.map(c => {
      if (c.userId === selectedConversation) {
        return { ...c, lastMessage: message };
      }
      return c;
    }));

    setNewMessage('');
    
    // Dans une vraie implémentation, envoyer via SpacetimeDB
    console.log('Message envoyé:', message);
  };

  // Marquer les messages comme lus
  const markAsRead = useCallback((userId: string) => {
    setMessages(prev => {
      const convoMessages = prev.get(userId);
      if (!convoMessages) return prev;

      const updatedMessages = convoMessages.map(m => {
        if (m.toUserId === localPlayer?.identity.toHexString() && !m.isRead) {
          return { ...m, isRead: true };
        }
        return m;
      });

      return new Map(prev).set(userId, updatedMessages);
    });

    setConversations(prev => prev.map(c => {
      if (c.userId === userId) {
        return { ...c, unreadCount: 0 };
      }
      return c;
    }));
  }, [localPlayer]);

  // Sélectionner une conversation
  const selectConversation = (userId: string) => {
    setSelectedConversation(userId);
    markAsRead(userId);
  };

  // Accepter une invitation de salle
  const acceptRoomInvite = async (roomId: string) => {
    if (!conn) return;
    
    // Simulation - dans une vraie implémentation, rejoindre la salle
    console.log(`Rejoindre la salle: ${roomId}`);
    alert('Invitation acceptée ! Redirection vers la salle...');
  };

  // Gérer l'indicateur de frappe
  const handleTyping = () => {
    setIsTyping(true);
    
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }
    
    typingTimeoutRef.current = setTimeout(() => {
      setIsTyping(false);
    }, 1000);
  };

  if (!isVisible) return null;

  const selectedConvo = conversations.find(c => c.userId === selectedConversation);
  const selectedMessages = selectedConversation ? messages.get(selectedConversation) || [] : [];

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
          💬 Messages Privés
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

      <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>
        {/* Liste des conversations */}
        <div style={{
          width: '200px',
          borderRight: '1px solid rgba(79, 172, 254, 0.2)',
          overflowY: 'auto',
          background: 'rgba(0, 0, 0, 0.3)'
        }}>
          {conversations.length === 0 ? (
            <div className="text-center text-muted p-4">
              Aucune conversation
            </div>
          ) : (
            conversations.map(convo => (
              <div
                key={convo.userId}
                onClick={() => selectConversation(convo.userId)}
                className={`cursor-pointer p-3 border-b border-ui hover:bg-white/5 ${
                  selectedConversation === convo.userId ? 'bg-white/10' : ''
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <div className="flex items-center gap-2">
                    <div 
                      className="status-indicator"
                      style={{
                        width: '8px',
                        height: '8px',
                        borderRadius: '50%',
                        background: convo.isOnline ? 'var(--success)' : 'var(--gray-600)'
                      }}
                    />
                    <span className="font-medium">{convo.username}</span>
                  </div>
                  {convo.unreadCount > 0 && (
                    <span className="badge badge-primary text-xs">
                      {convo.unreadCount}
                    </span>
                  )}
                </div>
                {convo.lastMessage && (
                  <div className="text-xs text-muted truncate">
                    {convo.lastMessage.type === 'room-invite' 
                      ? '📨 Invitation de salle'
                      : convo.lastMessage.content
                    }
                  </div>
                )}
              </div>
            ))
          )}
        </div>

        {/* Zone de conversation */}
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
          {selectedConversation ? (
            <>
              {/* En-tête de conversation */}
              <div className="p-3 border-b border-ui bg-black/20">
                <div className="font-semibold">{selectedConvo?.username}</div>
                <div className="text-xs text-muted">
                  {selectedConvo?.isOnline ? '🟢 En ligne' : '⚫ Hors ligne'}
                </div>
              </div>

              {/* Messages */}
              <div className="flex-1 p-4 overflow-y-auto">
                {selectedMessages.map(msg => (
                  <div
                    key={msg.id}
                    className={`mb-3 ${
                      msg.fromUserId === localPlayer?.identity.toHexString() 
                        ? 'text-right' 
                        : 'text-left'
                    }`}
                  >
                    {msg.type === 'room-invite' ? (
                      <div className="card inline-block max-w-xs text-left">
                        <div className="card-content">
                          <div className="text-sm mb-2">📨 Invitation à rejoindre :</div>
                          <div className="font-semibold mb-2">{msg.roomInvite?.roomName}</div>
                          <button
                            onClick={() => acceptRoomInvite(msg.roomInvite?.roomId || '')}
                            className="btn-primary btn-small w-full"
                          >
                            Rejoindre
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div
                        className={`inline-block max-w-xs p-3 rounded-lg ${
                          msg.fromUserId === localPlayer?.identity.toHexString()
                            ? 'bg-primary text-white'
                            : 'bg-gray-800'
                        }`}
                      >
                        <div className="text-sm">{msg.content}</div>
                        <div className="text-xs opacity-70 mt-1">
                          {msg.timestamp.toLocaleTimeString()}
                        </div>
                      </div>
                    )}
                  </div>
                ))}
                <div ref={messagesEndRef} />
              </div>

              {/* Zone de saisie */}
              <div className="p-3 border-t border-ui">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newMessage}
                    onChange={(e) => {
                      setNewMessage(e.target.value);
                      handleTyping();
                    }}
                    onKeyPress={(e) => e.key === 'Enter' && sendMessage()}
                    placeholder="Tapez votre message..."
                    className="input-field flex-1"
                  />
                  <button
                    onClick={sendMessage}
                    disabled={!newMessage.trim()}
                    className="btn-primary"
                  >
                    Envoyer
                  </button>
                </div>
                {isTyping && (
                  <div className="text-xs text-muted mt-2">
                    {selectedConvo?.username} est en train d'écrire...
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center text-muted">
              Sélectionnez une conversation
            </div>
          )}
        </div>
      </div>
    </div>
  );
};