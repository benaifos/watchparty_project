/**
 * Vibe Coding Starter Pack: 3D Multiplayer - App.tsx
 * 
 * Main application component that orchestrates the entire multiplayer experience.
 * This file serves as the central hub for:
 * 
 * 1. SpacetimeDB Connection Management:
 *    - Establishes and maintains WebSocket connection
 *    - Handles authentication and identity
 *    - Subscribes to database tables
 *    - Processes real-time updates
 * 
 * 2. Player Input Handling:
 *    - Keyboard and mouse event listeners
 *    - Input state tracking and normalization
 *    - Animation state determination
 *    - Camera/rotation management with pointer lock
 * 
 * 3. Game Loop:
 *    - Sends player input to server at appropriate intervals
 *    - Updates local state based on server responses
 *    - Manages the requestAnimationFrame cycle
 * 
 * 4. UI Management:
 *    - Renders GameScene (3D view)
 *    - Controls DebugPanel visibility
 *    - Manages JoinGameDialog for player registration
 *    - Displays connection status
 * 
 * Extension points:
 *    - Add new input types in currentInputRef and InputState
 *    - Extend determineAnimation for new animation states
 *    - Add new reducers calls for game features (see handleCastSpellInput)
 *    - Modify game loop timing or prediction logic
 * 
 * Related files:
 *    - components/GameScene.tsx: 3D rendering with Three.js
 *    - components/Player.tsx: Character model and animation
 *    - components/DebugPanel.tsx: Developer tools and state inspection
 *    - generated/: Auto-generated TypeScript bindings from the server
 */

import { useEffect, useState, useCallback, useRef, useMemo } from 'react';
import './App.css';
import './ui-layout.css';
import { Identity } from '@clockworklabs/spacetimedb-sdk';
import * as moduleBindings from './generated';
import { GameScene } from './components/GameScene';
import { JoinGameDialog } from './components/JoinGameDialog';
import { DiscordOAuthDialog } from './components/DiscordOAuthDialog';
import * as THREE from 'three';
import { RoomSelector } from './components/RoomSelector';
import { UIManager } from './components/UIManager';
import { EmoteWheel } from './components/EmoteWheel';
import { CONFIG } from './config';

// Type Aliases
type DbConnection = moduleBindings.DbConnection;
type EventContext = moduleBindings.EventContext;
type ErrorContext = moduleBindings.ErrorContext;
type PlayerData = moduleBindings.PlayerData;
type InputState = moduleBindings.InputState;
type RoomMember = moduleBindings.RoomMember;
type ViewingRoom = moduleBindings.ViewingRoom;
type PlayerCustomization = moduleBindings.PlayerCustomization;
// ... other types ...

let conn: DbConnection | null = null;

function App() {
  const [connected, setConnected] = useState(false);
  const [identity, setIdentity] = useState<Identity | null>(null);
  const [statusMessage, setStatusMessage] = useState("Connecting...");
  const [players, setPlayers] = useState<ReadonlyMap<string, PlayerData>>(new Map());
  const [localPlayer, setLocalPlayer] = useState<PlayerData | null>(null);
  const [discordUser, setDiscordUser] = useState<{id: string, username: string} | null>(null); // Données Discord
  const [showJoinDialog, setShowJoinDialog] = useState(false);
  const [useDiscordAuth, setUseDiscordAuth] = useState(true); // Nouveau état pour choisir le type d'auth

  const [isPointerLocked, setIsPointerLocked] = useState(false); // State for pointer lock status

  const [currentScreen, setCurrentScreen] = useState<'connecting' | 'room-selector' | 'game'>('connecting'); // App flow state
  const [selectedRoomId, setSelectedRoomId] = useState<bigint | null>(null); // Current room
  const [roomMembers, setRoomMembers] = useState<ReadonlyMap<string, RoomMember>>(new Map()); // Track room members
  const [rooms, setRooms] = useState<ReadonlyMap<bigint, ViewingRoom>>(new Map()); // All rooms for reference

  // --- Ref for current input state ---
  const currentInputRef = useRef<InputState>({
    forward: false, backward: false, left: false, right: false,
    sprint: false, jump: false, attack: false, castSpell: false,
    sequence: 0,
  });
  const lastSentInputState = useRef<Partial<InputState>>({});
  const animationFrameIdRef = useRef<number | null>(null); // For game loop

  // Refs for single-click actions (jump and attack)
  const jumpTimeoutRef = useRef<number | null>(null);
  const attackTimeoutRef = useRef<number | null>(null);
  
  // Function to get animation duration (will be passed from Player component)
  const getAnimationDuration = useCallback((animationName: string): number => {
    // Durées typiques des animations en millisecondes
    const animationDurations: Record<string, number> = {
      'jump': 2000, // 2 secondes pour le saut
      'attack1': 1200, // 1.2 secondes pour l'attaque
      'cast': 1500, // 1.5 secondes pour le sort
    };
    
    return animationDurations[animationName] || 1000; // Default 1 seconde
  }, []);

  // Ref for handling player rotation data
  const playerRotationRef = useRef<THREE.Euler>(new THREE.Euler(0, 0, 0, 'YXZ'));
  
  // Ref for identity to use in callbacks without dependency issues
  const identityRef = useRef<Identity | null>(null);

  // Update identityRef when identity changes
  useEffect(() => {
    identityRef.current = identity;
  }, [identity]);

  // Create a ref for localPlayer to avoid sendInput re-creations
  const localPlayerRef = useRef<PlayerData | null>(localPlayer);
  useEffect(() => {
    localPlayerRef.current = localPlayer;
  }, [localPlayer]);

  // Helper function to compare PlayerData objects for equality
  const playersEqual = (p1: PlayerData | null, p2: PlayerData | null): boolean => {
    if (!p1 || !p2) return p1 === p2;
    
    // Check if it's the same object reference first
    if (p1 === p2) return true;
    
    try {
      // Compare essential properties including emote state
      const basicEqual = (
        p1.identity.toHexString() === p2.identity.toHexString() &&
        p1.username === p2.username &&
        p1.characterClass === p2.characterClass &&
        p1.emote?.currentEmote === p2.emote?.currentEmote
      );
      
      // For performance, if basic properties are the same, consider them equal
      // This avoids constant re-renders due to tiny position/rotation differences
      if (basicEqual) {
        // console.log('Players are essentially equal (same identity/username/class/emote)');
        return true;
      }
      
      // console.log('Players are different:', {
      //   identity1: p1.identity.toHexString(),
      //   identity2: p2.identity.toHexString(),
      //   username1: p1.username,
      //   username2: p2.username,
      //   class1: p1.characterClass,
      //   class2: p2.characterClass,
      //   emote1: p1.emote?.currentEmote,
      //   emote2: p2.emote?.currentEmote
      // });
      
      return false;
    } catch (error) {
      // If comparison fails, consider them different
      console.warn('Player comparison failed:', error);
      return false;
    }
  };

  // --- Moved Table Callbacks/Subscription Functions Up ---
  const registerTableCallbacks = useCallback(() => {
    if (!conn) return;

    conn.db.player.onInsert((_ctx: EventContext, player: PlayerData) => {
        
        setPlayers((prev: ReadonlyMap<string, PlayerData>) => {
            const newMap = new Map(prev);
            newMap.set(player.identity.toHexString(), player);
            return newMap;
        });
        
        // Only set local player if it's actually our identity
        if (identityRef.current && player.identity.toHexString() === identityRef.current.toHexString()) {
            setLocalPlayer(prevLocalPlayer => {
              // Avoid unnecessary updates
              if (prevLocalPlayer && playersEqual(prevLocalPlayer, player)) {
                return prevLocalPlayer;
              }
              return player;
            });
            setStatusMessage(`Registered as ${player.username}`);
            
            // Now that the player is registered, go to room selector
            setCurrentScreen('room-selector');
        }
    });

    conn.db.player.onUpdate((_ctx: EventContext, _oldPlayer: PlayerData, newPlayer: PlayerData) => {
        setPlayers((prev: ReadonlyMap<string, PlayerData>) => {
            const newMap = new Map(prev);
            newMap.set(newPlayer.identity.toHexString(), newPlayer);
            return newMap;
        });
        
        if (identityRef.current && newPlayer.identity.toHexString() === identityRef.current.toHexString()) {
            setLocalPlayer(prevLocalPlayer => {
              // Avoid unnecessary updates
              if (prevLocalPlayer && playersEqual(prevLocalPlayer, newPlayer)) {
                return prevLocalPlayer;
              }
              
              return newPlayer;
            });
        }
    });

    // Écouter les insertions dans la table discord_user
    conn.db.discordUser.onInsert((_ctx: EventContext, discordUser: any) => {
    });

    // Écouter les mises à jour dans la table discord_user (RECONNEXIONS)
    conn.db.discordUser.onUpdate((_ctx: EventContext, _oldDiscordUser: any, newDiscordUser: any) => {
    });

    conn.db.player.onDelete((_ctx: EventContext, player: PlayerData) => {
        console.log("Player deleted:", player.identity.toHexString(), player.username);
        setPlayers((prev: ReadonlyMap<string, PlayerData>) => {
            const newMap = new Map(prev);
            newMap.delete(player.identity.toHexString());
            return newMap;
        });
        if (identityRef.current && player.identity.toHexString() === identityRef.current.toHexString()) {
            setLocalPlayer(null);
        }
    });

    // Room Member callbacks
    conn.db.roomMember.onInsert((_ctx: EventContext, member: RoomMember) => {
        setRoomMembers((prev: ReadonlyMap<string, RoomMember>) => {
            const newMap = new Map(prev);
            newMap.set(member.userIdentity.toHexString(), member);
            return newMap;
        });
    });

    conn.db.roomMember.onUpdate((_ctx: EventContext, _oldMember: RoomMember, newMember: RoomMember) => {
        console.log("Room member updated:", newMember.userIdentity.toHexString(), "-> Room", newMember.roomId);
        setRoomMembers((prev: ReadonlyMap<string, RoomMember>) => {
            const newMap = new Map(prev);
            newMap.set(newMember.userIdentity.toHexString(), newMember);
            return newMap;
        });
    });

    conn.db.roomMember.onDelete((_ctx: EventContext, member: RoomMember) => {
        setRoomMembers((prev: ReadonlyMap<string, RoomMember>) => {
            const newMap = new Map(prev);
            newMap.delete(member.userIdentity.toHexString());
            return newMap;
        });
    });

    // ViewingRoom callbacks
    conn.db.viewingRoom.onInsert((_ctx: EventContext, room: ViewingRoom) => {
        setRooms((prev: ReadonlyMap<bigint, ViewingRoom>) => {
            const newMap = new Map(prev);
            newMap.set(room.roomId, room);
            return newMap;
        });
    });

    conn.db.viewingRoom.onUpdate((_ctx: EventContext, _oldRoom: ViewingRoom, newRoom: ViewingRoom) => {
        console.log("Room updated:", newRoom.roomName, newRoom.roomId);
        setRooms((prev: ReadonlyMap<bigint, ViewingRoom>) => {
            const newMap = new Map(prev);
            newMap.set(newRoom.roomId, newRoom);
            return newMap;
        });
    });

    conn.db.viewingRoom.onDelete((_ctx: EventContext, room: ViewingRoom) => {
        console.log("Room deleted:", room.roomName, room.roomId);
        setRooms((prev: ReadonlyMap<bigint, ViewingRoom>) => {
            const newMap = new Map(prev);
            newMap.delete(room.roomId);
            return newMap;
        });
    });

    // Player Customization callbacks
    conn.db.playerCustomization.onInsert((_ctx: EventContext, customization: PlayerCustomization) => {
        
        // Update the map of all players customization - use currentIdentity as key
        setAllPlayersCustomization((prev) => {
            const newMap = new Map(prev);
            newMap.set(customization.currentIdentity.toHexString(), customization);
            return newMap;
        });
        
        // If it's our customization, also update the local state
        if (identityRef.current && customization.currentIdentity.toHexString() === identityRef.current.toHexString()) {
            setPlayerCustomization(customization);
        }
    });

    conn.db.playerCustomization.onUpdate((_ctx: EventContext, _old: PlayerCustomization, newCustomization: PlayerCustomization) => {
        
        // Update the map of all players customization - use currentIdentity as key
        setAllPlayersCustomization((prev) => {
            const newMap = new Map(prev);
            newMap.set(newCustomization.currentIdentity.toHexString(), newCustomization);
            return newMap;
        });
        
        // If it's our customization, also update the local state
        if (identityRef.current && newCustomization.currentIdentity.toHexString() === identityRef.current.toHexString()) {
            setPlayerCustomization(newCustomization);
        }
    });

  }, []); // Remove identity dependency

  const onSubscriptionApplied = useCallback(() => {
     console.log("Subscription applied successfully.");
     
     // Load players
     setPlayers((prev: ReadonlyMap<string, PlayerData>) => {
         if (prev.size === 0 && conn) {
             const currentPlayers = new Map<string, PlayerData>();
             for (const player of conn.db.player.iter()) {
                 currentPlayers.set(player.identity.toHexString(), player);
                 if (identityRef.current && player.identity.toHexString() === identityRef.current.toHexString()) {
                     setLocalPlayer(prevLocalPlayer => {
                       const areEqual = playersEqual(prevLocalPlayer, player);
                       if (areEqual) {
                         return prevLocalPlayer;
                       }
                       return player;
                     });
                     setStatusMessage(`Welcome back, ${player.username}!`);
                     setCurrentScreen('room-selector');
                 }
             }
             return currentPlayers;
         }
         return prev;
     });

     // Load rooms from subscription
     if (conn) {
       
       // Load room members too
       setRoomMembers((prevMembers: ReadonlyMap<string, RoomMember>) => {
         if (prevMembers.size === 0) {
           const currentMembers = new Map<string, RoomMember>();
           for (const member of conn.db.roomMember.iter()) {
             currentMembers.set(member.userIdentity.toHexString(), member);
           }
           return currentMembers;
         }
         return prevMembers;
       });

       // Load rooms into state
       setRooms((prevRooms: ReadonlyMap<bigint, ViewingRoom>) => {
         if (prevRooms.size === 0) {
           const currentRooms = new Map<bigint, ViewingRoom>();
           for (const room of conn.db.viewingRoom.iter()) {
             currentRooms.set(room.roomId, room);
           }
           return currentRooms;
         }
         return prevRooms;
       });
       
       // Load all player customizations - use currentIdentity as key
       const allCustomizations = new Map<string, PlayerCustomization>();
       for (const customization of conn.db.playerCustomization.iter()) {
         allCustomizations.set(customization.currentIdentity.toHexString(), customization);
         
         // If it's our customization, also set the local state
         if (identityRef.current && customization.currentIdentity.toHexString() === identityRef.current.toHexString()) {
           setPlayerCustomization(customization);
         }
       }
       setAllPlayersCustomization(allCustomizations);
     }

     // Check if we found a local player, if not show join dialog
     const foundLocalPlayer = identityRef.current && Array.from(conn.db.player.iter()).some(
       player => player.identity.toHexString() === identityRef.current?.toHexString()
     );
     
     if (!foundLocalPlayer) {
       // Join dialog is already shown from onConnect
       // Don't change screen yet - wait for player registration
     } else {
       // Player exists, go to room selector and hide join dialog
       setShowJoinDialog(false);
       setCurrentScreen('room-selector');
     }

     // Trigger room reload for RoomSelector - data is already loaded at this point
     window.dispatchEvent(new CustomEvent('spacetimedb-subscription-ready'));
  }, []); // Remove identity dependency

  const onSubscriptionError = useCallback((error: any) => {
      console.error("Subscription error:", error);
      setStatusMessage(`Subscription Error: ${error?.message || error}`);
  }, []);

  const subscribeToTables = useCallback(() => {
    if (!conn) return;
    const subscription = conn.subscriptionBuilder();
    subscription.subscribe("SELECT * FROM player");
    subscription.subscribe("SELECT * FROM chat_message");
    subscription.subscribe("SELECT * FROM viewing_room");
    subscription.subscribe("SELECT * FROM room_member");
    subscription.subscribe("SELECT * FROM player_customization");
    subscription.subscribe("SELECT * FROM emote_shop");
    subscription.subscribe("SELECT * FROM currency_transaction");
    subscription.subscribe("SELECT * FROM discord_user"); // AJOUTÉ: Souscription à la table discord_user
    subscription.onApplied(onSubscriptionApplied);
    subscription.onError(onSubscriptionError);
  }, [onSubscriptionApplied, onSubscriptionError]);

  // NEW: Effect to resubscribe with room filter when room changes
  useEffect(() => {
    if (!conn || !selectedRoomId) return;
    
    const subscription = conn.subscriptionBuilder();
    subscription.subscribe(`SELECT * FROM player WHERE identity IN (SELECT user_identity FROM room_member WHERE room_id = ${selectedRoomId})`);
    subscription.subscribe(`SELECT * FROM chat_message`);
    
    subscription.onApplied(() => {
      console.log("Room-specific subscription applied");
      onSubscriptionApplied();
    });
    
    subscription.onError((error: any) => {
      console.error("Room-specific subscription error:", error);
      onSubscriptionError(error);
    });
  }, [selectedRoomId, conn, onSubscriptionApplied, onSubscriptionError]);

  // --- Event Handlers ---
  const handleDelegatedClick = useCallback((event: MouseEvent) => {
      const button = (event.target as HTMLElement).closest('.interactive-button');
      if (button) {
          event.preventDefault();
          console.log(`[CLIENT] Button click detected: ${button.getAttribute('data-action')}`);
          // Generic button handler without specific attack functionality
      }
  }, []);

  // --- Input State Management ---
  const keyMap: { [key: string]: keyof Omit<InputState, 'sequence' | 'castSpell'> } = {
      KeyW: 'forward', KeyS: 'backward', KeyA: 'left', KeyD: 'right',
      ShiftLeft: 'sprint', Space: 'jump',
  };

  // --- Chat Toggle ---




  const determineAnimation = useCallback((input: InputState): string => {
    if (input.attack) return 'attack1';
    if (input.castSpell) return 'cast';
    if (input.jump) return 'jump';
    
    // Determine animation based on movement keys
    const { forward, backward, left, right, sprint } = input;
    const isMoving = forward || backward || left || right;
    
    if (!isMoving) return 'idle';
    
    // Improved direction determination with priority handling
    // This matches legacy implementation better
    let direction = 'forward';
    
    // Primary direction determination - match legacy player.js logic
    if (forward && !backward) {
      direction = 'forward';
    } else if (backward && !forward) {
      direction = 'back';
    } else if (left && !right) {
      direction = 'left';
    } else if (right && !left) {
      direction = 'right';
    } else if (forward && left) {
      // Handle diagonal movement by choosing dominant direction
      direction = 'left';
    } else if (forward && right) {
      direction = 'right'; 
    } else if (backward && left) {
      direction = 'left';
    } else if (backward && right) {
      direction = 'right';
    }
    
    // Choose movement type based on sprint state
    const moveType = sprint ? 'run' : 'walk';
    
    // Generate final animation name
    const animationName = `${moveType}-${direction}`;
    
    return animationName;
  }, []);

  const sendInput = useCallback((currentInputState: InputState) => {
    if (!conn || !identityRef.current || !connected) return;
    const currentPosition = localPlayerRef.current?.position || { x: 0, y: 0, z: 0 };
    
    // Use the playerRotationRef for rotation tracking
    const currentRotation = {
      x: playerRotationRef.current.x,
      y: playerRotationRef.current.y,
      z: playerRotationRef.current.z
    };
    
    // Determine animation from input state
    const currentAnimation = determineAnimation(currentInputState);

    // Check if player is moving (always send movement inputs)
    let isMoving = currentInputState.forward || currentInputState.backward || 
                  currentInputState.left || currentInputState.right;

    // Check if anything actually changed (excluding sequence)
    let inputChanged = false;
    for (const key in currentInputState) {
        if (key !== 'sequence' && currentInputState[key as keyof InputState] !== lastSentInputState.current[key as keyof InputState]) {
            inputChanged = true;
            break;
        }
    }

    // Send if input changed OR if player is moving (for continuous movement)
    if (inputChanged || isMoving) {
        try {
            conn.reducers.updatePlayerInput(currentInputState, currentPosition, currentRotation, currentAnimation);
            lastSentInputState.current = { ...currentInputState };
        } catch (error) {
            console.warn("Failed to send input:", error);
        }
    }
  }, [conn, connected, determineAnimation]);

  // Mouse move handler - now handled in Player.tsx
  const handleMouseMove = useCallback((event: MouseEvent) => {
    // Mouse movement is now handled in Player.tsx for better camera control
  }, []);

  // Add player rotation handler
  const handlePlayerRotation = useCallback((rotation: THREE.Euler) => {
    // Update our stored rotation whenever the player rotates (from mouse movements)
    playerRotationRef.current.copy(rotation);
  }, []);

  const handleKeyDown = useCallback((event: KeyboardEvent) => {
      if (event.repeat) return; 

      if (event.code === 'KeyR' && currentScreen === 'game') {
          event.preventDefault();
          leaveRoom();
          return;
      }

      const action = keyMap[event.code];
      if (action) {
          if (!currentInputRef.current[action]) { 
             currentInputRef.current[action] = true;
             
             // Pour le saut, désactiver automatiquement après la durée de l'animation
             if (action === 'jump') {
                 // Annuler le timeout précédent s'il existe
                 if (jumpTimeoutRef.current) {
                     clearTimeout(jumpTimeoutRef.current);
                 }
                 // Créer un nouveau timeout basé sur la durée réelle de l'animation
                 const jumpDuration = getAnimationDuration('jump');
                 jumpTimeoutRef.current = setTimeout(() => {
                     currentInputRef.current.jump = false;
                     jumpTimeoutRef.current = null;
                 }, jumpDuration);
             }
          }
      }
  }, []);

  const handleKeyUp = useCallback((event: KeyboardEvent) => {
      const action = keyMap[event.code];
      if (action) {
          // Ne pas désactiver le saut ici, il se désactive automatiquement
          if (action !== 'jump' && currentInputRef.current[action]) { 
              currentInputRef.current[action] = false;
          }
      }
  }, []);

  const handleMouseDown = useCallback((event: MouseEvent) => {
      if (event.button === 0) { 
          // Vérifier si le clic est sur un élément d'interface utilisateur
          const target = event.target as HTMLElement;
          
          // Ne pas déclencher l'attaque si on clique sur des éléments UI
          if (target.tagName === 'BUTTON' || 
              target.tagName === 'INPUT' || 
              target.tagName === 'TEXTAREA' || 
              target.tagName === 'SELECT' ||
              target.closest('button') ||
              target.closest('input') ||
              target.closest('textarea') ||
              target.closest('select') ||
              target.closest('.ui-button') ||
              target.closest('.debug-panel') ||
              target.closest('.chat-system') ||
              target.closest('.stream-controls') ||
              target.closest('.moderation-panel') ||
              target.closest('.player-ui') ||
              target.closest('.emote-wheel') ||
              target.closest('[data-no-attack]') ||
              target.closest('.interactive-button')) {
              return; // Ne pas déclencher l'attaque
          }
          
          if (!currentInputRef.current.attack) {
              currentInputRef.current.attack = true;
              
              // Désactiver automatiquement l'attaque après la durée de l'animation
              if (attackTimeoutRef.current) {
                  clearTimeout(attackTimeoutRef.current);
              }
              const attackDuration = getAnimationDuration('attack1');
              attackTimeoutRef.current = setTimeout(() => {
                  currentInputRef.current.attack = false;
                  attackTimeoutRef.current = null;
              }, attackDuration);
          }
      }
  }, []);

  const handleMouseUp = useCallback((event: MouseEvent) => {
      // Ne pas désactiver l'attaque ici, elle se désactive automatiquement
      // Garder cette fonction vide pour éviter les erreurs
  }, []);


  // Mouse move handler removed - now handled in Player.tsx

  // --- Listener Setup/Removal Functions ---
  const handlePointerLockChange = useCallback(() => {
    setIsPointerLocked(document.pointerLockElement === document.body);
    console.log("Pointer Lock Changed: ", document.pointerLockElement === document.body);
  }, []);

  const setupInputListeners = useCallback(() => {
      window.addEventListener('keydown', handleKeyDown);
      window.addEventListener('keyup', handleKeyUp);
      window.addEventListener('mousedown', handleMouseDown);
      window.addEventListener('mouseup', handleMouseUp);
      window.addEventListener('mousemove', handleMouseMove); // Add mouse move listener
      document.addEventListener('pointerlockchange', handlePointerLockChange); // Listen for lock changes
  }, [handleKeyDown, handleKeyUp, handleMouseDown, handleMouseUp, handleMouseMove, handlePointerLockChange]);

  const removeInputListeners = useCallback(() => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('mousedown', handleMouseDown);
      window.removeEventListener('mouseup', handleMouseUp);
      window.removeEventListener('mousemove', handleMouseMove); // Remove mouse move listener
      document.removeEventListener('pointerlockchange', handlePointerLockChange); // Remove listener
      
      // Nettoyer les timeouts pour éviter les fuites mémoire
      if (jumpTimeoutRef.current) {
          clearTimeout(jumpTimeoutRef.current);
          jumpTimeoutRef.current = null;
      }
      if (attackTimeoutRef.current) {
          clearTimeout(attackTimeoutRef.current);
          attackTimeoutRef.current = null;
      }
      
  }, [handleKeyDown, handleKeyUp, handleMouseDown, handleMouseUp, handleMouseMove, handlePointerLockChange]);

  const setupDelegatedListeners = useCallback(() => {
      document.body.addEventListener('click', handleDelegatedClick, true);
  }, [handleDelegatedClick]);

  const removeDelegatedListeners = useCallback(() => {
      document.body.removeEventListener('click', handleDelegatedClick, true);
  }, [handleDelegatedClick]);

  // --- Leave Room ---
  const leaveRoom = useCallback(() => {
    if (selectedRoomId && conn) {
      conn.reducers.leaveViewingRoom(selectedRoomId);
      setSelectedRoomId(null);
      setCurrentScreen('room-selector');
      // Remove input listeners
      removeInputListeners();
      removeDelegatedListeners();
    }
  }, [selectedRoomId, conn, removeInputListeners, removeDelegatedListeners]);

  // --- Game Loop Effect ---
  useEffect(() => {
    let intervalId: number | null = null;

    const sendBatchedInput = () => {
        if (!connected || !conn || !identityRef.current) return;
        
        // Check if input has changed OR if player is moving (continuous movement)
        let inputChanged = false;
        let isMoving = currentInputRef.current.forward || currentInputRef.current.backward || 
                      currentInputRef.current.left || currentInputRef.current.right;
        
        for (const key in currentInputRef.current) {
            if (key !== 'sequence' && currentInputRef.current[key as keyof InputState] !== lastSentInputState.current[key as keyof InputState]) {
                inputChanged = true;
                break;
            }
        }
        
        // Send input if it changed OR if player is actively moving
        if (inputChanged || isMoving) {
            currentInputRef.current.sequence += 1;
            sendInput(currentInputRef.current);
        }
    };

    if (connected && conn && identityRef.current) {
        intervalId = setInterval(sendBatchedInput, 50);
    }

    return () => {
        if (intervalId) {
            clearInterval(intervalId);
        }
    };
  }, [connected, conn, sendInput]); // Removed identity from dependencies

  // --- Connection Effect Hook ---
  useEffect(() => {
    if (conn) {
         if (connected) {
             setupInputListeners();
             setupDelegatedListeners();
         }
        return;
    }

    // Configuration pour la production
    const isDevelopment = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
    const dbHost = isDevelopment ? CONFIG.DEVELOPMENT_HOST : CONFIG.PRODUCTION_HOST;
    const dbName = CONFIG.SPACETIMEDB_NAME;
    
    // Déterminer le protocole WebSocket selon le protocole de la page
    const isHttps = window.location.protocol === 'https:';
    const wsProtocol = isHttps ? 'wss://' : 'ws://';


    const onConnect = (connection: DbConnection, id: Identity, _token: string) => {
      
      conn = connection;
      identityRef.current = id;
      setIdentity(id);
      setConnected(true);
      setStatusMessage(`Connected as ${id.toHexString().substring(0, 8)}...`);
      
      registerTableCallbacks();
      subscribeToTables();
      
      // Show join dialog immediately instead of waiting for subscription
      setShowJoinDialog(true);
      
      // Backup timeout in case subscription doesn't trigger properly
      setTimeout(() => {
        setCurrentScreen(current => {
          if (current === 'connecting') {
            setShowJoinDialog(true);
            return 'room-selector';
          }
          return current;
        });
      }, 5000);
      
    };

    const onDisconnect = (connection: DbConnection) => {
      conn = null;
      identityRef.current = null;
      setIdentity(null);
      setConnected(false);
    };

    console.log('🔧 Building SpacetimeDB connection with no compression...');
    
    // Add global error handler for compression issues
    window.addEventListener('unhandledrejection', (event) => {
      if (event.reason && event.reason.message && event.reason.message.includes('Brotli Compression')) {
        console.warn('🔄 Brotli compression error detected and suppressed - this is expected behavior');
        event.preventDefault(); // Prevent the error from showing in console
        return;
      }
      
      // Log other unhandled promise rejections for debugging
      console.warn('Unhandled promise rejection:', event.reason);
    });
    
    moduleBindings.DbConnection.builder()
      .withUri(`${wsProtocol}${dbHost}`)
      .withModuleName(dbName)
      .withCompression('none') // Disable compression completely to avoid Brotli issues
      .onConnect(onConnect)
      .onDisconnect(onDisconnect)
      .build();

    return () => {
      console.log("Cleaning up connection effect - removing listeners.");
      removeInputListeners();
      removeDelegatedListeners();
    };
  }, []);

  // --- handleJoinGame (mode invité) ---
  const handleJoinGame = (username: string, characterClass: string) => {
    if (!conn) {
        console.error("Cannot join game, not connected.");
        return;
    }
    console.log(`Registering as ${username} (${characterClass})...`);
    setStatusMessage(`Registering as ${username} (${characterClass})...`);
    
    // Don't change screen immediately - wait for player to be registered
    conn.reducers.registerPlayer(username, characterClass);
    setShowJoinDialog(false);
    
    // The screen change will happen in the player onInsert callback
    // when localPlayer is set and statusMessage is updated
  };

  // --- handleDiscordAuth (nouveau) ---
  const handleDiscordAuth = (discordData: any, characterClass: string) => {
    if (!conn) {
        console.error("Cannot join game, not connected.");
        return;
    }
    
    // Stocker les données Discord pour currentUser
    setDiscordUser({
      id: discordData.id,
      username: discordData.username
    });
    
    // Utiliser le nouveau reducer Discord
    conn.reducers.registerPlayerDiscord(
      discordData.id,
      discordData.username,
      discordData.discriminator,
      discordData.avatar || '',
      characterClass
    );
    
    // ✅ SOLUTION SIMPLE: Le serveur gère automatiquement la persistance
    // Initialiser la personnalisation pour tous les utilisateurs Discord
    setTimeout(() => {
      if (conn) {
        conn.reducers.initializePlayerCustomization(discordData.id);
        
        // ✅ NOUVEAU: Charger explicitement les données de personnalisation existantes
        // Exécuter IMMÉDIATEMENT pour que Player.tsx voit les bonnes données
        loadExistingCustomization(discordData.id);
      }
    }, 1000);
    
    setShowJoinDialog(false);
  };

  // --- loadExistingCustomization (charger les données sauvegardées) ---
  const loadExistingCustomization = useCallback((discordId: string) => {
    if (!conn) return;
    
    
    // Chercher dans les données déjà synchronisées
    for (const customization of conn.db.playerCustomization.iter()) {
      if (customization.discordId === discordId) {
        // Données de personnalisation trouvées
        
        // ✅ CORRECTION CRITIQUE: Utiliser l'Identity ACTUELLE au lieu de l'ancienne
        const updatedCustomization = {
          ...customization,
          currentIdentity: identity! // Utiliser l'identity de la session courante
        };
        
        setPlayerCustomization(updatedCustomization);
        
        // ✅ CORRECTION: Utiliser l'Identity actuelle comme clé
        setAllPlayersCustomization((prev) => {
          const newMap = new Map(prev);
          const currentKey = identity!.toHexString();
          // Adding customization to map
          newMap.set(currentKey, updatedCustomization);
          return newMap;
        });
        
        return;
      }
    }
    
    console.log(`⚠️ Aucune personnalisation trouvée pour Discord ID: ${discordId}`);
  }, [conn, identity]);

  // --- handleGuestAuth (mode invité depuis Discord dialog) ---
  const handleGuestAuth = (username: string, characterClass: string) => {
    console.log(`🟡 GUEST AUTH CALLED: username=${username}, characterClass=${characterClass}`);
    handleJoinGame(username, characterClass);
  };

  // --- handleRoomJoined ---
  const handleRoomJoined = (roomId: bigint) => {
    console.log(`Room ${roomId} joined successfully!`);
    setSelectedRoomId(roomId);
    setCurrentScreen('game');
    // Setup game controls when entering the game
    setupInputListeners();
    setupDelegatedListeners();
  };

  // --- Get current room data ---
  const getCurrentRoom = useMemo((): ViewingRoom | null => {
    if (!selectedRoomId) return null;
    return rooms.get(selectedRoomId) || null;
  }, [selectedRoomId, rooms]);

  // Memoize currentUser to prevent unnecessary re-renders
  const currentUser = useMemo(() => {
    // Priorité: localPlayer d'abord, puis données Discord en fallback
    return localPlayer?.username || discordUser?.username || null;
  }, [localPlayer?.username, discordUser?.username]);

  // Ajouter une fonction pour déterminer si un utilisateur est modérateur
  const isModerator = useCallback(() => {
    const room = getCurrentRoom;
    if (!room || !localPlayer) return false;
    
    // Pour l'instant, on considère que le créateur de la salle est modérateur
    // Plus tard, on pourra ajouter une table des modérateurs
    return true; // Temporaire: tout le monde est modérateur pour les tests
  }, [getCurrentRoom, localPlayer]);

  // États pour l'interface utilisateur
  const [showModerationPanel, setShowModerationPanel] = useState(false);
  const [showEmoteWheel, setShowEmoteWheel] = useState(false);
  const [playerCustomization, setPlayerCustomization] = useState<PlayerCustomization | null>(null);
  const [allPlayersCustomization, setAllPlayersCustomization] = useState<ReadonlyMap<string, PlayerCustomization>>(new Map());

  // --- Emote Wheel Handler ---
  const emoteTimeoutRef = useRef<number | null>(null);

  const handleEmoteSelect = useCallback((emoteName: string) => {
    if (conn && localPlayer) {
      // Clear any existing emote timeout
      if (emoteTimeoutRef.current) {
        clearTimeout(emoteTimeoutRef.current);
        emoteTimeoutRef.current = null;
      }

      if (emoteName === "") {
        conn.reducers.triggerEmote(""); // Stop emote on server
      } else {
        conn.reducers.triggerEmote(emoteName);
        
        // Set timeout to stop emote after duration
        const emoteDurations: { [key: string]: number } = {
          'wave': 2000,
          'clapping': 2500,
          'victory': 1800,
          'thinking': 3000,
          'hip-hop-dance': 4000,
          'kawai': 3000,
          'cheering': 3000,
          'breakDance': 12000, // 3 répétitions × ~4 secondes
          'sillyDance': 3500,
          'capoeira': 4000
        };
        
        console.log('🎭 Triggering emote animation:', emoteName);
        
        const duration = emoteDurations[emoteName] || 3000;
        
        emoteTimeoutRef.current = setTimeout(() => {
          conn.reducers.triggerEmote("");
          emoteTimeoutRef.current = null;
        }, duration);
      }
    }
  }, [conn, localPlayer]);

  // --- Customization Handlers ---
  const handleCustomizationChange = useCallback((updates: Partial<PlayerCustomization>) => {
    // Don't proceed if identity or connection is not available yet
    if (!identity || !conn) {
      return;
    }
    
    setPlayerCustomization(prev => {
      const updatedCustomization = prev ? { ...prev, ...updates } : (() => {
        // Create default customization if none exists
        const playerCharacterClass = localPlayer?.characterClass || 'erika';
        const defaultCustomization: PlayerCustomization = {
          discordId: '', // This will be set by the server for Discord users
          currentIdentity: { __type: 'identity', __identity: identity.toHexString() } as any,
          skinId: playerCharacterClass,
          colorScheme: '{}',
          auraEffect: 'none',
          auraColor: '#ffffff',
          auraIntensity: 0.5,
          accessories: '[]',
          emotesOwned: '[]',
          equippedEmotes: '[]',
          familiarsOwned: '[]',
          activeFamiliar: '',
          virtualCurrency: 100,
          lastCurrencyEarned: { __type: 'timestamp', __timestamp: Date.now() * 1000 } as any,
          currencyCap: 1000,
          maxAccessories: 5
        };
        return { ...defaultCustomization, ...updates };
      })();
      
      // Ne pas appeler updatePlayerCustomization ici car CustomizationSelector le fait déjà
      // Player customization updated locally
      
      return updatedCustomization;
    });
  }, [identity, conn, localPlayer]);

  // --- Emote Wheel Keyboard Shortcut ---
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'KeyE' && currentScreen === 'game') {
        if (!showEmoteWheel) {
          setShowEmoteWheel(true);
        } else {
          setShowEmoteWheel(false);
        }
      }
      // Stop emote with Escape key
      if (e.code === 'Escape' && currentScreen === 'game') {
        if (localPlayer?.emote?.currentEmote) {
          handleEmoteSelect("");
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showEmoteWheel, currentScreen, localPlayer?.emote?.currentEmote, handleEmoteSelect]);

  // --- Render Logic ---
  return (
    <div className="App" style={{ width: '100vw', height: '100vh', position: 'relative' }}>
      {/* Emote Wheel Overlay */}
      <EmoteWheel
        isVisible={showEmoteWheel}
        onEmoteSelect={handleEmoteSelect}
        onClose={() => setShowEmoteWheel(false)}
        equippedEmotes={
          playerCustomization?.equippedEmotes && 
          playerCustomization.equippedEmotes !== '[]' && 
          playerCustomization.equippedEmotes.trim() !== '' 
            ? (() => {
                try {
                  const parsed = JSON.parse(playerCustomization.equippedEmotes);
                  return Array.isArray(parsed) && parsed.length > 0 ? parsed : undefined;
                } catch {
                  return undefined;
                }
              })()
            : undefined
        }
      />
      
      {/* Connection screen */}
      {currentScreen === 'connecting' && (
        <div style={{ display:'flex', justifyContent:'center', alignItems:'center', height:'100%'}}>
          <h1>{statusMessage}</h1>
        </div>
      )}

      {/* Join game dialog */}
      {showJoinDialog && useDiscordAuth && (
        <DiscordOAuthDialog 
          onDiscordAuth={handleDiscordAuth}
          onGuestAuth={handleGuestAuth}
        />
      )}
      {showJoinDialog && !useDiscordAuth && (
        <JoinGameDialog onJoin={handleJoinGame} />
      )}
      
      {/* Room selector screen */}
      {currentScreen === 'room-selector' && (
        <RoomSelector 
          conn={conn}
          currentUser={currentUser}
          onRoomJoined={handleRoomJoined}
        />
      )}

      {/* Game screen */}
      {currentScreen === 'game' && (
        <>
          {/* 3D Game Scene */}
          <GameScene 
            players={players} 
            localPlayerIdentity={identity} 
            onPlayerRotation={handlePlayerRotation}
            currentInputRef={currentInputRef}
            selectedRoomId={selectedRoomId}
            roomMembers={roomMembers}
            currentRoom={getCurrentRoom}
            currentUser={currentUser}
            conn={conn}
            // Passe l'emote courante du joueur local (si besoin)
            localEmote={localPlayer?.emote?.currentEmote || ""}
            onEmoteSelect={handleEmoteSelect}
            isEmoteWheelOpen={showEmoteWheel}
            playersCustomization={allPlayersCustomization}
          />
          
          {/* UI Manager - Gère tous les éléments UI */}
          <UIManager 
            localPlayer={localPlayer}
            currentRoom={getCurrentRoom}
            conn={conn}
            roomMembers={roomMembers}
            showModerationPanel={showModerationPanel}
            setShowModerationPanel={setShowModerationPanel}
            isModerator={isModerator()}
            playerCustomization={playerCustomization}
            onCustomizationChange={handleCustomizationChange}
            players={players}
          />
        </>
      )}
    </div>
  );
}

export default App;
