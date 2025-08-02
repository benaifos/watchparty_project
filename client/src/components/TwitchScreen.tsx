/**
 * StreamScreen.tsx
 * 
 * Écran de streaming synchronisé pour les salles de visionnage collaboratif.
 * 
 * Fonctionnalités :
 * - Affichage du stream de la salle courante
 * - Synchronisation entre tous les utilisateurs de la salle
 * - Support multi-plateformes (Twitch, YouTube, liens directs)
 * - Contrôles partagés pour les modérateurs
 * - Interface utilisateur intégrée
 */

import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Html } from '@react-three/drei';
import * as moduleBindings from '../generated';

type ViewingRoom = moduleBindings.ViewingRoom;
type RoomMember = moduleBindings.RoomMember;

interface StreamScreenProps {
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: [number, number, number];
  currentRoom?: ViewingRoom | null;
  currentUser?: string | null;
  isUserModerator?: boolean;
  onStreamUpdate?: (streamUrl: string) => void;
}

export const StreamScreen: React.FC<StreamScreenProps> = ({ 
  position = [0, 8, -15], 
  rotation = [0, 0, 0],
  scale = [1, 1, 1],
  currentRoom = null,
  currentUser = null,
  isUserModerator = false,
  onStreamUpdate
}) => {
  const [embedReady, setEmbedReady] = useState(false);
  const [embedError, setEmbedError] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const [showControls, setShowControls] = useState(false);
  const [newStreamUrl, setNewStreamUrl] = useState('');
  
  const embedRef = useRef<any>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  
  // Analyse de l'URL du stream pour déterminer la plateforme
  const streamInfo = useMemo(() => {
    if (!currentRoom?.streamUrl) {
      return {
        platform: 'none',
        channel: '',
        embedUrl: '',
        displayUrl: 'Aucun stream configuré'
      };
    }

    const url = currentRoom.streamUrl.toLowerCase();
    
    if (url.includes('twitch.tv')) {
      const match = url.match(/twitch\.tv\/([a-zA-Z0-9_]+)/);
      const channel = match?.[1] || '';
      return {
        platform: 'twitch',
        channel,
        embedUrl: `https://player.twitch.tv/?channel=${channel}&parent=localhost&autoplay=true&muted=false`,
        displayUrl: `Twitch: ${channel}`
      };
    } 
    
    if (url.includes('youtube.com') || url.includes('youtu.be')) {
      let videoId = '';
      if (url.includes('youtube.com/watch')) {
        const match = url.match(/[?&]v=([a-zA-Z0-9_-]+)/);
        videoId = match?.[1] || '';
      } else if (url.includes('youtu.be')) {
        const match = url.match(/youtu\.be\/([a-zA-Z0-9_-]+)/);
        videoId = match?.[1] || '';
      }
      
      return {
        platform: 'youtube',
        channel: videoId,
        embedUrl: `https://www.youtube.com/embed/${videoId}?autoplay=1&mute=0`,
        displayUrl: `YouTube: ${videoId}`
      };
    }
    
    // Lien direct
    return {
      platform: 'direct',
      channel: url,
      embedUrl: url,
      displayUrl: `Lien direct: ${url.substring(0, 50)}...`
    };
  }, [currentRoom?.streamUrl]);

  // Initialisation de l'embed selon la plateforme
  const initializeEmbed = () => {
    if (!containerRef.current || !streamInfo.embedUrl || streamInfo.platform === 'none') {
      setEmbedReady(false);
      return;
    }

    try {
      // Nettoyage de l'embed précédent
      if (containerRef.current) {
        containerRef.current.innerHTML = '';
      }

      if (streamInfo.platform === 'twitch') {
        initializeTwitchEmbed();
      } else if (streamInfo.platform === 'youtube') {
        initializeYouTubeEmbed();
      } else if (streamInfo.platform === 'direct') {
        initializeDirectEmbed();
      }

    } catch (error) {
      console.error('[StreamScreen] Erreur lors de l\'initialisation:', error);
      setEmbedError(true);
      
      if (retryCount < 3) {
        const delay = Math.pow(2, retryCount) * 2000;
        setTimeout(() => {
          setRetryCount(prev => prev + 1);
          initializeEmbed();
        }, delay);
      }
    }
  };

  const initializeTwitchEmbed = () => {
    if (!(window as any).Twitch) {
      loadTwitchSDK();
      return;
    }

    const embedOptions = {
      width: '100%',
      height: '100%',
      channel: streamInfo.channel,
      layout: 'video-with-chat',
      autoplay: true,
      muted: false,
      parent: ['localhost']
    };

    embedRef.current = new (window as any).Twitch.Embed(containerRef.current, embedOptions);
    
    embedRef.current.addEventListener((window as any).Twitch.Embed.VIDEO_READY, () => {
      console.log(`[StreamScreen] Twitch prêt: ${streamInfo.channel}`);
      setEmbedReady(true);
      setEmbedError(false);
      setRetryCount(0);
    });
  };

  const initializeYouTubeEmbed = () => {
    if (!containerRef.current) return;
    
    const iframe = document.createElement('iframe');
    iframe.src = streamInfo.embedUrl;
    iframe.width = '100%';
    iframe.height = '100%';
    iframe.frameBorder = '0';
    iframe.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture';
    iframe.allowFullscreen = true;
    
    iframe.onload = () => {
      console.log(`[StreamScreen] YouTube prêt: ${streamInfo.channel}`);
      setEmbedReady(true);
      setEmbedError(false);
      setRetryCount(0);
    };
    
    iframe.onerror = () => {
      setEmbedError(true);
    };
    
    containerRef.current.appendChild(iframe);
  };

  const initializeDirectEmbed = () => {
    if (!containerRef.current) return;
    
    const video = document.createElement('video');
    video.src = streamInfo.embedUrl;
    video.controls = true;
    video.autoplay = true;
    video.muted = false;
    video.style.width = '100%';
    video.style.height = '100%';
    video.style.objectFit = 'contain';
    
    video.onloadedmetadata = () => {
      console.log(`[StreamScreen] Vidéo directe prête: ${streamInfo.channel}`);
      setEmbedReady(true);
      setEmbedError(false);
      setRetryCount(0);
    };
    
    video.onerror = () => {
      setEmbedError(true);
    };
    
    containerRef.current.appendChild(video);
  };

  const loadTwitchSDK = () => {
    if ((window as any).Twitch) {
      initializeTwitchEmbed();
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://embed.twitch.tv/embed/v1.js';
    script.async = true;
    
    script.onload = () => {
      console.log('[StreamScreen] SDK Twitch chargé');
      initializeTwitchEmbed();
    };
    
    script.onerror = () => {
      console.error('[StreamScreen] Erreur de chargement du SDK Twitch');
      setEmbedError(true);
    };
    
    document.head.appendChild(script);
  };

  // Réinitialiser quand la salle ou le stream change
  useEffect(() => {
    // console.log(`[StreamScreen] Stream changé: ${streamInfo.displayUrl}`);
    setEmbedReady(false);
    setEmbedError(false);
    setRetryCount(0);
    
    if (streamInfo.platform !== 'none') {
      setTimeout(() => {
        initializeEmbed();
      }, 500);
    }
  }, [currentRoom?.streamUrl, streamInfo.platform]);

  const handleRetry = () => {
    console.log('[StreamScreen] Retry manuel');
    setEmbedError(false);
    setEmbedReady(false);
    setRetryCount(0);
    initializeEmbed();
  };

  const handleStreamChange = () => {
    if (!newStreamUrl.trim() || !onStreamUpdate) return;
    
    console.log(`[StreamScreen] Changement de stream: ${newStreamUrl}`);
    onStreamUpdate(newStreamUrl.trim());
    setNewStreamUrl('');
    setShowControls(false);
  };

  const getStatusColor = () => {
    if (embedError) return '#ff4444';
    if (embedReady) return '#44ff44';
    return '#ffaa44';
  };

  const getStatusText = () => {
    if (embedError) return 'Erreur';
    if (embedReady) return 'En ligne';
    return 'Chargement...';
  };

  const getPlatformIcon = () => {
    switch (streamInfo.platform) {
      case 'twitch': return '🎮';
      case 'youtube': return '📺';
      case 'direct': return '🔗';
      default: return '📻';
    }
  };

  return (
    <group position={position} rotation={rotation} scale={scale}>
      {/* Écran principal */}
      <Html
        transform
        position={[0, 0, 0]}
        style={{
          width: '1600px',
          height: '900px',
          transform: 'translate(-50%, -50%)',
          pointerEvents: 'auto'
        }}
      >
        <div style={{
          width: '100%',
          height: '100%',
          backgroundColor: '#000',
          borderRadius: '12px',
          overflow: 'hidden',
          border: '4px solid #9146ff',
          boxShadow: '0 0 20px rgba(145, 70, 255, 0.5)',
          position: 'relative'
        }}>
          {/* Container pour l'embed */}
          <div 
            ref={containerRef}
            style={{ 
              width: '100%', 
              height: '100%',
              backgroundColor: '#000',
              borderRadius: '8px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}
          >
            {/* Message si pas de stream */}
            {streamInfo.platform === 'none' && (
              <div style={{
                color: 'white',
                fontSize: '24px',
                textAlign: 'center',
                padding: '40px'
              }}>
                <div style={{ fontSize: '48px', marginBottom: '20px' }}>📺</div>
                <div>Aucun stream configuré pour cette salle</div>
                {isUserModerator && (
                  <div style={{ fontSize: '16px', marginTop: '20px', opacity: 0.8 }}>
                    En tant que modérateur, vous pouvez configurer un stream
                  </div>
                )}
              </div>
            )}
          </div>
          
          {/* Barre d'informations en haut */}
          <div style={{
            position: 'absolute',
            top: '0',
            left: '0',
            right: '0',
            background: 'linear-gradient(to bottom, rgba(0,0,0,0.9), transparent)',
            padding: '20px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center'
          }}>
            <div style={{ color: 'white', display: 'flex', alignItems: 'center', gap: '10px' }}>
              <span style={{ fontSize: '24px' }}>{getPlatformIcon()}</span>
              <span style={{ fontSize: '16px', fontWeight: 'bold' }}>
                {currentRoom?.roomName || 'Salle inconnue'}
              </span>
              <span style={{ fontSize: '14px', opacity: 0.8 }}>
                {streamInfo.displayUrl}
              </span>
            </div>
            
            <div style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
              {/* Statut */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <div style={{
                  width: '12px',
                  height: '12px',
                  borderRadius: '50%',
                  backgroundColor: getStatusColor(),
                  boxShadow: `0 0 10px ${getStatusColor()}`
                }} />
                <span style={{ color: 'white', fontSize: '14px' }}>
                  {getStatusText()}
                </span>
              </div>
              
            </div>
          </div>

          
          {/* Bouton retry si erreur */}
          {embedError && (
            <div style={{
              position: 'absolute',
              bottom: '20px',
              left: '50%',
              transform: 'translateX(-50%)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '10px'
            }}>
              <div style={{ color: '#ff4444', fontSize: '16px', textAlign: 'center' }}>
                ❌ Erreur de chargement du stream
              </div>
              <button
                onClick={handleRetry}
                style={{
                  background: 'linear-gradient(45deg, #ff4444, #cc3333)',
                  border: 'none',
                  color: 'white',
                  padding: '10px 20px',
                  borderRadius: '20px',
                  cursor: 'pointer',
                  fontSize: '14px',
                  fontWeight: 'bold'
                }}
              >
                🔄 Réessayer
              </button>
            </div>
          )}
        </div>
      </Html>
    </group>
  );
};

// Export avec nom d'alias pour compatibilité
export const TwitchScreen = StreamScreen; 