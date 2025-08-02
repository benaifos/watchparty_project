/**
 * Vibe Coding Starter Pack: 3D Multiplayer - lib.rs
 * 
 * Main entry point for the SpacetimeDB module. This file contains:
 * 
 * 1. Database Schema:
 *    - PlayerData: Active player information
 *    - LoggedOutPlayerData: Persistent data for disconnected players
 *    - GameTickSchedule: Periodic update scheduling
 * 
 * 2. Reducer Functions (Server Endpoints):
 *    - init: Module initialization and game tick scheduling
 *    - identity_connected/disconnected: Connection lifecycle management
 *    - register_player: Player registration with username and character class
 *    - update_player_input: Processes player movement and state updates
 *    - game_tick: Periodic update for game state (scheduled)
 * 
 * 3. Table Structure:
 *    - All tables use Identity as primary keys where appropriate
 *    - Connection between tables maintained through identity references
 * 
 * When modifying:
 *    - Table changes require regenerating TypeScript bindings
 *    - Add `public` tag to tables that need client access
 *    - New reducers should follow naming convention and error handling patterns
 *    - Game logic should be placed in separate modules (like player_logic.rs)
 *    - Extend game_tick for gameplay systems that need periodic updates
 * 
 * Related files:
 *    - common.rs: Shared data structures used in table definitions
 *    - player_logic.rs: Player movement and state update calculations
 */

// Declare modules
mod common;
mod player_logic;
mod validation;
// TODO: Fix ces modules plus tard
// mod network_optimization;
// mod database_optimization;
// mod stream_sync;

use spacetimedb::{ReducerContext, Identity, Table, Timestamp, ScheduleAt};
use spacetimedb::rand::Rng;
use std::time::Duration;
use std::ops::Add;
use serde_json;
use std::collections::HashMap;

// Use items from common module (structs are needed for table definitions)
use crate::common::{Vector3, InputState, EmoteState, FriendRequestStatus, FriendshipStatus};
// use crate::network_optimization::{PlayerSnapshot, NetworkConfig, NetworkMetrics};
// use crate::database_optimization::{GlobalStats, QueryPerformanceStats};
// use crate::stream_sync::{StreamSyncState, SyncEvent, ViewerReaction};

// --- Schema Definitions ---

#[spacetimedb::table(name = player, public)]
#[derive(Clone)]
pub struct PlayerData {
    #[primary_key]
    identity: Identity,
    username: String,
    character_class: String,
    position: Vector3,
    rotation: Vector3,
    health: i32,
    max_health: i32,
    mana: i32,
    max_mana: i32,
    current_animation: String,
    is_moving: bool,
    is_running: bool,
    is_attacking: bool,
    is_casting: bool,
    last_input_seq: u32,
    input: InputState,
    color: String,
    last_input_timestamp: Timestamp, // Add this field to PlayerData schema first
    last_chat_timestamp: Timestamp, // NEW: Add field for chat rate limiting
    emote: EmoteState, // NEW: Add emote state
}

#[spacetimedb::table(name = logged_out_player)]
#[derive(Clone)]
pub struct LoggedOutPlayerData {
    #[primary_key]
    identity: Identity,
    username: String,
    character_class: String,
    position: Vector3,
    rotation: Vector3,
    health: i32,
    max_health: i32,
    mana: i32,
    max_mana: i32,
    last_seen: Timestamp,
}

#[spacetimedb::table(name = game_tick_schedule, public, scheduled(game_tick))]
pub struct GameTickSchedule {
    #[primary_key]
    #[auto_inc]
    scheduled_id: u64,
    scheduled_at: ScheduleAt,
}

#[spacetimedb::table(name = chat_message, public)]
#[derive(Clone)]
pub struct ChatMessage {
    #[primary_key]
    #[auto_inc]
    message_id: u64,
    sender_identity: Identity,
    sender_username: String,
    message: String,
    timestamp: Timestamp,
}

#[spacetimedb::table(name = viewing_room, public)]
#[derive(Clone)]
pub struct ViewingRoom {
    #[primary_key]
    #[auto_inc]
    room_id: u64,
    room_name: String,
    description: String,
    creator_identity: Identity,
    creator_username: String,
    created_at: Timestamp,
    is_public: bool,
    max_viewers: u32,
    current_viewers: u32,
    stream_url: String,
    room_type: String, // "twitch", "youtube", "custom"
    
    // NEW: Playback synchronization fields
    is_playing: bool,          // Current play/pause state
    playback_position: f64,    // Current position in seconds
    last_sync_time: Timestamp, // When the state was last updated
}

#[spacetimedb::table(name = room_member, public)]
#[derive(Clone)]
pub struct RoomMember {
    #[primary_key]
    #[auto_inc]
    member_id: u64,
    room_id: u64,
    user_identity: Identity,
    user_username: String,
    joined_at: Timestamp,
    is_moderator: bool,
}


#[spacetimedb::table(name = connection_throttle)]
#[derive(Clone)]
pub struct ConnectionThrottle {
    #[primary_key]
    ip_hash: String, // Hash of IP address for privacy
    connection_count: u32,
    last_connection: Timestamp,
    is_blocked: bool,
}

#[spacetimedb::table(name = discord_user, public)]
#[derive(Clone)]
pub struct DiscordUser {
    #[primary_key]
    #[auto_inc]
    id: u64,
    discord_id: String, // Discord user ID (snowflake)
    discord_username: String, // Discord username
    discord_discriminator: String, // Discord discriminator (e.g., "1234")
    discord_avatar: String, // Discord avatar hash/URL
    spacetime_identity: Identity, // Linked SpacetimeDB identity
    created_at: Timestamp,
    last_login: Timestamp,
    preferred_character_class: String, // Skin choisi par l'utilisateur
}

// --- CUSTOMIZATION SYSTEM TABLES ---

#[spacetimedb::table(name = player_customization, public)]
#[derive(Clone)]
pub struct PlayerCustomization {
    #[primary_key]
    discord_id: String,   // Clé primaire stable - Discord ID permanent
    current_identity: Identity, // Identity actuelle pour la session en cours
    skin_id: String,
    color_scheme: String, // JSON: {"armor": "#ff0000", "clothes": "#00ff00"}
    aura_effect: String,  // "fire", "ice", "electric", "shadow", "light", "none"
    aura_color: String,   // "#ff0000"
    aura_intensity: f32,  // 0.0 à 1.0
    accessories: String,  // JSON array: [{"type": "hat", "color": "#ffff00"}]
    emotes_owned: String, // JSON array: ["wave", "dance", "victory"]
    equipped_emotes: String, // JSON array: ["wave", "dance"] (max 6 emotes)
    familiars_owned: String, // JSON array: ["bird", "demonDeLave", "electricOrb"] - familiers achetés
    active_familiar: String, // JSON: {"type": "bird", "position": {...}} - un seul familier actif
    virtual_currency: u32,
    last_currency_earned: Timestamp,
    currency_cap: u32,    // Plafond de monnaie
    max_accessories: u8,  // Limite d'accessoires
}

#[spacetimedb::table(name = emote_shop, public)]
#[derive(Clone)]
pub struct EmoteShop {
    #[primary_key]
    #[auto_inc]
    emote_id: u64,
    emote_name: String,
    emote_file: String,   // "/models/emotes/wave.fbx"
    price: u32,
    category: String,     // "dance", "gesture", "reaction"
    is_available: bool,
    rarity: String,       // "common", "rare", "epic", "legendary"
    description: String,  // Description de l'emote
}

#[spacetimedb::table(name = currency_transaction, public)]
#[derive(Clone)]
pub struct CurrencyTransaction {
    #[primary_key]
    #[auto_inc]
    transaction_id: u64,
    identity: Identity,
    amount: i32,          // Positif = gain, Négatif = dépense
    reason: String,       // "daily_login", "emote_purchase", "admin_grant"
    timestamp: Timestamp,
    balance_after: u32,   // Solde après transaction (pour audit)
}

// --- AUTHENTICATION TABLES ---

#[spacetimedb::table(name = auth_session, public)]
#[derive(Clone)]
pub struct AuthSession {
    #[primary_key]
    #[auto_inc]
    id: u64,
    session_token: String,      // Unique session identifier
    identity: Identity,         // Associated SpacetimeDB identity
    discord_id: String,        // Discord user ID
    access_token_hash: String, // Hashed access token (never store plain)
    refresh_token_hash: String,// Hashed refresh token
    created_at: Timestamp,
    expires_at: Timestamp,
    last_activity: Timestamp,
    ip_address: String,        // For security tracking
    user_agent: String,        // Browser/client info
}

#[spacetimedb::table(name = auth_state)]
#[derive(Clone)]
pub struct AuthState {
    #[primary_key]
    state: String,             // OAuth state parameter
    created_at: Timestamp,
    expires_at: Timestamp,
    redirect_uri: String,
    client_info: String,       // JSON with client metadata
}

#[spacetimedb::table(name = rate_limit, public)]
#[derive(Clone)]
pub struct RateLimit {
    #[primary_key]
    key: String,               // identity:action format
    count: u32,
    window_start: Timestamp,
    last_request: Timestamp,
}

// --- FRIENDS SYSTEM TABLES ---

#[spacetimedb::table(name = friendship, public)]
#[derive(Clone)]
pub struct Friendship {
    #[primary_key]
    #[auto_inc]
    friendship_id: u64,
    user_identity: Identity,    // Identity de l'utilisateur
    friend_identity: Identity,  // Identity de l'ami
    status: FriendshipStatus,   // Active ou Blocked
    created_at: Timestamp,      // Quand l'amitié a été créée
    blocked_at: Option<Timestamp>, // Si bloqué, quand
    blocked_by: Option<Identity>,  // Qui a bloqué (user_identity ou friend_identity)
}

#[spacetimedb::table(name = friend_request, public)]
#[derive(Clone)]
pub struct FriendRequest {
    #[primary_key]
    #[auto_inc]
    request_id: u64,
    from_identity: Identity,        // Qui envoie la demande
    to_identity: Identity,          // Qui reçoit la demande
    status: FriendRequestStatus,    // Pending, Accepted, Rejected
    message: String,                // Message optionnel avec la demande
    created_at: Timestamp,          // Quand la demande a été envoyée
    responded_at: Option<Timestamp>, // Quand la réponse a été donnée
}

// --- Lifecycle Reducers ---

#[spacetimedb::reducer(init)]
pub fn init(ctx: &ReducerContext) -> Result<(), String> {
    spacetimedb::log::info!("[INIT] Initializing Vibe Multiplayer module...");
    if ctx.db.game_tick_schedule().count() == 0 {
        spacetimedb::log::info!("[INIT] Scheduling initial game tick (every 1 second)...");
        let loop_duration = Duration::from_secs(1);
        let schedule = GameTickSchedule {
            scheduled_id: 0,
            scheduled_at: ScheduleAt::Interval(loop_duration.into()),
        };
        match ctx.db.game_tick_schedule().try_insert(schedule) {
            Ok(row) => spacetimedb::log::info!("[INIT] Game tick schedule inserted successfully. ID: {}", row.scheduled_id),
            Err(e) => spacetimedb::log::error!("[INIT] FAILED to insert game tick schedule: {}", e),
        }
    } else {
        spacetimedb::log::info!("[INIT] Game tick already scheduled.");
    }
    Ok(())
}

#[spacetimedb::reducer(client_connected)]
pub fn identity_connected(ctx: &ReducerContext) {
    // NEW: Basic connection throttling (simplified without real IP)
    let connection_id = ctx.sender.to_hex().to_string(); // Convert to String
    let now = ctx.timestamp;
    
    if let Some(mut throttle) = ctx.db.connection_throttle().ip_hash().find(connection_id.clone()) {
        // Check if blocked
        if throttle.is_blocked {
            spacetimedb::log::warn!("Blocked connection attempt from {}", ctx.sender);
            return;
        }
        
        // Update connection count
        throttle.connection_count += 1;
        throttle.last_connection = now;
        
        // Block if too many connections in short time
        if throttle.connection_count > 10 {
            throttle.is_blocked = true;
            spacetimedb::log::warn!("Blocking connection {} due to excessive attempts", ctx.sender);
        }
        
        ctx.db.connection_throttle().ip_hash().update(throttle);
    } else {
        // First connection from this identity
        ctx.db.connection_throttle().insert(ConnectionThrottle {
            ip_hash: connection_id,
            connection_count: 1,
            last_connection: now,
            is_blocked: false,
        });
    }
    
    spacetimedb::log::info!("Client connected: {}", ctx.sender);
    // Player registration/re-joining happens in register_player reducer called by client
}

#[spacetimedb::reducer(client_disconnected)]
pub fn identity_disconnected(ctx: &ReducerContext) {
    let player_identity: Identity = ctx.sender;
    spacetimedb::log::info!("Client disconnected: {}", player_identity);
    let logout_time: Timestamp = ctx.timestamp;

    if let Some(player) = ctx.db.player().identity().find(player_identity) {
        spacetimedb::log::info!("Moving player {} to logged_out_player table.", player_identity);
        let logged_out_player = LoggedOutPlayerData {
            identity: player.identity,
            username: player.username.clone(),
            character_class: player.character_class.clone(),
            position: player.position.clone(),
            rotation: player.rotation.clone(),
            health: player.health,
            max_health: player.max_health,
            mana: player.mana,
            max_mana: player.max_mana,
            last_seen: logout_time,
        };
        ctx.db.logged_out_player().insert(logged_out_player);
        ctx.db.player().identity().delete(player_identity);
    } else {
        spacetimedb::log::warn!("Disconnect by player {} not found in active player table.", player_identity);
        if let Some(mut logged_out_player) = ctx.db.logged_out_player().identity().find(player_identity) {
            logged_out_player.last_seen = logout_time;
            ctx.db.logged_out_player().identity().update(logged_out_player);
            spacetimedb::log::warn!("Updated last_seen for already logged out player {}.", player_identity);
        }
    }

    // Clean up room memberships for disconnected player
    let members_to_remove: Vec<_> = ctx.db.room_member().iter()
        .filter(|member| member.user_identity == player_identity)
        .collect();
    
    for member in members_to_remove {
        let room_id = member.room_id;
        spacetimedb::log::info!("Removing disconnected player {} from room {}", player_identity, room_id);
        
        // Remove member
        ctx.db.room_member().member_id().delete(member.member_id);
        
        // Update room viewer count and check if room is now empty
        if let Some(mut room) = ctx.db.viewing_room().room_id().find(room_id) {
            room.current_viewers = room.current_viewers.saturating_sub(1);
            
            if room.current_viewers == 0 {
                // Double-check by counting actual members
                let member_count = ctx.db.room_member().iter()
                    .filter(|m| m.room_id == room_id)
                    .count();
                
                if member_count == 0 {
                    // Delete empty room
                    ctx.db.viewing_room().room_id().delete(room_id);
                    spacetimedb::log::info!("🗑️ Auto-deleted empty room {} after disconnect", room_id);
                } else {
                    spacetimedb::log::warn!("Room {} viewer count says 0 but {} members found, fixing count", room_id, member_count);
                    room.current_viewers = member_count as u32;
                    ctx.db.viewing_room().room_id().update(room);
                }
            } else {
                ctx.db.viewing_room().room_id().update(room);
            }
        }
    }

    // Redistribute remaining players after someone leaves
    redistribute_players_positions(ctx);
}

// --- Game Specific Reducers ---

#[spacetimedb::reducer]
pub fn register_player(ctx: &ReducerContext, username: String, character_class: String) {
    let player_identity: Identity = ctx.sender;
    
    // Validate username using comprehensive validation
    if let Err(error) = crate::validation::validate_username(&username) {
        spacetimedb::log::warn!("Invalid username from player {}: {}", player_identity, error);
        return;
    }
    let trimmed_username = username.trim();
    
    // Validate character class using comprehensive validation
    if let Err(error) = crate::validation::validate_character_class(&character_class) {
        spacetimedb::log::warn!("Invalid character class from player {}: {}", player_identity, error);
        return;
    }
    let trimmed_class = character_class.trim();
    
    // Check for duplicate usernames
    let username_exists = ctx.db.player().iter()
        .any(|p| p.username.to_lowercase() == trimmed_username.to_lowercase());
    if username_exists {
        spacetimedb::log::warn!("Username '{}' already exists", trimmed_username);
        return;
    }

    spacetimedb::log::info!(
        "Registering player {} ({}) with class {}",
        trimmed_username,
        player_identity,
        trimmed_class
    );

    if ctx.db.player().identity().find(player_identity).is_some() {
        spacetimedb::log::warn!("Player {} is already active.", player_identity);
        return;
    }

    // Assign color and position based on current player count
    let player_count = ctx.db.player().iter().count();
    let colors = ["cyan", "magenta", "yellow", "lightgreen", "white", "orange"];
    let assigned_color = colors[player_count % colors.len()].to_string();
    
    // NEW: Smart amphitheater-style spawning for collaborative viewing
    let proposed_spawn = calculate_optimal_spawn_position(player_count);
    let spawn_position = get_safe_spawn_position(ctx, proposed_spawn);

    spacetimedb::log::info!(
        "Spawning player {} at optimal viewing position: ({:.2}, {:.2}, {:.2})", 
        trimmed_username, spawn_position.x, spawn_position.y, spawn_position.z
    );

    if let Some(logged_out_player) = ctx.db.logged_out_player().identity().find(player_identity) {
        spacetimedb::log::info!("Player {} is rejoining.", player_identity);
        let default_input = InputState {
            forward: false, backward: false, left: false, right: false,
            sprint: false, jump: false, attack: false, cast_spell: false,
            sequence: 0
        };
        let rejoining_player = PlayerData {
            identity: logged_out_player.identity,
            username: trimmed_username.to_string(), // Use validated username
            character_class: trimmed_class.to_string(), // Use validated class
            position: spawn_position,
            rotation: logged_out_player.rotation.clone(),
            health: logged_out_player.health,
            max_health: logged_out_player.max_health,
            mana: logged_out_player.mana,
            max_mana: logged_out_player.max_mana,
            current_animation: "idle".to_string(),
            is_moving: false,
            is_running: false,
            is_attacking: false,
            is_casting: false,
            last_input_seq: 0,
            input: default_input,
            color: assigned_color,
            last_input_timestamp: ctx.timestamp,
            last_chat_timestamp: ctx.timestamp,
            emote: EmoteState {
                current_emote: "".to_string(),
                is_emoting: false,
            },
        };
        ctx.db.player().insert(rejoining_player);
        ctx.db.logged_out_player().identity().delete(player_identity);
    } else {
        spacetimedb::log::info!("Registering new player {}.", player_identity);
        let default_input = InputState {
            forward: false, backward: false, left: false, right: false,
            sprint: false, jump: false, attack: false, cast_spell: false,
            sequence: 0
        };
        ctx.db.player().insert(PlayerData {
            identity: player_identity,
            username: trimmed_username.to_string(), // Use validated username
            character_class: trimmed_class.to_string(), // Use validated class
            position: spawn_position,
            rotation: Vector3 { x: 0.0, y: 0.0, z: 0.0 },
            health: 100,
            max_health: 100,
            mana: 100,
            max_mana: 100,
            current_animation: "idle".to_string(),
            is_moving: false,
            is_running: false,
            is_attacking: false,
            is_casting: false,
            last_input_seq: 0,
            input: default_input,
            color: assigned_color,
            last_input_timestamp: ctx.timestamp,
            last_chat_timestamp: ctx.timestamp,
            emote: EmoteState {
                current_emote: "".to_string(),
                is_emoting: false,
            },
        });
    }
}



#[spacetimedb::reducer]
pub fn update_player_input(
    ctx: &ReducerContext,
    input: InputState,
    _client_pos: Vector3,
    client_rot: Vector3,
    client_animation: String,
) {
    if let Some(mut player) = ctx.db.player().identity().find(ctx.sender) {
        // NEW: Simple rate limiting - Check sequence to prevent spam
        // (Simplified version without complex timestamp arithmetic)
        let now = ctx.timestamp;
        
        // NEW: Validate animation string to prevent corruption
        let trimmed_animation = client_animation.trim();
        if trimmed_animation.len() > 50 {
            spacetimedb::log::warn!("Animation string too long from player {}: '{}'", ctx.sender, trimmed_animation);
            return;
        }
        
        // Only allow specific animations (including directional movement)
        let valid_animations = [
            "idle", "walk", "run", "attack", "cast", "jump", "death",
            "walk-forward", "walk-back", "walk-left", "walk-right",
            "run-forward", "run-back", "run-left", "run-right",
            "attack1", "attack2", "attack3", "attack4", "attack5",
            "slash", "slash2", "slash3", "slash4", "slash5",
            "damage", "block", "block-idle"
        ];
        let safe_animation = if valid_animations.contains(&trimmed_animation) {
            trimmed_animation.to_string()
        } else {
            spacetimedb::log::warn!("Unknown animation '{}' from player {}, defaulting to idle", trimmed_animation, ctx.sender);
            "idle".to_string() // Default to idle for unknown animations
        };
        
        // NEW: Validate sequence to prevent replay attacks (but allow some tolerance)
        if input.sequence < player.last_input_seq {
            spacetimedb::log::warn!("Invalid input sequence for player {} (got {}, expected >= {})", 
                ctx.sender, input.sequence, player.last_input_seq);
            return;
        }
        
        // Update if sequence is newer OR equal (allow same sequence for movement)
        let input_sequence = input.sequence;
        if input_sequence >= player.last_input_seq {
            // Capturer l'état précédent pour le delta (TODO: utiliser plus tard)
            // let old_position = player.position.clone();
            // let old_rotation = player.rotation.clone();
            // let old_animation = player.current_animation.clone();
            
            player_logic::update_input_state(&mut player, input, client_rot, safe_animation);
            player.last_input_seq = input_sequence;
            player.last_input_timestamp = now;
            
            // Use update instead of insert to avoid cache issues
            ctx.db.player().identity().update(player.clone());
            
            // TODO: Mettre à jour le snapshot pour les delta updates
            // let _ = network_optimization::update_player_snapshot(ctx, ctx.sender.to_hex().to_string());
        }
    } else {
        spacetimedb::log::warn!("Player {} tried to update input but is not registered. Ignoring.", ctx.sender);
    }
}

#[spacetimedb::reducer(update)]
pub fn game_tick(ctx: &ReducerContext, _tick_info: GameTickSchedule) {
    // Just use a simple log message without timestamp conversion
    let delta_time = 1.0; // Fixed 1-second tick for simplicity
    
    player_logic::update_players_logic(ctx, delta_time);
    
    spacetimedb::log::debug!("Game tick completed");
}

#[spacetimedb::reducer]
pub fn send_chat_message(ctx: &ReducerContext, message: String) {
    let sender_identity: Identity = ctx.sender;
    
    // Find the sender's player data to get their username
    if let Some(mut player) = ctx.db.player().identity().find(sender_identity) {
        // NEW: Simple chat rate limiting - prevent rapid chat spam
        // (Simplified version without complex timestamp arithmetic)
        let now = ctx.timestamp;
        
        // Validate and sanitize chat message
        if let Err(error) = crate::validation::validate_chat_message(&message) {
            spacetimedb::log::warn!("Invalid chat message from player {}: {}", sender_identity, error);
            return;
        }
        let trimmed = crate::validation::sanitize_html(&message);
        
        let chat_message = ChatMessage {
            message_id: 0, // Auto-increment will handle this
            sender_identity,
            sender_username: player.username.clone(),
            message: trimmed.clone(),
            timestamp: now,
        };
        
        ctx.db.chat_message().insert(chat_message);
        spacetimedb::log::info!("Chat message from {}: {}", player.username, trimmed);
        
        // Update last chat timestamp
        player.last_chat_timestamp = now;
        ctx.db.player().identity().update(player);
        
    } else {
        spacetimedb::log::warn!("Chat message from unregistered player {}", sender_identity);
    }
}

// --- Room System Reducers ---

#[spacetimedb::reducer]
pub fn create_viewing_room(
    ctx: &ReducerContext,
    room_name: String,
    description: String,
    is_public: bool,
    max_viewers: u32,
    stream_url: String,
    room_type: String,
) {
    let creator_identity: Identity = ctx.sender;
    
    // Find the creator's user info (from player or discord_user table)
    if let Some((username, _is_discord_only)) = get_user_info(ctx, creator_identity) {
        // Validate room name
        if let Err(error) = crate::validation::validate_room_name(&room_name) {
            spacetimedb::log::warn!("Invalid room name from player {}: {}", creator_identity, error);
            return;
        }
        
        // Validate room description
        if let Err(error) = crate::validation::validate_room_description(&description) {
            spacetimedb::log::warn!("Invalid room description from player {}: {}", creator_identity, error);
            return;
        }
        
        // Validate stream URL
        if let Err(error) = crate::validation::validate_stream_url(&stream_url) {
            spacetimedb::log::warn!("Invalid stream URL from player {}: {}", creator_identity, error);
            return;
        }
        
        if max_viewers > 100 {
            spacetimedb::log::warn!("Max viewers too high from player {}: {}", creator_identity, max_viewers);
            return;
        }
        
        let viewing_room = ViewingRoom {
            room_id: 0, // Auto-increment will handle this
            room_name: crate::validation::sanitize_html(&room_name),
            description: crate::validation::sanitize_html(&description),
            creator_identity,
            creator_username: username.clone(),
            created_at: ctx.timestamp,
            is_public,
            max_viewers,
            current_viewers: 1, // Creator joins automatically
            stream_url: stream_url.trim().to_string(),
            room_type: room_type.trim().to_string(),
            
            // NEW: Playback synchronization fields
            is_playing: false,          // Current play/pause state
            playback_position: 0.0,    // Current position in seconds
            last_sync_time: ctx.timestamp, // When the state was last updated
        };
        
        let room = ctx.db.viewing_room().insert(viewing_room);
        spacetimedb::log::info!("Created room '{}' by {}", room_name, username);
        
        // Add creator as first member and moderator
        let room_member = RoomMember {
            member_id: 0, // Auto-increment will handle this
            room_id: room.room_id,
            user_identity: creator_identity,
            user_username: username.clone(),
            joined_at: ctx.timestamp,
            is_moderator: true,
        };
        
        ctx.db.room_member().insert(room_member);
        spacetimedb::log::info!("Added creator {} as moderator of room {}", username, room.room_id);
    } else {
        spacetimedb::log::warn!("Room creation attempt from unregistered player {}", creator_identity);
    }
}

#[spacetimedb::reducer]
pub fn join_viewing_room(ctx: &ReducerContext, room_id: u64) {
    let user_identity: Identity = ctx.sender;
    
    // Find the user's info (from player or discord_user table)
    if let Some((username, _is_discord_only)) = get_user_info(ctx, user_identity) {
        // Check if room exists
        if let Some(mut room) = ctx.db.viewing_room().room_id().find(room_id) {
            // Check if user is already in the room
            let existing_member = ctx.db.room_member().iter()
                .find(|member| member.room_id == room_id && member.user_identity == user_identity);
            
            if existing_member.is_some() {
                spacetimedb::log::warn!("Player {} already in room {}", username, room_id);
                return;
            }
            
            // Check room capacity
            if room.current_viewers >= room.max_viewers {
                spacetimedb::log::warn!("Room {} is full ({})", room_id, room.max_viewers);
                return;
            }
            
            // Add user to room
            let room_member = RoomMember {
                member_id: 0, // Auto-increment will handle this
                room_id,
                user_identity,
                user_username: username.clone(),
                joined_at: ctx.timestamp,
                is_moderator: false,
            };
            
            ctx.db.room_member().insert(room_member);
            
            // Update room viewer count
            room.current_viewers += 1;
            ctx.db.viewing_room().room_id().update(room.clone());
            
            spacetimedb::log::info!("Player {} joined room {} ({})", username, room_id, room.room_name);
        } else {
            spacetimedb::log::warn!("Room {} not found", room_id);
        }
    } else {
        spacetimedb::log::warn!("Join room attempt from unregistered player {}", user_identity);
    }
}

#[spacetimedb::reducer]
pub fn leave_viewing_room(ctx: &ReducerContext, room_id: u64) {
    let user_identity: Identity = ctx.sender;
    
    // Find the user's player data
    if let Some(player) = ctx.db.player().identity().find(user_identity) {
        // Find the room member entry
        if let Some(member) = ctx.db.room_member().iter()
            .find(|member| member.room_id == room_id && member.user_identity == user_identity) {
            
            // Remove from room_member table
            ctx.db.room_member().member_id().delete(member.member_id);
            
            // Update room viewer count
            if let Some(mut room) = ctx.db.viewing_room().room_id().find(room_id) {
                room.current_viewers = room.current_viewers.saturating_sub(1);
                ctx.db.viewing_room().room_id().update(room.clone());
                
                spacetimedb::log::info!("Player {} left room {} ({})", player.username, room_id, room.room_name);
                
                // Check if room is now empty and delete it automatically
                if room.current_viewers == 0 {
                    // Double-check by counting actual members (in case of desync)
                    let member_count = ctx.db.room_member().iter()
                        .filter(|m| m.room_id == room_id)
                        .count();
                    
                    if member_count == 0 {
                        // Delete the empty room
                        ctx.db.viewing_room().room_id().delete(room_id);
                        spacetimedb::log::info!("🗑️ Auto-deleted empty room {} ({})", room_id, room.room_name);
                    } else {
                        spacetimedb::log::warn!("Room {} viewer count says 0 but {} members found, fixing count", room_id, member_count);
                        room.current_viewers = member_count as u32;
                        ctx.db.viewing_room().room_id().update(room);
                    }
                }
            }
        } else {
            spacetimedb::log::warn!("Player {} not found in room {}", player.username, room_id);
        }
    } else {
        spacetimedb::log::warn!("Leave room attempt from unregistered player {}", user_identity);
    }
}

#[spacetimedb::reducer]
pub fn update_room_stream_url(ctx: &ReducerContext, room_id: u64, new_stream_url: String) {
    let user_identity: Identity = ctx.sender;

    // Find the user's player data
    if let Some(player) = ctx.db.player().identity().find(user_identity) {
        // Check if user is a member of the room
        let member = ctx.db.room_member().iter()
            .find(|member| member.room_id == room_id && member.user_identity == user_identity);

        if let Some(member) = member {
            // Check if user is moderator or room creator
            let mut is_authorized = member.is_moderator;
            
            if !is_authorized {
                // Check if user is the room creator
                if let Some(room) = ctx.db.viewing_room().room_id().find(room_id) {
                    is_authorized = room.creator_identity == user_identity;
                }
            }

            if !is_authorized {
                spacetimedb::log::warn!("Player {} tried to change stream URL for room {} without authorization", player.username, room_id);
                return;
            }

            // Validate stream URL
            if let Err(error) = crate::validation::validate_stream_url(&new_stream_url) {
                spacetimedb::log::warn!("Invalid stream URL from player {}: {}", player.username, error);
                return;
            }
            let trimmed_url = new_stream_url.trim();

            // Update the room's stream URL
            if let Some(mut room) = ctx.db.viewing_room().room_id().find(room_id) {
                let old_url = room.stream_url.clone();
                let room_name = room.room_name.clone();
                room.stream_url = trimmed_url.to_string();
                ctx.db.viewing_room().room_id().update(room);
                
                spacetimedb::log::info!(
                    "📡 Stream URL updated for room {} ({}) by {}: {} -> {}", 
                    room_id, 
                    room_name,
                    player.username,
                    old_url,
                    trimmed_url
                );
            } else {
                spacetimedb::log::warn!("Room {} not found when trying to update stream URL", room_id);
            }
        } else {
            spacetimedb::log::warn!("Player {} is not a member of room {}", player.username, room_id);
        }
    } else {
        spacetimedb::log::warn!("Update stream URL attempt from unregistered player {}", user_identity);
    }
}

// --- PLAYBACK SYNCHRONIZATION REDUCERS ---

#[spacetimedb::reducer]
pub fn sync_playback_state(
    ctx: &ReducerContext, 
    room_id: u64, 
    is_playing: bool, 
    playback_position: f64
) {
    let sender_identity = ctx.sender;
    
    // Find the room
    let mut room = match ctx.db.viewing_room().room_id().find(room_id) {
        Some(room) => room,
        None => {
            spacetimedb::log::warn!("Attempted to sync playback for non-existent room {}", room_id);
            return;
        }
    };
    
    // Check if user is a member of the room
    let is_member = ctx.db.room_member().iter()
        .any(|member| member.room_id == room_id && member.user_identity == sender_identity);
    
    if !is_member {
        spacetimedb::log::warn!("User {} tried to sync playback for room {} but is not a member", sender_identity, room_id);
        return;
    }
    
    // For now, any member can control playback (later we can add moderator-only logic)
    // In a full implementation, we'd check if user is moderator:
    // let is_moderator = ctx.db.room_member().iter()
    //     .any(|member| member.room_id == room_id && member.user_identity == sender_identity && member.is_moderator);
    
    // Update playback state
    room.is_playing = is_playing;
    room.playback_position = playback_position;
    room.last_sync_time = ctx.timestamp;
    
    let final_is_playing = room.is_playing; // Save before moving
    let final_position = room.playback_position; // Save before moving
    
    ctx.db.viewing_room().room_id().update(room);
    
    spacetimedb::log::info!(
        "🎬 Playback synced for room {}: {} at {:.2}s by user {}", 
        room_id, 
        if final_is_playing { "PLAYING" } else { "PAUSED" }, 
        final_position,
        sender_identity
    );
}

#[spacetimedb::reducer]
pub fn toggle_playback(ctx: &ReducerContext, room_id: u64) {
    let sender_identity = ctx.sender;
    
    // Find the room
    let mut room = match ctx.db.viewing_room().room_id().find(room_id) {
        Some(room) => room,
        None => {
            spacetimedb::log::warn!("Attempted to toggle playback for non-existent room {}", room_id);
            return;
        }
    };
    
    // Check if user is a member of the room
    let is_member = ctx.db.room_member().iter()
        .any(|member| member.room_id == room_id && member.user_identity == sender_identity);
    
    if !is_member {
        spacetimedb::log::warn!("User {} tried to toggle playback for room {} but is not a member", sender_identity, room_id);
        return;
    }
    
    // Toggle play/pause state
    room.is_playing = !room.is_playing;
    room.last_sync_time = ctx.timestamp;
    
    let final_is_playing = room.is_playing; // Save before moving
    
    ctx.db.viewing_room().room_id().update(room);
    
    spacetimedb::log::info!(
        "🎬 Playback toggled for room {}: {} by user {}", 
        room_id, 
        if final_is_playing { "PLAYING" } else { "PAUSED" }, 
        sender_identity
    );
}

// --- SMART SPAWNING SYSTEM ---
// Calculate optimal spawn position for collaborative viewing
fn calculate_optimal_spawn_position(player_count: usize) -> Vector3 {
    // Screen is now at [24, 8, -115] in GameScene.tsx
    // Players should spawn in a semicircle facing the screen
    
    const SCREEN_POSITION_X: f32 = 24.0;
    const SCREEN_POSITION_Z: f32 = -115.0;
    const VIEWING_DISTANCE: f32 = 25.0; // Distance from screen for optimal viewing
    const SEMICIRCLE_RADIUS: f32 = 12.0; // Radius of the semicircle
    
    if player_count == 0 {
        // First player: center position, optimal viewing (in front of screen)
        return Vector3 { 
            x: SCREEN_POSITION_X, 
            y: 1.0, 
            z: SCREEN_POSITION_Z + VIEWING_DISTANCE  // In front of screen
        };
    }
    
    // Calculate angle for semicircle positioning
    // Distribute players in a 120-degree arc (better than full 180°)
    let max_angle = std::f32::consts::PI * 0.66; // 120 degrees
    let players_per_side = (player_count as f32 / 2.0).ceil() as usize;
    
    // Determine if this is a left or right side spawn
    let side_index = player_count / 2;
    let is_left_side = player_count % 2 == 1;
    
    // Calculate angle offset from center
    let angle_step = max_angle / (players_per_side.max(1) as f32);
    let angle_offset = (side_index as f32 + 1.0) * angle_step;
    let final_angle = if is_left_side { -angle_offset } else { angle_offset };
    
    // Calculate position on semicircle (in front of screen)
    let spawn_x = SCREEN_POSITION_X + final_angle.sin() * SEMICIRCLE_RADIUS;
    let spawn_z = SCREEN_POSITION_Z + VIEWING_DISTANCE + final_angle.cos() * SEMICIRCLE_RADIUS;
    
    Vector3 {
        x: spawn_x,
        y: 1.0,
        z: spawn_z,
    }
}

// Calculate spawn position with collision avoidance
fn get_safe_spawn_position(ctx: &ReducerContext, proposed_position: Vector3) -> Vector3 {
    const MIN_DISTANCE: f32 = 2.5; // Minimum distance between players
    const MAX_ATTEMPTS: i32 = 10;
    
    let mut final_position = proposed_position.clone();
    
    for attempt in 0..MAX_ATTEMPTS {
        let mut collision_detected = false;
        
        // Check collision with existing players
        for existing_player in ctx.db.player().iter() {
            let distance = ((final_position.x - existing_player.position.x).powi(2) + 
                           (final_position.z - existing_player.position.z).powi(2)).sqrt();
            
            if distance < MIN_DISTANCE {
                collision_detected = true;
                break;
            }
        }
        
        if !collision_detected {
            return final_position; // Found safe position
        }
        
        // Adjust position slightly for next attempt
        let angle_offset = (attempt as f32) * 0.5; // Rotate by 30 degrees each attempt
        final_position.x += angle_offset.cos() * 1.0;
        final_position.z += angle_offset.sin() * 1.0;
    }
    
    // Fallback: return proposed position if no safe spot found
    proposed_position
}

// Redistribute remaining players after someone leaves
fn redistribute_players_positions(ctx: &ReducerContext) {
    let remaining_players: Vec<_> = ctx.db.player().iter().collect();
    
    if remaining_players.len() <= 1 {
        return; // No need to redistribute single player or empty room
    }
    
    spacetimedb::log::info!("Redistributing {} players for optimal viewing", remaining_players.len());
    
    // Calculate new positions for all remaining players
    for (index, mut player) in remaining_players.into_iter().enumerate() {
        let new_position = calculate_optimal_spawn_position(index);
        let safe_position = get_safe_spawn_position_excluding_self(ctx, new_position, &player.identity);
        
        if (player.position.x - safe_position.x).abs() > 1.0 || 
           (player.position.z - safe_position.z).abs() > 1.0 {
            let username = player.username.clone(); // Save username before moving player
            player.position = safe_position.clone();
            ctx.db.player().identity().update(player);
            spacetimedb::log::info!(
                "Redistributed player {} to position ({:.2}, {:.2}, {:.2})", 
                username, safe_position.x, safe_position.y, safe_position.z
            );
        }
    }
}

// Helper function to avoid collision with self during redistribution
fn get_safe_spawn_position_excluding_self(
    ctx: &ReducerContext, 
    proposed_position: Vector3, 
    exclude_identity: &Identity
) -> Vector3 {
    const MIN_DISTANCE: f32 = 2.5;
    const MAX_ATTEMPTS: i32 = 8;
    
    let mut final_position = proposed_position.clone();
    
    for attempt in 0..MAX_ATTEMPTS {
        let mut collision_detected = false;
        
        for existing_player in ctx.db.player().iter() {
            if existing_player.identity == *exclude_identity {
                continue; // Skip self
            }
            
            let distance = ((final_position.x - existing_player.position.x).powi(2) + 
                           (final_position.z - existing_player.position.z).powi(2)).sqrt();
            
            if distance < MIN_DISTANCE {
                collision_detected = true;
                break;
            }
        }
        
        if !collision_detected {
            return final_position;
        }
        
        let angle_offset = (attempt as f32) * 0.4;
        final_position.x += angle_offset.cos() * 0.8;
        final_position.z += angle_offset.sin() * 0.8;
    }
    
    proposed_position
}

// --- CUSTOMIZATION SYSTEM REDUCERS ---

// Helper function for JSON validation
fn validate_color_scheme(colors: &str) -> Result<(), String> {
    if colors.is_empty() || colors == "{}" {
        return Ok(());
    }
    serde_json::from_str::<HashMap<String, String>>(colors)
        .map_err(|_| "Format couleur invalide".to_string())?;
    Ok(())
}

fn validate_accessories(accessories: &str) -> Result<(), String> {
    if accessories.is_empty() || accessories == "[]" {
        return Ok(());
    }
    let parsed: Vec<serde_json::Value> = serde_json::from_str(accessories)
        .map_err(|_| "Format accessoires invalide".to_string())?;
    
    if parsed.len() > 10 {
        return Err("Trop d'accessoires (maximum 10)".to_string());
    }
    Ok(())
}

fn validate_equipped_emotes(equipped_emotes: &str) -> Result<(), String> {
    if equipped_emotes.is_empty() || equipped_emotes == "[]" {
        return Ok(());
    }
    let parsed: Vec<String> = serde_json::from_str(equipped_emotes)
        .map_err(|_| "Format emotes équipées invalide".to_string())?;
    
    if parsed.len() > 6 {
        return Err("Trop d'emotes équipées (maximum 6)".to_string());
    }
    
    // Validation des noms d'emotes (optionnel - on peut être permissif)
    for emote in &parsed {
        if emote.is_empty() || emote.len() > 50 {
            return Err("Nom d'emote invalide".to_string());
        }
    }
    
    Ok(())
}

#[spacetimedb::reducer]
pub fn initialize_player_customization(
    ctx: &ReducerContext,
    discord_id: String,
) -> Result<(), String> {
    let identity = ctx.sender;
    let trimmed_discord_id = discord_id.trim();
    
    // Vérifier si la personnalisation existe déjà pour ce Discord ID
    if ctx.db.player_customization().discord_id().find(trimmed_discord_id.to_string()).is_some() {
        spacetimedb::log::info!("Customization already exists for Discord ID: {}", trimmed_discord_id);
        return Ok(()); // Déjà initialisé
    }
    
    // Récupérer le character class depuis PlayerData (choix utilisateur)
    let skin_id = ctx.db.player().identity().find(identity)
        .map(|player| player.character_class.clone())
        .or_else(|| {
            // Fallback vers discord_user.preferred_character_class si PlayerData n'existe pas encore
            ctx.db.discord_user().iter()
                .find(|du| du.spacetime_identity == identity)
                .map(|du| du.preferred_character_class.clone())
        })
        .unwrap_or_else(|| "erika".to_string());
    
    // Créer la personnalisation initiale avec Discord ID comme clé
    let customization = PlayerCustomization {
        discord_id: trimmed_discord_id.to_string(),
        current_identity: identity,
        skin_id,
        color_scheme: "{}".to_string(),
        aura_effect: "none".to_string(),
        aura_color: "#ffffff".to_string(),
        aura_intensity: 0.5,
        accessories: "[]".to_string(),
        emotes_owned: "[\"wave\", \"clapping\", \"victory\", \"thinking\", \"dance\"]".to_string(), // 5 emotes gratuites de base
        equipped_emotes: "[]".to_string(), // Emotes vides par défaut - la roue utilisera ses 5 emotes gratuites
        familiars_owned: "[]".to_string(), // Aucun familier acheté par défaut
        active_familiar: "{}".to_string(), // Aucun familier actif par défaut
        virtual_currency: 100, // Bonus de départ
        last_currency_earned: ctx.timestamp,
        currency_cap: 10000,
        max_accessories: 10,
    };
    
    ctx.db.player_customization().insert(customization);
    
    // Enregistrer la transaction initiale (toujours avec l'Identity pour l'historique)
    let transaction = CurrencyTransaction {
        transaction_id: 0,
        identity,
        amount: 100,
        reason: "initial_bonus".to_string(),
        timestamp: ctx.timestamp,
        balance_after: 100,
    };
    ctx.db.currency_transaction().insert(transaction);
    
    spacetimedb::log::info!("✅ Initialized customization for Discord user: {}", trimmed_discord_id);
    Ok(())
}

#[spacetimedb::reducer]
pub fn update_player_customization(
    ctx: &ReducerContext,
    skin_id: Option<String>,
    color_scheme: Option<String>,
    aura_effect: Option<String>,
    aura_color: Option<String>,
    aura_intensity: Option<f32>,
    accessories: Option<String>,
    equipped_emotes: Option<String>,
    active_familiar: Option<String>,
) -> Result<(), String> {
    let identity = ctx.sender;
    
    log::info!("🔧 update_player_customization called with: skin_id={:?}, accessories={:?}, active_familiar={:?}", 
        skin_id, accessories, active_familiar);
    
    // Validation des inputs
    if let Some(ref colors) = color_scheme {
        validate_color_scheme(colors)?;
    }
    
    if let Some(ref acc) = accessories {
        validate_accessories(acc)?;
    }
    
    if let Some(ref emotes) = equipped_emotes {
        validate_equipped_emotes(emotes)?;
    }
    
    if let Some(intensity) = aura_intensity {
        if intensity < 0.0 || intensity > 1.0 {
            return Err("Intensité d'aura invalide (0.0-1.0)".to_string());
        }
    }
    
    if let Some(ref aura) = aura_effect {
        let valid_auras = [
            "none", "fire", "ice", "electric", "shadow", "light",  // Effets classiques
            "plasma", "void", "cosmic", "divine", "inferno", "frost", "toxic", "lightning"  // Nouveaux effets avancés
        ];
        if !valid_auras.contains(&aura.as_str()) {
            return Err("Effet d'aura invalide".to_string());
        }
    }
    
    // Trouver la personnalisation par Discord ID
    let discord_id = ctx.db.discord_user().iter()
        .find(|du| du.spacetime_identity == identity)
        .map(|du| du.discord_id.clone())
        .unwrap_or_default();
    
    spacetimedb::log::info!("🔍 DEBUG: Found discord_id='{}' for identity={}", discord_id, identity);
    
    let mut customization = match ctx.db.player_customization().discord_id().find(discord_id.clone()) {
        Some(mut c) => {
            // Mettre à jour l'identity actuelle
            c.current_identity = identity;
            c
        },
        None => {
            // Initialiser d'abord
            initialize_player_customization(ctx, discord_id.clone())?;
            ctx.db.player_customization().discord_id().find(discord_id.clone())
                .ok_or("Impossible de créer la personnalisation")?
        }
    };
    
    // Appliquer les changements
    if let Some(skin) = skin_id {
        spacetimedb::log::info!("🎨 DEBUG: Changing skin from '{}' to '{}'", customization.skin_id, skin);
        customization.skin_id = skin;
    }
    if let Some(colors) = color_scheme {
        customization.color_scheme = colors;
    }
    if let Some(aura) = aura_effect {
        customization.aura_effect = aura;
    }
    if let Some(aura_color) = aura_color {
        customization.aura_color = aura_color;
    }
    if let Some(intensity) = aura_intensity {
        customization.aura_intensity = intensity;
    }
    if let Some(acc) = accessories {
        customization.accessories = acc;
    }
    if let Some(emotes) = equipped_emotes {
        customization.equipped_emotes = emotes;
    }
    if let Some(familiar) = active_familiar {
        spacetimedb::log::info!("🔧 Processing active_familiar: '{}', is_empty: {}", familiar, familiar.is_empty());
        customization.active_familiar = familiar.clone();
        
        // Si on active un familier, créer aussi l'accessory pour l'affichage
        if !familiar.is_empty() && familiar != "{}" {
            // Parser le familier pour créer l'accessory
            match serde_json::from_str::<serde_json::Value>(&familiar) {
                Ok(familiar_json) => {
                    // Vérifier que le familier a un type valide
                    if let Some(familiar_type) = familiar_json.get("type").and_then(|t| t.as_str()) {
                        if !familiar_type.is_empty() {
                            let familiar_with_id = serde_json::json!({
                                "id": format!("{}-{}", familiar_type, ctx.timestamp.to_micros_since_unix_epoch() / 1000),
                                "type": familiar_type,
                                "size": 1,
                                "position": {"x": 0, "y": 0, "z": 0},
                                "behavior": "orbit"
                            });
                            
                            customization.accessories = serde_json::to_string(&vec![familiar_with_id])
                                .unwrap_or_else(|_| "[]".to_string());
                            
                            spacetimedb::log::info!("🔧 Created accessory for familiar: {}", customization.accessories);
                        } else {
                            // Type vide, traiter comme rappel
                            customization.accessories = "[]".to_string();
                            spacetimedb::log::info!("🔧 Cleared accessories (empty familiar type)");
                        }
                    } else {
                        // Pas de type ou type invalide, traiter comme rappel
                        customization.accessories = "[]".to_string();
                        spacetimedb::log::info!("🔧 Cleared accessories (no familiar type)");
                    }
                },
                Err(_) => {
                    spacetimedb::log::warn!("Failed to parse familiar JSON: {}", familiar);
                    customization.accessories = "[]".to_string();
                }
            }
        } else {
            // Si on rappelle le familier (vide ou "{}"), vider les accessories
            customization.accessories = "[]".to_string();
            spacetimedb::log::info!("🔧 Cleared accessories (familiar recalled)");
        }
    }
    
    // Log les données avant l'update pour éviter le borrowing after move
    let final_skin_id = customization.skin_id.clone();
    let final_accessories = customization.accessories.clone();
    let final_active_familiar = customization.active_familiar.clone();
    
    // Éviter erreur de cache: delete puis insert au lieu d'update
    ctx.db.player_customization().discord_id().delete(discord_id.clone());
    ctx.db.player_customization().insert(customization);
    
    spacetimedb::log::info!("🔧 Updated customization for player {}: skin_id={}, accessories={}, active_familiar={}", 
                           identity, final_skin_id, final_accessories, final_active_familiar);
    Ok(())
}

// Helper function to get user info from either player or discord_user table
fn get_user_info(ctx: &ReducerContext, identity: Identity) -> Option<(String, bool)> {
    // Try player table first
    if let Some(player) = ctx.db.player().identity().find(identity) {
        return Some((player.username.clone(), false)); // (username, is_discord_only)
    }
    
    // Fallback to discord_user table - chercher par n'importe quelle identity associée
    for discord_user in ctx.db.discord_user().iter() {
        // Vérifier si cette identity correspond à cet utilisateur Discord
        if discord_user.spacetime_identity == identity {
            return Some((discord_user.discord_username.clone(), true)); // (username, is_discord_only)
        }
    }
    
    // Si pas trouvé, afficher debug pour comprendre pourquoi
    spacetimedb::log::warn!("get_user_info: Identity {} not found in player or discord_user tables", identity);
    None
}


#[spacetimedb::reducer]
pub fn purchase_emote(ctx: &ReducerContext, emote_id: u64) -> Result<(), String> {
    let identity = ctx.sender;
    
    // Vérifier que l'emote existe et est disponible
    let emote = ctx.db.emote_shop().emote_id().find(emote_id)
        .ok_or("Emote non trouvée")?;
    
    if !emote.is_available {
        return Err("Emote non disponible".to_string());
    }
    
    // Récupérer la personnalisation par Discord ID (même logique que update_player_customization)
    let discord_id = ctx.db.discord_user().iter()
        .find(|du| du.spacetime_identity == identity)
        .map(|du| du.discord_id.clone())
        .unwrap_or_default();
    
    if discord_id.is_empty() {
        spacetimedb::log::warn!("Purchase emote attempt from non-Discord user {}", identity);
        return Err("Seuls les utilisateurs Discord peuvent acheter des emotes".to_string());
    }
    
    spacetimedb::log::info!("Discord user {} purchasing emote '{}'", discord_id, emote.emote_name);
    
    let mut customization = ctx.db.player_customization().discord_id().find(discord_id.clone())
        .ok_or("Personnalisation non trouvée")?;
    
    // Vérifier la monnaie (juste avant la déduction)
    if customization.virtual_currency < emote.price {
        return Err(format!("Monnaie insuffisante: {} requis, {} disponible", 
                          emote.price, customization.virtual_currency));
    }
    
    // Vérifier si l'emote est déjà possédée
    let mut emotes_owned: Vec<String> = serde_json::from_str(&customization.emotes_owned)
        .unwrap_or_default();
    
    if emotes_owned.contains(&emote.emote_name) {
        return Err("Emote déjà possédée".to_string());
    }
    
    // Effectuer l'achat
    customization.virtual_currency -= emote.price;
    emotes_owned.push(emote.emote_name.clone());
    customization.emotes_owned = serde_json::to_string(&emotes_owned)
        .map_err(|_| "Erreur de sérialisation emotes")?;
    
    let balance_after = customization.virtual_currency;
    
    // Éviter erreur de cache: delete puis insert au lieu d'update
    ctx.db.player_customization().discord_id().delete(discord_id.clone());
    ctx.db.player_customization().insert(customization);
    
    // Discord user purchase (will persist)
    spacetimedb::log::info!("Discord user {} purchased emote '{}' - will persist", discord_id, emote.emote_name);
    
    // Enregistrer la transaction
    let transaction = CurrencyTransaction {
        transaction_id: 0,
        identity,
        amount: -(emote.price as i32),
        reason: format!("emote_purchase:{}", emote.emote_name),
        timestamp: ctx.timestamp,
        balance_after,
    };
    ctx.db.currency_transaction().insert(transaction);
    
    spacetimedb::log::info!("Player {} purchased emote {} for {} coins", 
                           identity, emote.emote_name, emote.price);
    Ok(())
}

#[spacetimedb::reducer]
pub fn earn_currency(ctx: &ReducerContext, amount: u32, reason: String) -> Result<(), String> {
    let identity = ctx.sender;
    
    if amount == 0 || amount > 1000 {
        return Err("Montant invalide".to_string());
    }
    
    let discord_id = ctx.db.discord_user().iter()
        .find(|du| du.spacetime_identity == identity)
        .map(|du| du.discord_id.clone())
        .ok_or("Utilisateur Discord non trouvé")?;
        
    let mut customization = ctx.db.player_customization().discord_id().find(discord_id.clone())
        .ok_or("Personnalisation non trouvée")?;
    
    // Vérifier le plafond
    let new_balance = customization.virtual_currency.saturating_add(amount);
    if new_balance > customization.currency_cap {
        return Err(format!("Plafond atteint: {} maximum", customization.currency_cap));
    }
    
    customization.virtual_currency = new_balance;
    customization.last_currency_earned = ctx.timestamp;
    
    // Éviter erreur de cache: delete puis insert au lieu d'update
    ctx.db.player_customization().discord_id().delete(discord_id.clone());
    ctx.db.player_customization().insert(customization);
    
    // Enregistrer la transaction
    let transaction = CurrencyTransaction {
        transaction_id: 0,
        identity,
        amount: amount as i32,
        reason,
        timestamp: ctx.timestamp,
        balance_after: new_balance,
    };
    ctx.db.currency_transaction().insert(transaction);
    
    spacetimedb::log::info!("Player {} earned {} coins", identity, amount);
    Ok(())
}

#[spacetimedb::reducer]
pub fn get_daily_currency(ctx: &ReducerContext) -> Result<(), String> {
    let identity = ctx.sender;
    
    let discord_id = ctx.db.discord_user().iter()
        .find(|du| du.spacetime_identity == identity)
        .map(|du| du.discord_id.clone())
        .ok_or("Utilisateur Discord non trouvé")?;
        
    let customization = ctx.db.player_customization().discord_id().find(discord_id)
        .ok_or("Personnalisation non trouvée")?;
    
    // Vérification simple de la dernière récompense (24h)
    // Note: TimeStamp arithmetic simplifiée
    let now = ctx.timestamp;
    let last_earned = customization.last_currency_earned;
    
    // Simplification: vérifier si c'est un timestamp différent (pas de calcul complexe)
    if last_earned.to_micros_since_unix_epoch() == now.to_micros_since_unix_epoch() {
        return Err("Récompense quotidienne déjà réclamée".to_string());
    }
    
    earn_currency(ctx, 50, "daily_login".to_string())
}

#[spacetimedb::reducer]
pub fn populate_emote_shop(ctx: &ReducerContext) -> Result<(), String> {
    // Ce reducer peut être appelé par un admin pour peupler la boutique
    let identity = ctx.sender;
    
    // Vérification simple d'admin (peut être améliorée)
    let player = ctx.db.player().identity().find(identity)
        .ok_or("Joueur non trouvé")?;
    
    // Pour l'instant, permettre à tout le monde de peupler (à restreindre plus tard)
    spacetimedb::log::info!("Populating emote shop by {}", player.username);
    
    let emotes = vec![
        ("kawai", "dance", 50, "common", "Expression mignonne et adorable"),
        ("cheering", "reaction", 50, "common", "Applaudir et encourager"),
        ("beakDance", "dance", 50, "rare", "Danse inspirée des oiseaux"),
        ("sillyDance", "dance", 50, "common", "Danse amusante et décalée"),
        ("capeoeira", "dance", 50, "epic", "Art martial brésilien dansé"),
    ];
    
    for (name, category, price, rarity, description) in emotes {
        // Vérifier si l'emote existe déjà
        let exists = ctx.db.emote_shop().iter()
            .any(|e| e.emote_name == name);
        
        if !exists {
            let emote = EmoteShop {
                emote_id: 0,
                emote_name: name.to_string(),
                emote_file: format!("/models/emotes/{}.fbx", name),
                price,
                category: category.to_string(),
                is_available: true,
                rarity: rarity.to_string(),
                description: description.to_string(),
            };
            ctx.db.emote_shop().insert(emote);
        }
    }
    
    spacetimedb::log::info!("Emote shop populated successfully");
    Ok(())
}

#[spacetimedb::reducer]
pub fn migrate_existing_players_to_customization(ctx: &ReducerContext) -> Result<(), String> {
    let identity = ctx.sender;
    
    // Vérification simple d'admin (à améliorer plus tard)
    let player = ctx.db.player().identity().find(identity)
        .ok_or("Joueur non trouvé")?;
    
    spacetimedb::log::info!("Starting migration of existing players by {}", player.username);
    
    let mut migrated_count = 0;
    let mut skipped_count = 0;
    
    // Migrer tous les joueurs actifs
    for player in ctx.db.player().iter() {
        // Récupérer le Discord ID si disponible, sinon créer un ID de migration
        let discord_id = ctx.db.discord_user().iter()
            .find(|du| du.spacetime_identity == player.identity)
            .map(|du| du.discord_id.clone())
            .unwrap_or_else(|| format!("migrated_{}", player.identity.to_hex()));
        
        // Vérifier si ce Discord ID a déjà une personnalisation
        if ctx.db.player_customization().discord_id().find(discord_id.clone()).is_some() {
            skipped_count += 1;
            continue;
        }
        
        // Créer la personnalisation basée sur le character_class existant
        let customization = PlayerCustomization {
            discord_id: discord_id.clone(),
            current_identity: player.identity,
            skin_id: player.character_class.clone(),
            color_scheme: format!(r#"{{"main": "{}"}}"#, player.color), // Migrer la couleur existante
            aura_effect: "none".to_string(),
            aura_color: "#ffffff".to_string(),
            aura_intensity: 0.5,
            accessories: "[]".to_string(),
            emotes_owned: "[\"wave\", \"clapping\", \"victory\", \"thinking\", \"dance\"]".to_string(), // 5 emotes gratuites de base
            equipped_emotes: "[]".to_string(), // Emotes vides par défaut - la roue utilisera ses 5 emotes gratuites
            familiars_owned: "[]".to_string(), // Aucun familier acheté par défaut
            active_familiar: "{}".to_string(), // Aucun familier actif par défaut
            virtual_currency: 250, // Bonus pour les joueurs existants
            last_currency_earned: ctx.timestamp,
            currency_cap: 10000,
            max_accessories: 10,
        };
        
        ctx.db.player_customization().insert(customization);
        
        // Enregistrer la transaction de migration
        let transaction = CurrencyTransaction {
            transaction_id: 0,
            identity: player.identity,
            amount: 250,
            reason: "migration_bonus".to_string(),
            timestamp: ctx.timestamp,
            balance_after: 250,
        };
        ctx.db.currency_transaction().insert(transaction);
        
        migrated_count += 1;
    }
    
    // Migrer également les joueurs déconnectés
    for logged_out_player in ctx.db.logged_out_player().iter() {
        // Récupérer le Discord ID si disponible, sinon créer un ID de migration
        let discord_id = ctx.db.discord_user().iter()
            .find(|du| du.spacetime_identity == logged_out_player.identity)
            .map(|du| du.discord_id.clone())
            .unwrap_or_else(|| format!("migrated_{}", logged_out_player.identity.to_hex()));
        
        // Vérifier si ce Discord ID a déjà une personnalisation
        if ctx.db.player_customization().discord_id().find(discord_id.clone()).is_some() {
            skipped_count += 1;
            continue;
        }
        
        // Créer la personnalisation basée sur le character_class existant
        let customization = PlayerCustomization {
            discord_id: discord_id.clone(),
            current_identity: logged_out_player.identity,
            skin_id: logged_out_player.character_class.clone(),
            color_scheme: "{}".to_string(), // Pas de couleur pour les joueurs déconnectés
            aura_effect: "none".to_string(),
            aura_color: "#ffffff".to_string(),
            aura_intensity: 0.5,
            accessories: "[]".to_string(),
            emotes_owned: "[\"wave\", \"clapping\", \"victory\", \"thinking\", \"dance\"]".to_string(), // 5 emotes gratuites de base
            equipped_emotes: "[]".to_string(), // Emotes vides par défaut - la roue utilisera ses 5 emotes gratuites
            familiars_owned: "[]".to_string(), // Aucun familier acheté par défaut
            active_familiar: "{}".to_string(), // Aucun familier actif par défaut
            virtual_currency: 200, // Bonus réduit pour les joueurs déconnectés
            last_currency_earned: ctx.timestamp,
            currency_cap: 10000,
            max_accessories: 10,
        };
        
        ctx.db.player_customization().insert(customization);
        
        // Enregistrer la transaction de migration
        let transaction = CurrencyTransaction {
            transaction_id: 0,
            identity: logged_out_player.identity,
            amount: 200,
            reason: "migration_bonus_offline".to_string(),
            timestamp: ctx.timestamp,
            balance_after: 200,
        };
        ctx.db.currency_transaction().insert(transaction);
        
        migrated_count += 1;
    }
    
    spacetimedb::log::info!(
        "Migration completed: {} players migrated, {} skipped (already had customization)", 
        migrated_count, skipped_count
    );
    
    Ok(())
}

// --- ADVANCED MODERATION REDUCERS ---

#[spacetimedb::reducer]
pub fn promote_user(ctx: &ReducerContext, room_id: u64, target_username: String) {
    let moderator_identity = ctx.sender;
    
    // Only room creator can promote users
    if !is_room_creator(ctx, room_id, moderator_identity) {
        spacetimedb::log::warn!("User {} attempted to promote without creator permissions", moderator_identity);
        return;
    }
    
    // Find target user
    let target_player = match find_player_by_username(ctx, &target_username) {
        Some(player) => player,
        None => {
            spacetimedb::log::warn!("Promote target user '{}' not found", target_username);
            return;
        }
    };
    
    // Update user to moderator
    let mut members: Vec<_> = ctx.db.room_member().iter()
        .filter(|m| m.room_id == room_id && m.user_identity == target_player.identity)
        .collect();
    
    if let Some(mut member) = members.pop() {
        member.is_moderator = true;
        ctx.db.room_member().member_id().update(member);
        
        spacetimedb::log::info!(
            "👑 User {} promoted to moderator in room {} by room creator", 
            target_username, room_id
        );
    }
}

#[spacetimedb::reducer]
pub fn demote_user(ctx: &ReducerContext, room_id: u64, target_username: String) {
    let moderator_identity = ctx.sender;
    
    // Only room creator can demote users
    if !is_room_creator(ctx, room_id, moderator_identity) {
        spacetimedb::log::warn!("User {} attempted to demote without creator permissions", moderator_identity);
        return;
    }
    
    // Find target user
    let target_player = match find_player_by_username(ctx, &target_username) {
        Some(player) => player,
        None => {
            spacetimedb::log::warn!("Demote target user '{}' not found", target_username);
            return;
        }
    };
    
    // Update user to regular member
    let mut members: Vec<_> = ctx.db.room_member().iter()
        .filter(|m| m.room_id == room_id && m.user_identity == target_player.identity)
        .collect();
    
    if let Some(mut member) = members.pop() {
        member.is_moderator = false;
        ctx.db.room_member().member_id().update(member);
        
        spacetimedb::log::info!(
            "👤 User {} demoted from moderator in room {} by room creator", 
            target_username, room_id
        );
    }
}

// --- MODERATION HELPER FUNCTIONS ---


fn is_room_creator(ctx: &ReducerContext, room_id: u64, user_identity: Identity) -> bool {
    ctx.db.viewing_room().room_id().find(room_id)
        .map(|room| room.creator_identity == user_identity)
        .unwrap_or(false)
}

fn find_player_by_username(ctx: &ReducerContext, username: &str) -> Option<PlayerData> {
    for player in ctx.db.player().iter() {
        if player.username == username {
            return Some(player);
        }
    }
    None
}



// --- SKIN CHANGE REDUCER ---

#[spacetimedb::reducer]
pub fn change_player_skin(ctx: &ReducerContext, new_skin: String) -> Result<(), String> {
    let player_identity = ctx.sender;
    spacetimedb::log::info!("Player {} requesting skin change to: {}", player_identity, new_skin);
    
    // Validate skin type
    if new_skin != "Paladin" && new_skin != "Wizard" && new_skin != "Erika" && new_skin != "Vampire" && new_skin != "iBot" && new_skin != "Viking" && new_skin != "Ezreal" {
        return Err("Invalid skin type. Must be 'Paladin', 'Wizard', 'Erika', 'Vampire', 'iBot', 'Viking', or 'Ezreal'".to_string());
    }
    
    // Find the player
    let mut player = ctx.db.player().identity().find(player_identity)
        .ok_or("Player not found")?;
    
    // Check if the skin is already the current one
    if player.character_class == new_skin {
        return Ok(()); // No change needed
    }
    
    // Update the character class (skin)
    player.character_class = new_skin.clone();
    
    // Update the player in the database
    ctx.db.player().identity().update(player);
    
    // NOUVEAU: Sauvegarder le skin dans discord_user si l'utilisateur est lié à Discord
    if let Some(mut discord_user) = ctx.db.discord_user().iter()
        .find(|du| du.spacetime_identity == player_identity) {
        discord_user.preferred_character_class = new_skin.clone();
        ctx.db.discord_user().id().update(discord_user);
        spacetimedb::log::info!("Updated Discord user preferred skin to: {}", new_skin);
    }
    
    spacetimedb::log::info!("Player {} skin changed to: {}", player_identity, new_skin);
    Ok(())
}

// NEW: Discord OAuth registration reducer
#[spacetimedb::reducer]
pub fn register_player_discord(
    ctx: &ReducerContext,
    discord_id: String,
    discord_username: String,
    discord_discriminator: String,
    discord_avatar: String,
    character_class: String,
) {
    spacetimedb::log::info!("🚨🚨🚨 EMERGENCY DEBUG: register_player_discord called! 🚨🚨🚨");
    spacetimedb::log::info!("🔥 SERVER: register_player_discord called with data: ID={}, Username={}, Avatar={}", discord_id, discord_username, discord_avatar);
    
    let player_identity: Identity = ctx.sender;
    
    // Validation des données Discord
    let trimmed_discord_id = discord_id.trim();
    let trimmed_username = discord_username.trim();
    
    if trimmed_discord_id.is_empty() || trimmed_username.is_empty() {
        spacetimedb::log::warn!("Invalid Discord data from player {}: empty ID or username", player_identity);
        return;
    }
    
    // Vérifier si ce Discord ID existe déjà (reconnexion possible)
    let existing_discord_user = ctx.db.discord_user().iter()
        .find(|du| du.discord_id == trimmed_discord_id);
    
    spacetimedb::log::info!("🔥 SERVER: Searching for existing Discord user with ID: {}", trimmed_discord_id);
    
    if let Some(discord_user) = existing_discord_user {
        // Utilisateur Discord existant - reconnexion
        spacetimedb::log::info!("🔄 RECONNEXION: Discord user {} found, updating current session", trimmed_discord_id);
        
        // Vérifier si ce joueur est déjà actif
        if ctx.db.player().identity().find(player_identity).is_some() {
            spacetimedb::log::warn!("Player {} is already active.", player_identity);
            return;
        }
        
        // CORRECTION: Mettre à jour l'identity de session dans discord_user
        // C'est essentiel pour que update_player_customization trouve l'utilisateur
        
        // Mettre à jour directement le champ spacetime_identity
        let mut updated_discord_user = discord_user.clone();
        updated_discord_user.spacetime_identity = player_identity;
        updated_discord_user.last_login = ctx.timestamp;
        
        // Delete et insert pour éviter les erreurs de cache
        ctx.db.discord_user().id().delete(discord_user.id);
        ctx.db.discord_user().insert(updated_discord_user);
        
        spacetimedb::log::info!("✅ RECONNEXION: Identity updated from {} to {}", 
                               discord_user.spacetime_identity, player_identity);
        
        // Utiliser le skin sauvegardé au lieu de recalculer
        let character_class = discord_user.preferred_character_class.clone();
        let player_count = ctx.db.player().iter().count();
        let colors = ["cyan", "magenta", "yellow", "lightgreen", "white", "orange"];
        let assigned_color = colors[player_count % colors.len()].to_string();
        let proposed_spawn = calculate_optimal_spawn_position(player_count);
        let spawn_position = get_safe_spawn_position(ctx, proposed_spawn);
        
        let default_input = InputState {
            forward: false, backward: false, left: false, right: false,
            sprint: false, jump: false, attack: false, cast_spell: false,
            sequence: 0
        };
        
        let rejoining_player = PlayerData {
            identity: player_identity,
            username: trimmed_username.to_string(),
            character_class,
            position: spawn_position,
            rotation: Vector3 { x: 0.0, y: 0.0, z: 0.0 },
            health: 100,
            max_health: 100,
            mana: 100,
            max_mana: 100,
            current_animation: "idle".to_string(),
            is_moving: false,
            is_running: false,
            is_attacking: false,
            is_casting: false,
            last_input_seq: 0,
            input: default_input,
            color: assigned_color,
            last_input_timestamp: ctx.timestamp,
            last_chat_timestamp: ctx.timestamp,
            emote: EmoteState {
                current_emote: "".to_string(),
                is_emoting: false,
            },
        };
        
        ctx.db.player().insert(rejoining_player);
        
        spacetimedb::log::info!("Discord player {} reconnected successfully", trimmed_username);
        return;
    }
    
    // Vérifier si ce joueur est déjà enregistré (nouvelle connexion)
    if ctx.db.player().identity().find(player_identity).is_some() {
        spacetimedb::log::warn!("Player {} is already active.", player_identity);
        return;
    }
    
    spacetimedb::log::info!("🔥 SERVER: NOUVELLE CONNEXION - Creating new Discord user for {}", trimmed_username);
    spacetimedb::log::info!(
        "Registering Discord player {} ({}#{}) with identity {}",
        trimmed_username,
        trimmed_username,
        discord_discriminator,
        player_identity
    );
    
    // Utiliser la classe de personnage fournie par le client, avec fallback si vide
    let final_character_class = if character_class.trim().is_empty() {
        map_discord_to_character_class(&trimmed_username)
    } else {
        character_class.trim().to_string()
    };
    
    // Calculer la position et couleur
    let player_count = ctx.db.player().iter().count();
    let colors = ["cyan", "magenta", "yellow", "lightgreen", "white", "orange"];
    let assigned_color = colors[player_count % colors.len()].to_string();
    
    let proposed_spawn = calculate_optimal_spawn_position(player_count);
    let spawn_position = get_safe_spawn_position(ctx, proposed_spawn);
    
    // Créer l'entrée Discord
    spacetimedb::log::info!("🔥 SERVER: About to create discord_user entry");
    let discord_user = DiscordUser {
        id: 0, // Auto-increment
        discord_id: trimmed_discord_id.to_string(),
        discord_username: trimmed_username.to_string(),
        discord_discriminator: discord_discriminator.trim().to_string(),
        discord_avatar: discord_avatar.trim().to_string(),
        spacetime_identity: player_identity,
        created_at: ctx.timestamp,
        last_login: ctx.timestamp,
        preferred_character_class: final_character_class.clone(), // Sauvegarder le skin initial
    };
    ctx.db.discord_user().insert(discord_user);
    spacetimedb::log::info!("🔥 SERVER: discord_user inserted successfully!");
    
    // Créer le joueur avec les données Discord
    let default_input = InputState {
        forward: false, backward: false, left: false, right: false,
        sprint: false, jump: false, attack: false, cast_spell: false,
        sequence: 0
    };
    
    let player = PlayerData {
        identity: player_identity,
        username: trimmed_username.to_string(),
        character_class: final_character_class,
        position: spawn_position,
        rotation: Vector3 { x: 0.0, y: 0.0, z: 0.0 },
        health: 100,
        max_health: 100,
        mana: 100,
        max_mana: 100,
        current_animation: "idle".to_string(),
        is_moving: false,
        is_running: false,
        is_attacking: false,
        is_casting: false,
        last_input_seq: 0,
        input: default_input,
        color: assigned_color,
        last_input_timestamp: ctx.timestamp,
        last_chat_timestamp: ctx.timestamp,
        emote: EmoteState {
            current_emote: "".to_string(),
            is_emoting: false,
        },
    };
    
    ctx.db.player().insert(player);
    
    spacetimedb::log::info!("Discord player {} registered successfully", trimmed_username);
}

// --- SECURE AUTHENTICATION REDUCERS ---

/// Generate OAuth state for CSRF protection
/// The generated state is stored in auth_state table and can be retrieved by the client
#[spacetimedb::reducer]
pub fn generate_oauth_state(ctx: &ReducerContext, redirect_uri: String, client_info: String) {
    // Generate secure random state using SpacetimeDB's RNG
    let mut rng = ctx.rng();
    let state: String = (0..32)
        .map(|_| rng.gen::<u8>())
        .map(|b| format!("{:02x}", b))
        .collect();
    
    // Store state with expiration (5 minutes)
    let auth_state = AuthState {
        state: state.clone(),
        created_at: ctx.timestamp,
        expires_at: ctx.timestamp.add(Duration::from_secs(300)),
        redirect_uri,
        client_info,
    };
    
    ctx.db.auth_state().insert(auth_state);
    spacetimedb::log::info!("OAuth state generated: {}", state);
}

/// Exchange Discord authorization code for tokens (server-side only)
#[spacetimedb::reducer]
pub fn exchange_discord_code(
    ctx: &ReducerContext,
    _code: String,
    state: String,
    _ip_address: String,
    _user_agent: String
) -> Result<(), String> {
    // Verify state exists and hasn't expired
    let auth_state = ctx.db.auth_state()
        .state()
        .find(&state)
        .ok_or("Invalid or expired state")?;
    
    if auth_state.expires_at < ctx.timestamp {
        ctx.db.auth_state().state().delete(&state);
        return Err("State expired".to_string());
    }
    
    // Clean up used state
    ctx.db.auth_state().state().delete(&state);
    
    // NOTE: Actual Discord API call would happen in a separate service
    // This reducer just validates the request
    // The actual token exchange should be done by a secure backend service
    
    spacetimedb::log::info!("OAuth code exchange validated for state: {}", state);
    Ok(())
}

/// Create authenticated session after successful OAuth
#[spacetimedb::reducer]
pub fn create_auth_session(
    ctx: &ReducerContext,
    discord_id: String,
    discord_username: String,
    discord_discriminator: String,
    discord_avatar: String,
    session_token: String,
    access_token_hash: String,
    refresh_token_hash: String,
    ip_address: String,
    user_agent: String
) -> Result<(), String> {
    // Check if user exists or create new
    let _discord_user = match ctx.db.discord_user()
        .iter()
        .find(|u| u.discord_id == discord_id) {
        Some(mut user) => {
            // Update existing user
            user.discord_username = discord_username.clone();
            user.discord_discriminator = discord_discriminator;
            user.discord_avatar = discord_avatar;
            user.last_login = ctx.timestamp;
            ctx.db.discord_user().id().update(user.clone());
            user
        },
        None => {
            // Create new user
            let new_user = DiscordUser {
                id: 0, // auto-increment
                discord_id: discord_id.clone(),
                discord_username: discord_username.clone(),
                discord_discriminator,
                discord_avatar,
                spacetime_identity: ctx.sender,
                created_at: ctx.timestamp,
                last_login: ctx.timestamp,
                preferred_character_class: "paladin".to_string(),
            };
            ctx.db.discord_user().insert(new_user).clone()
        }
    };
    
    // Create session
    let session = AuthSession {
        id: 0, // auto-increment
        session_token,
        identity: ctx.sender,
        discord_id,
        access_token_hash,
        refresh_token_hash,
        created_at: ctx.timestamp,
        expires_at: ctx.timestamp.add(Duration::from_secs(86400 * 7)), // 7 days
        last_activity: ctx.timestamp,
        ip_address,
        user_agent,
    };
    
    ctx.db.auth_session().insert(session);
    
    spacetimedb::log::info!("Auth session created for Discord user: {}", discord_username);
    Ok(())
}

/// Validate and refresh session
#[spacetimedb::reducer]
pub fn validate_session(ctx: &ReducerContext, session_token: String) -> Result<(), String> {
    let session = ctx.db.auth_session()
        .iter()
        .find(|s| s.session_token == session_token)
        .ok_or("Session not found")?;
    
    if session.expires_at < ctx.timestamp {
        // Session expired, clean up
        ctx.db.auth_session().id().delete(session.id);
        return Err("Session expired".to_string());
    }
    
    // Update last activity
    let mut updated_session = session.clone();
    updated_session.last_activity = ctx.timestamp;
    ctx.db.auth_session().id().update(updated_session);
    
    spacetimedb::log::info!("Session validated and updated");
    Ok(())
}

/// Logout and clean up session
#[spacetimedb::reducer]
pub fn logout(ctx: &ReducerContext, session_token: String) -> Result<(), String> {
    let session = ctx.db.auth_session()
        .iter()
        .find(|s| s.session_token == session_token)
        .ok_or("Session not found")?;
    
    ctx.db.auth_session().id().delete(session.id);
    
    spacetimedb::log::info!("User logged out, session deleted");
    Ok(())
}

/// Rate limiting check - call this before performing actions
#[spacetimedb::reducer]
pub fn check_rate_limit(ctx: &ReducerContext, action: String) -> Result<(), String> {
    let key = format!("{}:{}", ctx.sender.to_hex(), action);
    let window_duration = Duration::from_secs(60); // 1 minute window
    let max_requests = match action.as_str() {
        "chat" => 30,
        "move" => 120,
        "auth" => 5,
        _ => 60,
    };
    
    let now = ctx.timestamp;
    let window_start = now - window_duration;
    
    match ctx.db.rate_limit().key().find(&key) {
        Some(mut limit) => {
            if limit.window_start < window_start {
                // New window
                limit.count = 1;
                limit.window_start = now;
                limit.last_request = now;
                ctx.db.rate_limit().key().update(limit);
                spacetimedb::log::debug!("Rate limit reset for {}: {}", action, key);
                Ok(())
            } else if limit.count >= max_requests {
                // Rate limit exceeded
                spacetimedb::log::warn!("Rate limit exceeded for {}: {} ({})", ctx.sender, action, limit.count);
                Err(format!("Rate limit exceeded for action: {}", action))
            } else {
                // Increment counter
                let count = limit.count + 1;
                limit.count = count;
                limit.last_request = now;
                ctx.db.rate_limit().key().update(limit);
                spacetimedb::log::debug!("Rate limit check passed for {}: {} ({}/{})", action, key, count, max_requests);
                Ok(())
            }
        },
        None => {
            // First request
            let limit = RateLimit {
                key: key.clone(),
                count: 1,
                window_start: now,
                last_request: now,
            };
            ctx.db.rate_limit().insert(limit);
            spacetimedb::log::debug!("Rate limit initialized for {}: {}", action, key);
            Ok(())
        }
    }
}

// Fonction de mapping Discord username vers character class
fn map_discord_to_character_class(discord_username: &str) -> String {
    // Mapping basé sur des mots-clés dans le nom Discord
    let username_lower = discord_username.to_lowercase();
    
    if username_lower.contains("wizard") || username_lower.contains("mage") || username_lower.contains("magic") {
        "Wizard".to_string()
    } else if username_lower.contains("paladin") || username_lower.contains("knight") || username_lower.contains("holy") {
        "Paladin".to_string()
    } else if username_lower.contains("vampire") || username_lower.contains("dark") || username_lower.contains("blood") {
        "Vampire".to_string()
    } else if username_lower.contains("viking") || username_lower.contains("warrior") || username_lower.contains("berserker") {
        "Viking".to_string()
    } else if username_lower.contains("erika") || username_lower.contains("archer") || username_lower.contains("ranger") {
        "Erika".to_string()
    } else if username_lower.contains("bot") || username_lower.contains("robot") || username_lower.contains("cyber") {
        "iBot".to_string()
    } else {
        // Par défaut, alterner entre Wizard et Paladin basé sur la longueur du nom
        if discord_username.len() % 2 == 0 {
            "Wizard".to_string()
        } else {
            "Paladin".to_string()
        }
    }
}

#[spacetimedb::reducer]
pub fn equip_emote(ctx: &ReducerContext, emote_name: String, slot_to_replace: Option<String>) -> Result<(), String> {
    let identity = ctx.sender;
    
    // Récupérer la personnalisation
    let discord_id = ctx.db.discord_user().iter()
        .find(|du| du.spacetime_identity == identity)
        .map(|du| du.discord_id.clone())
        .ok_or("Utilisateur Discord non trouvé")?;
        
    let mut customization = ctx.db.player_customization().discord_id().find(discord_id.clone())
        .ok_or("Personnalisation non trouvée")?;
    
    // Parser les emotes possédées et équipées
    let emotes_owned: Vec<String> = serde_json::from_str(&customization.emotes_owned)
        .unwrap_or_default();
    let mut equipped_emotes: Vec<String> = serde_json::from_str(&customization.equipped_emotes)
        .unwrap_or_default();
    
    // Vérifier que l'emote est possédée
    if !emotes_owned.contains(&emote_name) {
        return Err("Emote non possédée".to_string());
    }
    
    // Vérifier que l'emote n'est pas déjà équipée
    if equipped_emotes.contains(&emote_name) {
        return Err("Emote déjà équipée".to_string());
    }
    
    // Si la roue est pleine (6 emotes max)
    if equipped_emotes.len() >= 6 {
        if let Some(slot_name) = slot_to_replace {
            // Remplacer l'emote spécifiée
            if let Some(pos) = equipped_emotes.iter().position(|x| *x == slot_name) {
                equipped_emotes[pos] = emote_name.clone();
            } else {
                return Err("Emote à remplacer non trouvée".to_string());
            }
        } else {
            return Err("Roue d'emotes pleine, spécifiez quelle emote remplacer".to_string());
        }
    } else {
        // Ajouter l'emote à la roue
        equipped_emotes.push(emote_name.clone());
    }
    
    // Sauvegarder les changements
    customization.equipped_emotes = serde_json::to_string(&equipped_emotes)
        .map_err(|_| "Erreur de sérialisation")?;
    
    // Éviter erreur de cache: delete puis insert au lieu d'update
    ctx.db.player_customization().discord_id().delete(discord_id.clone());
    ctx.db.player_customization().insert(customization);
    
    spacetimedb::log::info!("Player {} equipped emote '{}' in slot", identity, emote_name);
    Ok(())
}

#[spacetimedb::reducer]
pub fn unequip_emote(ctx: &ReducerContext, emote_name: String) -> Result<(), String> {
    let identity = ctx.sender;
    
    // Récupérer la personnalisation
    let discord_id = ctx.db.discord_user().iter()
        .find(|du| du.spacetime_identity == identity)
        .map(|du| du.discord_id.clone())
        .ok_or("Utilisateur Discord non trouvé")?;
        
    let mut customization = ctx.db.player_customization().discord_id().find(discord_id.clone())
        .ok_or("Personnalisation non trouvée")?;
    
    // Parser les emotes équipées
    let mut equipped_emotes: Vec<String> = serde_json::from_str(&customization.equipped_emotes)
        .unwrap_or_default();
    
    // Retirer l'emote de la roue
    if let Some(pos) = equipped_emotes.iter().position(|x| *x == emote_name) {
        equipped_emotes.remove(pos);
    } else {
        return Err("Emote non équipée".to_string());
    }
    
    // Sauvegarder les changements
    customization.equipped_emotes = serde_json::to_string(&equipped_emotes)
        .map_err(|_| "Erreur de sérialisation")?;
    
    // Éviter erreur de cache: delete puis insert au lieu d'update
    ctx.db.player_customization().discord_id().delete(discord_id.clone());
    ctx.db.player_customization().insert(customization);
    
    spacetimedb::log::info!("Player {} unequipped emote '{}'", identity, emote_name);
    Ok(())
}

// NEW: Emote reducer
#[spacetimedb::reducer]
pub fn trigger_emote(ctx: &ReducerContext, emote_name: String) {
    if let Some(mut player) = ctx.db.player().identity().find(ctx.sender) {
        // Update emote state
        player.emote = EmoteState {
            current_emote: emote_name.clone(),
            is_emoting: !emote_name.is_empty(),
        };
        ctx.db.player().identity().update(player);
        spacetimedb::log::info!("Player {} triggered emote: {}", ctx.sender, emote_name);
        
    } else {
        spacetimedb::log::warn!("Player {} not found for emote trigger", ctx.sender);
    }
} 

// FAMILIAR SYSTEM REDUCERS

#[spacetimedb::reducer]
pub fn purchase_familiar(ctx: &ReducerContext, familiar_type: String) -> Result<(), String> {
    let identity = ctx.sender;
    
    spacetimedb::log::info!("Purchase familiar attempt: {} for type {}", identity, familiar_type);
    
    // Vérifier que l'utilisateur est connecté avec Discord
    let discord_id = ctx.db.discord_user().iter()
        .find(|du| du.spacetime_identity == identity)
        .map(|du| du.discord_id.clone())
        .unwrap_or_default();
    
    if discord_id.is_empty() {
        spacetimedb::log::warn!("Purchase familiar attempt from non-Discord user {}", identity);
        return Err("Seuls les utilisateurs Discord peuvent acheter des familiers".to_string());
    }
    
    // Récupérer la personnalisation
    let mut customization = ctx.db.player_customization().discord_id().find(discord_id.clone())
        .ok_or("Personnalisation non trouvée")?;
    
    // Vérifier les familiers valides
    let valid_familiars = ["bird", "demonDeLave", "electricOrb", "elfe", "renardDeGlace", "sireneWater"];
    if !valid_familiars.contains(&familiar_type.as_str()) {
        return Err("Type de familier invalide".to_string());
    }
    
    // Vérifier si le familier n'est pas déjà acheté
    let familiars_owned: Vec<String> = serde_json::from_str(&customization.familiars_owned)
        .map_err(|_| "Erreur de désérialisation des familiers possédés")?;
    
    if familiars_owned.contains(&familiar_type) {
        return Err("Familier déjà possédé".to_string());
    }
    
    // Vérifier les WatchCoins (prix fixe: 100)
    let familiar_price = 100u32;
    if customization.virtual_currency < familiar_price {
        return Err(format!("WatchCoins insuffisants. Requis: {}, Disponible: {}", 
                          familiar_price, customization.virtual_currency));
    }
    
    // Déduire les WatchCoins
    customization.virtual_currency -= familiar_price;
    
    // Ajouter le familier aux familiers possédés
    let mut updated_familiars = familiars_owned;
    updated_familiars.push(familiar_type.clone());
    customization.familiars_owned = serde_json::to_string(&updated_familiars)
        .map_err(|_| "Erreur de sérialisation")?;
    
    // Sauvegarder les changements - pattern cohérent avec le reste du code
    ctx.db.player_customization().discord_id().delete(discord_id.clone());
    ctx.db.player_customization().insert(customization);
    
    spacetimedb::log::info!("Player {} purchased familiar '{}' for {} WatchCoins", 
                           identity, familiar_type, familiar_price);
    Ok(())
}

#[spacetimedb::reducer]
pub fn set_active_familiar(ctx: &ReducerContext, familiar_data: String) -> Result<(), String> {
    let identity = ctx.sender;
    
    spacetimedb::log::info!("🚨 SET_ACTIVE_FAMILIAR ENTRY POINT - identity={}, data_length={}", identity, familiar_data.len());
    spacetimedb::log::info!("🔮 SET_ACTIVE_FAMILIAR CALLED: identity={}, data={}", identity, familiar_data);
    
    // Vérifier que l'utilisateur est connecté avec Discord
    let discord_id = ctx.db.discord_user().iter()
        .find(|du| du.spacetime_identity == identity)
        .map(|du| du.discord_id.clone())
        .unwrap_or_default();
    
    if discord_id.is_empty() {
        return Err("Seuls les utilisateurs Discord peuvent équiper des familiers".to_string());
    }
    
    // Récupérer la personnalisation
    let mut customization = ctx.db.player_customization().discord_id().find(discord_id.clone())
        .ok_or("Personnalisation non trouvée")?;
    
    // Si familiar_data est vide ou "{}", désactiver le familier
    if familiar_data.is_empty() || familiar_data == "{}" {
        spacetimedb::log::info!("🔔 RECALL FAMILIAR - Player {} is recalling their familiar", identity);
        customization.active_familiar = "{}".to_string();
        // Vider aussi les accessories pour désactiver l'affichage
        customization.accessories = "[]".to_string();
        spacetimedb::log::info!("🔔 RECALL FAMILIAR - Set active_familiar='{{}}', accessories='[]'");
        spacetimedb::log::info!("Player {} recalled their active familiar", identity);
    } else {
        // Valider le JSON du familier
        let familiar_json: serde_json::Value = serde_json::from_str(&familiar_data)
            .map_err(|_| "Format de familier invalide")?;
        
        // Vérifier que le type de familier est possédé
        if let Some(familiar_type) = familiar_json.get("type").and_then(|t| t.as_str()) {
            spacetimedb::log::info!("🔍 Checking ownership for familiar type: {}", familiar_type);
            let familiars_owned: Vec<String> = serde_json::from_str(&customization.familiars_owned)
                .map_err(|_| "Erreur de désérialisation des familiers possédés")?;
            
            spacetimedb::log::info!("🔍 Player owns familiars: {:?}", familiars_owned);
            
            if !familiars_owned.contains(&familiar_type.to_string()) {
                spacetimedb::log::warn!("❌ Familiar '{}' not owned by player", familiar_type);
                return Err("Familier non possédé".to_string());
            }
            
            spacetimedb::log::info!("✅ Familiar '{}' is owned, proceeding with invocation", familiar_type);
        } else {
            spacetimedb::log::warn!("❌ No familiar type found in data: {}", familiar_data);
            return Err("Type de familier manquant".to_string());
        }
        
        // Récupérer les valeurs du JSON de manière sûre
        let familiar_type = familiar_json.get("type").and_then(|t| t.as_str()).unwrap_or("unknown");
        let familiar_size = familiar_json.get("size").and_then(|s| s.as_f64()).unwrap_or(1.0);
        let familiar_behavior = familiar_json.get("behavior").and_then(|b| b.as_str()).unwrap_or("orbit");
        
        // Créer un objet familier avec un ID unique pour les accessories
        let familiar_with_id = serde_json::json!({
            "id": format!("{}-{}", familiar_type, ctx.timestamp.to_micros_since_unix_epoch() / 1000),
            "type": familiar_type,
            "size": familiar_size,
            "position": {"x": 0, "y": 0, "z": 0},
            "behavior": familiar_behavior
        });
        
        spacetimedb::log::info!("🔧 Created familiar_with_id: {}", familiar_with_id);
        
        // Mettre à jour active_familiar pour la logique
        customization.active_familiar = familiar_data;
        
        // Mettre à jour accessories pour l'affichage (un seul familier actif)
        customization.accessories = serde_json::to_string(&vec![familiar_with_id])
            .map_err(|e| {
                spacetimedb::log::error!("❌ Erreur de sérialisation accessories: {}", e);
                "Erreur de sérialisation accessories"
            })?;
            
        spacetimedb::log::info!("🔧 Accessories serialized: {}", customization.accessories);
        
        spacetimedb::log::info!("Player {} invoked familiar '{}' - will appear in game", 
                               identity, familiar_json.get("type").unwrap());
    }
    
    // Forcer la détection de changement avec un timestamp
    customization.last_currency_earned = ctx.timestamp;
    
    // Sauvegarder avec update() au lieu de delete()+insert() pour meilleure synchronisation
    spacetimedb::log::info!("🔄 Updating player_customization: active_familiar={}, accessories={}", 
                           customization.active_familiar, customization.accessories);
    
    // Utiliser la même méthode que update_player_customization: delete puis insert
    ctx.db.player_customization().discord_id().delete(discord_id.clone());
    ctx.db.player_customization().insert(customization);
    
    spacetimedb::log::info!("🔄 PlayerCustomization updated with timestamp: {}", ctx.timestamp.to_micros_since_unix_epoch());
    
    spacetimedb::log::info!("Player {} set active familiar", identity);
    Ok(())
}

// --- FRIENDS SYSTEM REDUCERS ---

#[spacetimedb::reducer]
pub fn send_friend_request(ctx: &ReducerContext, target_username: String, message: String) -> Result<(), String> {
    let sender_identity = ctx.sender;
    
    // Validation du message
    let trimmed_message = message.trim();
    if trimmed_message.len() > 500 {
        return Err("Message trop long (max 500 caractères)".to_string());
    }
    
    // Validation du username cible
    let trimmed_username = target_username.trim();
    if trimmed_username.is_empty() {
        return Err("Username requis".to_string());
    }
    
    // Trouver l'identity du joueur cible par son username
    let target_identity = ctx.db.player().iter()
        .find(|player| player.username == trimmed_username)
        .map(|player| player.identity)
        .ok_or_else(|| format!("Joueur '{}' introuvable", trimmed_username))?;
    
    // Vérifier qu'on n'essaie pas de s'ajouter soi-même
    if sender_identity == target_identity {
        return Err("Impossible de s'envoyer une demande d'amitié à soi-même".to_string());
    }
    
    // Vérifier qu'une amitié n'existe pas déjà (dans les deux sens)
    let existing_friendship = ctx.db.friendship().iter()
        .any(|f| (f.user_identity == sender_identity && f.friend_identity == target_identity) ||
                 (f.user_identity == target_identity && f.friend_identity == sender_identity));
    
    if existing_friendship {
        return Err("Une relation d'amitié existe déjà avec ce joueur".to_string());
    }
    
    // Vérifier qu'une demande en attente n'existe pas déjà (dans les deux sens)
    let existing_request = ctx.db.friend_request().iter()
        .any(|r| r.status == FriendRequestStatus::Pending && 
                ((r.from_identity == sender_identity && r.to_identity == target_identity) ||
                 (r.from_identity == target_identity && r.to_identity == sender_identity)));
    
    if existing_request {
        return Err("Une demande d'amitié est déjà en attente avec ce joueur".to_string());
    }
    
    // Créer la demande d'amitié
    let friend_request = FriendRequest {
        request_id: 0, // auto_inc
        from_identity: sender_identity,
        to_identity: target_identity,
        status: FriendRequestStatus::Pending,
        message: trimmed_message.to_string(),
        created_at: ctx.timestamp,
        responded_at: None,
    };
    
    ctx.db.friend_request().insert(friend_request);
    
    spacetimedb::log::info!("Friend request sent from {} to {}", sender_identity, target_identity);
    Ok(())
}

#[spacetimedb::reducer]
pub fn accept_friend_request(ctx: &ReducerContext, request_id: u64) -> Result<(), String> {
    let responder_identity = ctx.sender;
    
    // Trouver la demande d'amitié
    let mut friend_request = ctx.db.friend_request().request_id().find(request_id)
        .ok_or_else(|| "Demande d'amitié introuvable".to_string())?;
    
    // Vérifier que c'est bien le destinataire qui accepte
    if friend_request.to_identity != responder_identity {
        return Err("Vous ne pouvez accepter que vos propres demandes d'amitié".to_string());
    }
    
    // Vérifier que la demande est encore en attente
    if friend_request.status != FriendRequestStatus::Pending {
        return Err("Cette demande d'amitié n'est plus en attente".to_string());
    }
    
    // Vérifier qu'une amitié n'existe pas déjà (protection supplémentaire)
    let existing_friendship = ctx.db.friendship().iter()
        .any(|f| (f.user_identity == friend_request.from_identity && f.friend_identity == friend_request.to_identity) ||
                 (f.user_identity == friend_request.to_identity && f.friend_identity == friend_request.from_identity));
    
    if existing_friendship {
        return Err("Une relation d'amitié existe déjà entre ces joueurs".to_string());
    }
    
    // Sauvegarder les identities avant de consommer friend_request
    let from_identity = friend_request.from_identity;
    let to_identity = friend_request.to_identity;
    
    // Mettre à jour le statut de la demande
    friend_request.status = FriendRequestStatus::Accepted;
    friend_request.responded_at = Some(ctx.timestamp);
    
    // Utiliser update pour mettre à jour la demande
    ctx.db.friend_request().request_id().update(friend_request);
    
    // Créer la relation d'amitié bidirectionnelle (2 entrées pour faciliter les requêtes)
    let friendship1 = Friendship {
        friendship_id: 0, // auto_inc
        user_identity: from_identity,
        friend_identity: to_identity,
        status: FriendshipStatus::Active,
        created_at: ctx.timestamp,
        blocked_at: None,
        blocked_by: None,
    };
    
    let friendship2 = Friendship {
        friendship_id: 0, // auto_inc
        user_identity: to_identity,
        friend_identity: from_identity,
        status: FriendshipStatus::Active,
        created_at: ctx.timestamp,
        blocked_at: None,
        blocked_by: None,
    };
    
    ctx.db.friendship().insert(friendship1);
    ctx.db.friendship().insert(friendship2);
    
    spacetimedb::log::info!("Friendship created between {} and {}", from_identity, to_identity);
    Ok(())
}

#[spacetimedb::reducer]
pub fn reject_friend_request(ctx: &ReducerContext, request_id: u64) -> Result<(), String> {
    let responder_identity = ctx.sender;
    
    // Trouver la demande d'amitié
    let mut friend_request = ctx.db.friend_request().request_id().find(request_id)
        .ok_or_else(|| "Demande d'amitié introuvable".to_string())?;
    
    // Vérifier que c'est bien le destinataire qui rejette
    if friend_request.to_identity != responder_identity {
        return Err("Vous ne pouvez rejeter que vos propres demandes d'amitié".to_string());
    }
    
    // Vérifier que la demande est encore en attente
    if friend_request.status != FriendRequestStatus::Pending {
        return Err("Cette demande d'amitié n'est plus en attente".to_string());
    }
    
    // Mettre à jour le statut de la demande
    friend_request.status = FriendRequestStatus::Rejected;
    friend_request.responded_at = Some(ctx.timestamp);
    
    // Mettre à jour la demande dans la base de données
    ctx.db.friend_request().request_id().update(friend_request);
    
    spacetimedb::log::info!("Friend request {} rejected by {}", request_id, responder_identity);
    Ok(())
}

#[spacetimedb::reducer]
pub fn remove_friend(ctx: &ReducerContext, friend_username: String) -> Result<(), String> {
    let user_identity = ctx.sender;
    
    // Validation du username
    let trimmed_username = friend_username.trim();
    if trimmed_username.is_empty() {
        return Err("Username requis".to_string());
    }
    
    // Trouver l'identity de l'ami par son username
    let friend_identity = ctx.db.player().iter()
        .find(|player| player.username == trimmed_username)
        .map(|player| player.identity)
        .ok_or_else(|| format!("Joueur '{}' introuvable", trimmed_username))?;
    
    // Vérifier qu'on n'essaie pas de se supprimer soi-même
    if user_identity == friend_identity {
        return Err("Impossible de se supprimer soi-même de sa liste d'amis".to_string());
    }
    
    // Trouver les relations d'amitié bidirectionnelles
    let friendships_to_remove: Vec<_> = ctx.db.friendship().iter()
        .filter(|f| (f.user_identity == user_identity && f.friend_identity == friend_identity) ||
                   (f.user_identity == friend_identity && f.friend_identity == user_identity))
        .collect();
    
    if friendships_to_remove.is_empty() {
        return Err("Aucune relation d'amitié trouvée avec ce joueur".to_string());
    }
    
    // Supprimer toutes les relations d'amitié bidirectionnelles
    for friendship in friendships_to_remove {
        ctx.db.friendship().friendship_id().delete(friendship.friendship_id);
    }
    
    spacetimedb::log::info!("Friendship removed between {} and {}", user_identity, friend_identity);
    Ok(())
}
