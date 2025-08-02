import React, { useState, useEffect, useRef } from 'react';
import * as moduleBindings from '../generated';
import { Identity } from '@clockworklabs/spacetimedb-sdk';
import { ReportDialog } from './ReportDialog';
import './ChatSystem.css';
// Remove react-window import and use simple message limiting
// import { FixedSizeList as List } from 'react-window';

interface ChatMessage {
  id: string;
  playerName: string;
  message: string;
  timestamp: Date;
  isCommand?: boolean;
  isSystem?: boolean;
  senderIdentity?: string;
}

interface ChatSystemProps {
  currentUser: string | null;
  currentRoom: moduleBindings.ViewingRoom | null;
  conn: moduleBindings.DbConnection | null;
  localPlayer: moduleBindings.PlayerData | null;
}

export const ChatSystem: React.FC<ChatSystemProps> = ({
  currentUser,
  currentRoom,
  conn,
  localPlayer
}) => {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputMessage, setInputMessage] = useState('');
  const [isVisible, setIsVisible] = useState(false);
  const [isReportDialogOpen, setIsReportDialogOpen] = useState(false);
  const [reportTarget, setReportTarget] = useState<{ username: string; identity: string } | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const addMessage = (playerName: string, message: string, isCommand = false, isSystem = false, senderIdentity?: string) => {
    const newMessage: ChatMessage = {
      id: `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`, // ID unique avec timestamp + random
      playerName,
      message,
      timestamp: new Date(),
      isCommand,
      isSystem,
      senderIdentity
    };
    setMessages(prev => [...prev.slice(-49), newMessage]); // Garder seulement les 50 derniers messages
  };

  const executeCommand = (command: string, args: string[]) => {
    if (!conn || !currentRoom) return;

    try {
      switch (command) {
        case '/modo':
          if (args.length >= 1) {
            const targetUser = args[0].replace(/"/g, ''); // Remove quotes
            conn.reducers.promoteUser(currentRoom.roomId, targetUser);
            addMessage('Système', `✅ Tentative de promotion de ${targetUser} en modérateur`, true);
          } else {
            addMessage('Système', '❌ Usage: /modo "nomDuJoueur"', true);
          }
          break;

        case '/unmodo':
          if (args.length >= 1) {
            const targetUser = args[0].replace(/"/g, '');
            conn.reducers.demoteUser(currentRoom.roomId, targetUser);
            addMessage('Système', `✅ Tentative de suppression du statut modérateur de ${targetUser}`, true);
          } else {
            addMessage('Système', '❌ Usage: /unmodo "nomDuJoueur"', true);
          }
          break;




        case '/stream':
          if (args.length >= 1) {
            const newUrl = args.join(' ');
            conn.reducers.updateRoomStreamUrl(currentRoom.roomId, newUrl);
            addMessage('Système', `✅ Tentative de changement de stream: ${newUrl}`, true);
          } else {
            addMessage('Système', '❌ Usage: /stream https://url-du-stream', true);
          }
          break;

        case '/help':
          const helpCommands = [
            '📋 **Commandes disponibles:**',
            '',
            '🎬 **Stream:**',
            '  /stream <url> - Changer l\'URL du stream',
            '',
            '👑 **Modération:**',
            '  /modo "pseudo" - Promouvoir en modérateur',
            '  /unmodo "pseudo" - Rétrograder modérateur'
          ];
          
          helpCommands.forEach(cmd => {
            addMessage('Aide', cmd, true);
          });
          break;

        default:
          addMessage('Système', `❌ Commande inconnue: ${command}. Tapez /help pour voir les commandes disponibles.`, true);
      }
    } catch (error) {
      console.error('Erreur lors de l\'exécution de la commande:', error);
      addMessage('Système', `❌ Erreur lors de l'exécution de la commande: ${command}`, true);
    }
  };

  const handleSendMessage = async () => {
    if (!inputMessage.trim()) {
      return;
    }

    const message = inputMessage.trim();
    
    // Vérifier si c'est une commande
    if (message.startsWith('/')) {
      const parts = message.slice(1).split(' ');
      const command = '/' + parts[0];
      const args = parts.slice(1);
      
      // Afficher la commande dans le chat
      const playerName = localPlayer ? localPlayer.username : 'Vous';
      addMessage(playerName, message, true);
      executeCommand(command, args);
    } else {
      // ✅ CORRECTION : Envoyer le message via SpacetimeDB
      if (conn && localPlayer) {
        try {
          console.log(`💬 [ChatSystem] Envoi du message: "${message}"`);
          await conn.reducers.sendChatMessage(message);
          // Ne pas ajouter le message localement, il sera ajouté via le callback onInsert
        } catch (error) {
          console.error('Erreur lors de l\'envoi du message:', error);
          addMessage('Système', '❌ Erreur lors de l\'envoi du message', true);
        }
      } else {
        console.warn('Impossible d\'envoyer le message: pas de connexion ou pas de joueur');
        addMessage('Système', '❌ Impossible d\'envoyer le message', true);
      }
    }
    
    setInputMessage('');
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleSendMessage();
    }
  };

  // ✅ CORRECTION : Gestion des souscriptions aux tables avec ref pour éviter les doublons
  const callbacksSetupRef = useRef(false);
  
  useEffect(() => {
    if (!conn || callbacksSetupRef.current) return;

    console.log('💬 [ChatSystem] Configuration des callbacks des tables');
    callbacksSetupRef.current = true;

    // ✅ NOUVEAU : Écouter les nouveaux messages de chat
    const handleNewChatMessage = (ctx: any, chatMessage: moduleBindings.ChatMessage) => {
      console.log('💬 [ChatSystem] Nouveau message reçu:', chatMessage);
      
      // Convertir le timestamp SpacetimeDB en Date JavaScript
      // Utiliser la propriété __timestamp_micros_since_unix_epoch__ comme dans le reste du code
      const jsDate = new Date(Number((chatMessage.timestamp as any).__timestamp_micros_since_unix_epoch__) / 1000);
      
      addMessage(chatMessage.senderUsername, chatMessage.message, false, false, chatMessage.senderIdentity.toString());
    };

    // ✅ NOUVEAU : Enregistrer le callback pour les nouveaux messages
    conn.db.chatMessage.onInsert(handleNewChatMessage);

    // Tables de modération supprimées pour le moment

    // ✅ CORRECTION : Reset du ref quand la connexion change
    return () => {
      console.log('💬 [ChatSystem] Reset des callbacks');
      callbacksSetupRef.current = false;
    };
  }, [conn]);

  // ✅ NOUVEAU : Charger les messages existants lors du premier chargement
  useEffect(() => {
    if (!conn || !currentRoom) return;

    console.log('💬 [ChatSystem] Chargement des messages existants...');
    
    // Charger les messages existants depuis la base de données
    const existingMessages: moduleBindings.ChatMessage[] = [];
    for (const chatMessage of conn.db.chatMessage.iter()) {
      existingMessages.push(chatMessage);
    }

    // Trier par timestamp (les plus récents en dernier)
    existingMessages.sort((a, b) => {
      const timestampA = Number((a.timestamp as any).__timestamp_micros_since_unix_epoch__);
      const timestampB = Number((b.timestamp as any).__timestamp_micros_since_unix_epoch__);
      return timestampA - timestampB;
    });

    // Prendre seulement les 50 derniers messages
    const recentMessages = existingMessages.slice(-50);

    // Convertir en format local et ajouter aux messages
    const convertedMessages: ChatMessage[] = recentMessages.map(msg => ({
      id: `db-${msg.messageId}`,
      playerName: msg.senderUsername,
      message: msg.message,
      timestamp: new Date(Number((msg.timestamp as any).__timestamp_micros_since_unix_epoch__) / 1000),
      isCommand: false,
      isSystem: false,
      senderIdentity: msg.senderIdentity.toString()
    }));

    setMessages(convertedMessages);
    console.log(`💬 [ChatSystem] ${convertedMessages.length} messages chargés depuis la base de données`);
  }, [conn, currentRoom]);

  const escapeHtml = (unsafe: string) => {
    return unsafe
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
};

  const handleReportUser = (username: string, identity: string) => {
    setReportTarget({ username, identity });
    setIsReportDialogOpen(true);
  };

  const handleSubmitReport = async (reportData: { category: string; reason: string; evidence: string }) => {
    // Fonctionnalité de signalement désactivée pour le moment
    addMessage('Système', '❌ La fonctionnalité de signalement sera ajoutée ultérieurement', false, true);
  };

  const handleCloseReportDialog = () => {
    setIsReportDialogOpen(false);
    setReportTarget(null);
};

  if (!currentRoom) return null;

  return (
    <div className={`chat-system ${isVisible ? 'visible' : ''}`} data-no-pointer-lock="true">
      <div className="chat-toggle" onClick={() => setIsVisible(!isVisible)} data-no-pointer-lock="true">
        <div className="chat-text">
          <span>💬</span>
          <span className="chat-main-text">Chat</span>
          {messages.length > 0 && !isVisible && <span className="notification">•</span>}
        </div>
      </div>
      
      {isVisible && (
        <div className="chat-container">
          <div className="chat-header">
            <h3>Chat - Salle Active</h3>
            <button onClick={() => setIsVisible(false)} data-no-pointer-lock="true">✕</button>
          </div>
          
          <div className="chat-messages">
            {messages.slice(-50).map((msg) => ( // Show only last 50 messages
                <div key={msg.id} className={`chat-message ${msg.isSystem ? 'system' : ''}`}>
                    <div className="message-content">
                      <span className="chat-sender">{escapeHtml(msg.playerName)}:</span>
                      <span className="chat-text">{escapeHtml(msg.message)}</span>
                    </div>
                </div>
            ))}
            <div ref={messagesEndRef} />
          </div>
          
          <div className="chat-input-container">
            <input
              type="text"
              value={inputMessage}
              onChange={(e) => setInputMessage(e.target.value)}
              onKeyPress={handleKeyPress}
              placeholder="Tapez votre message ou /help pour les commandes..."
              className="input-field"
              data-no-pointer-lock="true"
            />
            <button onClick={handleSendMessage} className="btn-primary" data-no-pointer-lock="true">
              Envoyer
            </button>
          </div>
        </div>
      )}
      
      <ReportDialog
        isOpen={isReportDialogOpen}
        onClose={handleCloseReportDialog}
        reportedUsername={reportTarget?.username || ''}
        reportedIdentity={reportTarget?.identity || ''}
        roomId={Number(currentRoom?.roomId) || 0}
        onSubmitReport={handleSubmitReport}
      />
    </div>
  );
}; 