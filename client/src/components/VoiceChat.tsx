/**
 * VoiceChat.tsx - Voice chat spatial avec WebRTC
 * 
 * Fonctionnalités :
 * - Voice chat temps réel avec WebRTC
 * - Audio spatial 3D basé sur la position des joueurs
 * - Contrôles volume, mute/unmute
 * - Gestion des permissions microphone
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Vector3 } from 'three';

interface VoiceChatProps {
  localPlayerPosition?: { x: number; y: number; z: number };
  otherPlayers?: Array<{
    id: string;
    username: string;
    position: { x: number; y: number; z: number };
  }>;
  roomId?: string;
  isEnabled?: boolean;
}

interface VoiceConnection {
  userId: string;
  username: string;
  peerConnection: RTCPeerConnection;
  audioElement?: HTMLAudioElement;
  stream?: MediaStream;
}

export const VoiceChat: React.FC<VoiceChatProps> = ({
  localPlayerPosition,
  otherPlayers = [],
  roomId,
  isEnabled = true
}) => {
  const [isVoiceEnabled, setIsVoiceEnabled] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [masterVolume, setMasterVolume] = useState(0.7);
  const [hasPermission, setHasPermission] = useState(false);
  const [isInitializing, setIsInitializing] = useState(false);
  const [voiceConnections, setVoiceConnections] = useState<Map<string, VoiceConnection>>(new Map());
  
  const localStreamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const pannerNodesRef = useRef<Map<string, PannerNode>>(new Map());
  const gainNodeRef = useRef<GainNode | null>(null);

  // Configuration WebRTC
  const rtcConfig: RTCConfiguration = {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' }
    ]
  };

  // Initialiser l'audio spatial
  const initializeAudioContext = useCallback(() => {
    if (!audioContextRef.current) {
      audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
      
      // Créer un gain node principal pour contrôler le volume global
      gainNodeRef.current = audioContextRef.current.createGain();
      gainNodeRef.current.connect(audioContextRef.current.destination);
      gainNodeRef.current.gain.value = masterVolume;
    }
  }, [masterVolume]);

  // Demander permission microphone
  const requestMicrophonePermission = async (): Promise<boolean> => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ 
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          sampleRate: 48000
        } 
      });
      
      localStreamRef.current = stream;
      setHasPermission(true);
      console.log('🎤 Permission microphone accordée');
      return true;
    } catch (error) {
      console.error('❌ Permission microphone refusée:', error);
      setHasPermission(false);
      return false;
    }
  };

  // Créer une connexion WebRTC avec un autre joueur
  const createPeerConnection = async (userId: string, username: string): Promise<VoiceConnection> => {
    const peerConnection = new RTCPeerConnection(rtcConfig);
    
    // Ajouter le stream local si disponible
    if (localStreamRef.current && !isMuted) {
      localStreamRef.current.getTracks().forEach(track => {
        peerConnection.addTrack(track, localStreamRef.current!);
      });
    }

    // Gérer les streams entrants
    peerConnection.ontrack = (event) => {
      console.log(`🔊 Stream reçu de ${username}`);
      const [remoteStream] = event.streams;
      
      // Créer l'élément audio pour ce joueur
      const audioElement = new Audio();
      audioElement.srcObject = remoteStream;
      audioElement.volume = masterVolume;
      
      // Configurer l'audio spatial
      if (audioContextRef.current) {
        setupSpatialAudio(userId, audioElement, remoteStream);
      }
      
      audioElement.play().catch(console.error);
      
      // Mettre à jour la connection
      setVoiceConnections(prev => {
        const updated = new Map(prev);
        const connection = updated.get(userId);
        if (connection) {
          connection.audioElement = audioElement;
          connection.stream = remoteStream;
        }
        return updated;
      });
    };

    const voiceConnection: VoiceConnection = {
      userId,
      username,
      peerConnection
    };

    return voiceConnection;
  };

  // Configurer l'audio spatial pour un joueur
  const setupSpatialAudio = (userId: string, audioElement: HTMLAudioElement, stream: MediaStream) => {
    if (!audioContextRef.current) return;

    try {
      const source = audioContextRef.current.createMediaStreamSource(stream);
      const panner = audioContextRef.current.createPanner();
      
      // Configuration du panner 3D
      panner.panningModel = 'HRTF';
      panner.distanceModel = 'inverse';
      panner.refDistance = 1;
      panner.maxDistance = 50;
      panner.rolloffFactor = 1;
      panner.coneInnerAngle = 360;
      panner.coneOuterAngle = 360;
      panner.coneOuterGain = 0;

      // Connecter source -> panner -> gain -> destination
      source.connect(panner);
      if (gainNodeRef.current) {
        panner.connect(gainNodeRef.current);
      } else {
        panner.connect(audioContextRef.current.destination);
      }

      // Sauvegarder le panner pour les mises à jour de position
      pannerNodesRef.current.set(userId, panner);

      console.log(`🎧 Audio spatial configuré pour ${userId}`);
    } catch (error) {
      console.error('❌ Erreur configuration audio spatial:', error);
    }
  };

  // Mettre à jour les positions audio 3D
  const updateSpatialPositions = useCallback(() => {
    if (!audioContextRef.current || !localPlayerPosition) return;

    otherPlayers.forEach(player => {
      const panner = pannerNodesRef.current.get(player.id);
      if (panner) {
        // Position relative au joueur local
        const relativeX = player.position.x - localPlayerPosition.x;
        const relativeY = player.position.y - localPlayerPosition.y;
        const relativeZ = player.position.z - localPlayerPosition.z;

        // Appliquer la position au panner
        panner.positionX.setValueAtTime(relativeX, audioContextRef.current.currentTime);
        panner.positionY.setValueAtTime(relativeY, audioContextRef.current.currentTime);
        panner.positionZ.setValueAtTime(relativeZ, audioContextRef.current.currentTime);
      }
    });
  }, [localPlayerPosition, otherPlayers]);

  // Effect pour mettre à jour les positions
  useEffect(() => {
    if (isVoiceEnabled) {
      updateSpatialPositions();
    }
  }, [isVoiceEnabled, updateSpatialPositions]);

  // Activer/désactiver le voice chat
  const toggleVoiceChat = async () => {
    if (!isVoiceEnabled) {
      setIsInitializing(true);
      
      // Demander permission et initialiser
      const hasPermission = await requestMicrophonePermission();
      if (hasPermission) {
        initializeAudioContext();
        setIsVoiceEnabled(true);
        console.log('🎤 Voice chat activé');
      }
      
      setIsInitializing(false);
    } else {
      // Désactiver le voice chat
      localStreamRef.current?.getTracks().forEach(track => track.stop());
      localStreamRef.current = null;
      
      // Fermer toutes les connexions
      voiceConnections.forEach(connection => {
        connection.peerConnection.close();
        connection.audioElement?.pause();
      });
      setVoiceConnections(new Map());
      
      // Nettoyer l'audio context
      pannerNodesRef.current.clear();
      
      setIsVoiceEnabled(false);
      setHasPermission(false);
      console.log('🎤 Voice chat désactivé');
    }
  };

  // Toggle mute/unmute
  const toggleMute = () => {
    if (localStreamRef.current) {
      localStreamRef.current.getAudioTracks().forEach(track => {
        track.enabled = isMuted; // Inverse car on va changer l'état
      });
      setIsMuted(!isMuted);
      console.log(`🎤 ${!isMuted ? 'Muté' : 'Démuté'}`);
    }
  };

  // Changer le volume global
  const handleVolumeChange = (newVolume: number) => {
    setMasterVolume(newVolume);
    
    if (gainNodeRef.current) {
      gainNodeRef.current.gain.value = newVolume;
    }
    
    voiceConnections.forEach(connection => {
      if (connection.audioElement) {
        connection.audioElement.volume = newVolume;
      }
    });
  };

  if (!isEnabled) return null;

  return (
    <div className="ui-panel voice-chat-panel">
      <div className="ui-panel-content">
        <h4 className="text-base font-semibold mb-3">
          Voice Chat
        </h4>

        {/* Bouton principal on/off */}
        <div className="mb-3">
          <button
            onClick={toggleVoiceChat}
            disabled={isInitializing}
            className={`w-full ${isVoiceEnabled ? 'btn-success' : 'btn-secondary'} ${isInitializing ? 'opacity-50 cursor-not-allowed' : ''}`}
          >
            {isInitializing ? 'Initialisation...' : 
             isVoiceEnabled ? 'Voice ON' : 'Voice OFF'}
          </button>
        </div>

      {isVoiceEnabled && (
        <>
          {/* Contrôles mute et volume */}
          <div className="flex gap-2 mb-3">
            <button
              onClick={toggleMute}
              className={`flex-1 ${isMuted ? 'btn-danger' : 'btn-success'}`}
            >
              {isMuted ? 'Muté' : 'Actif'}
            </button>
          </div>

          {/* Curseur de volume */}
          <div className="mb-3">
            <label className="text-xs text-muted block mb-2">
              Volume: {Math.round(masterVolume * 100)}%
            </label>
            <input
              type="range"
              min="0"
              max="1"
              step="0.1"
              value={masterVolume}
              onChange={(e) => handleVolumeChange(parseFloat(e.target.value))}
              className="input-field"
              style={{
                accentColor: 'var(--brand-primary)'
              }}
            />
          </div>

          {/* Indicateurs des connexions */}
          <div className="text-xs text-muted">
            Connectés: {voiceConnections.size} joueurs
          </div>
        </>
      )}
      </div>
    </div>
  );
};