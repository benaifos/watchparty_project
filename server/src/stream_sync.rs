// stream_sync.rs - Synchronisation des streams pour watch party
//
// Gère la synchronisation temporelle entre tous les viewers d'une salle
// - Synchronisation de la position de lecture (VODs)
// - Contrôles partagés pour les modérateurs
// - État de lecture partagé (play/pause)
// - Timestamps pour réactions synchronisées

use spacetimedb::{ReducerContext, Table, SpacetimeType, Identity};
use crate::ViewingRoom;

/// État de synchronisation d'un stream dans une salle
#[spacetimedb::table(name = stream_sync_state, public)]
pub struct StreamSyncState {
    #[unique]
    pub room_id: u64,
    pub is_playing: bool,
    pub current_time: f64,        // Position en secondes
    pub playback_rate: f32,       // Vitesse de lecture (1.0 = normal)
    pub last_sync_timestamp: u64,  // Pour calculer la dérive
    pub sync_master: String,      // Identity du modérateur qui contrôle
    pub stream_type: String,      // "live", "vod", "direct"
    pub total_duration: f64,      // Durée totale (pour VODs)
}

/// Événements de synchronisation
#[spacetimedb::table(name = sync_event, public)]
pub struct SyncEvent {
    #[auto_inc]
    pub event_id: u64,
    pub room_id: u64,
    pub event_type: String,       // "play", "pause", "seek", "speed"
    pub event_data: String,       // JSON avec détails
    pub triggered_by: String,     // Identity de qui a déclenché
    pub timestamp: u64,
}

/// Réactions synchronisées des viewers
#[spacetimedb::table(name = viewer_reaction, public)]
pub struct ViewerReaction {
    #[auto_inc]
    pub reaction_id: u64,
    pub room_id: u64,
    pub viewer_identity: String,
    pub reaction_type: String,    // "emoji", "message", "sound"
    pub reaction_data: String,    // Contenu de la réaction
    pub stream_timestamp: f64,    // Moment dans le stream
    pub created_at: u64,
}

/// Configuration de synchronisation par salle
#[derive(SpacetimeType, Clone, Debug)]
pub struct SyncConfig {
    pub sync_interval_ms: u32,    // Fréquence de resync
    pub max_drift_seconds: f32,   // Dérive max avant resync forcé
    pub allow_viewer_control: bool, // Viewers peuvent contrôler?
    pub reaction_cooldown_ms: u32, // Cooldown entre réactions
}

impl Default for SyncConfig {
    fn default() -> Self {
        Self {
            sync_interval_ms: 5000,      // Resync toutes les 5s
            max_drift_seconds: 2.0,      // Max 2s de dérive
            allow_viewer_control: false,  // Seuls les mods contrôlent
            reaction_cooldown_ms: 1000,   // 1 réaction/seconde
        }
    }
}

/// Initialise la synchronisation pour une salle
#[spacetimedb::reducer]
pub fn init_stream_sync(
    ctx: &ReducerContext,
    room_id: u64,
    stream_type: String,
) -> Result<(), String> {
    // Vérifier que la salle existe
    let room = ViewingRoom::find_by_room_id(&ctx.db, room_id)
        .ok_or("Room not found")?;
    
    // Vérifier que le demandeur est modérateur
    let sender_hex = ctx.sender.to_hex();
    let member = crate::RoomMember::filter_by_player_identity(&ctx.db, &sender_hex)
        .find(|m| m.room_id == room_id)
        .ok_or("Not a member of this room")?;
    
    if !member.is_moderator {
        return Err("Only moderators can initialize sync".to_string());
    }
    
    // Créer ou mettre à jour l'état de sync
    let sync_state = StreamSyncState {
        room_id,
        is_playing: false,
        current_time: 0.0,
        playback_rate: 1.0,
        last_sync_timestamp: ctx.timestamp,
        sync_master: sender_hex.clone(),
        stream_type,
        total_duration: 0.0,
    };
    
    StreamSyncState::upsert(&ctx.db, sync_state)?;
    
    // Logger l'événement
    SyncEvent::insert(&ctx.db, SyncEvent {
        event_id: 0,
        room_id,
        event_type: "init".to_string(),
        event_data: format!(r#"{{"stream_type":"{}"}}"#, sync_state.stream_type),
        triggered_by: sender_hex,
        timestamp: ctx.timestamp,
    })?;
    
    Ok(())
}

/// Contrôle play/pause partagé
#[spacetimedb::reducer]
pub fn control_playback(
    ctx: &ReducerContext,
    room_id: u64,
    action: String, // "play" ou "pause"
    current_time: f64,
) -> Result<(), String> {
    let sender_hex = ctx.sender.to_hex();
    
    // Vérifier les permissions
    let member = crate::RoomMember::filter_by_player_identity(&ctx.db, &sender_hex)
        .find(|m| m.room_id == room_id)
        .ok_or("Not a member of this room")?;
    
    // Récupérer l'état de sync
    let mut sync_state = StreamSyncState::find_by_room_id(&ctx.db, room_id)
        .ok_or("Sync not initialized for this room")?;
    
    // Vérifier permissions (mod ou sync master)
    if !member.is_moderator && sync_state.sync_master != sender_hex {
        return Err("No permission to control playback".to_string());
    }
    
    // Mettre à jour l'état
    match action.as_str() {
        "play" => {
            sync_state.is_playing = true;
            sync_state.current_time = current_time;
        },
        "pause" => {
            sync_state.is_playing = false;
            sync_state.current_time = current_time;
        },
        _ => return Err("Invalid action".to_string()),
    }
    
    sync_state.last_sync_timestamp = spacetimedb::timestamp();
    StreamSyncState::update(&ctx.db, sync_state)?;
    
    // Logger l'événement
    SyncEvent::insert(&ctx.db, SyncEvent {
        event_id: 0,
        room_id,
        event_type: action.clone(),
        event_data: format!(r#"{{"time":{}}}"#, current_time),
        triggered_by: sender_hex,
        timestamp: ctx.timestamp,
    })?;
    
    Ok(())
}

/// Seek synchronisé (sauter à un moment précis)
#[spacetimedb::reducer]
pub fn sync_seek(
    ctx: &ReducerContext,
    room_id: u64,
    seek_time: f64,
) -> Result<(), String> {
    let sender_hex = ctx.sender.to_hex();
    
    // Vérifications similaires...
    let member = crate::RoomMember::filter_by_player_identity(&ctx.db, &sender_hex)
        .find(|m| m.room_id == room_id)
        .ok_or("Not a member of this room")?;
    
    let mut sync_state = StreamSyncState::find_by_room_id(&ctx.db, room_id)
        .ok_or("Sync not initialized")?;
    
    if !member.is_moderator && sync_state.sync_master != sender_hex {
        return Err("No permission to seek".to_string());
    }
    
    // Valider le seek time
    if seek_time < 0.0 || (sync_state.total_duration > 0.0 && seek_time > sync_state.total_duration) {
        return Err("Invalid seek time".to_string());
    }
    
    sync_state.current_time = seek_time;
    sync_state.last_sync_timestamp = spacetimedb::timestamp();
    StreamSyncState::update(&ctx.db, sync_state)?;
    
    SyncEvent::insert(&ctx.db, SyncEvent {
        event_id: 0,
        room_id,
        event_type: "seek".to_string(),
        event_data: format!(r#"{{"seek_time":{}}}"#, seek_time),
        triggered_by: sender_hex,
        timestamp: ctx.timestamp,
    })?;
    
    Ok(())
}

/// Changer la vitesse de lecture
#[spacetimedb::reducer]
pub fn set_playback_speed(
    ctx: &ReducerContext,
    room_id: u64,
    speed: f32,
) -> Result<(), String> {
    let sender_hex = ctx.sender.to_hex();
    
    // Valider la vitesse
    if speed < 0.25 || speed > 2.0 {
        return Err("Speed must be between 0.25 and 2.0".to_string());
    }
    
    let member = crate::RoomMember::filter_by_player_identity(&ctx.db, &sender_hex)
        .find(|m| m.room_id == room_id)
        .ok_or("Not a member of this room")?;
    
    let mut sync_state = StreamSyncState::find_by_room_id(&ctx.db, room_id)
        .ok_or("Sync not initialized")?;
    
    if !member.is_moderator && sync_state.sync_master != sender_hex {
        return Err("No permission to change speed".to_string());
    }
    
    sync_state.playback_rate = speed;
    sync_state.last_sync_timestamp = spacetimedb::timestamp();
    StreamSyncState::update(&ctx.db, sync_state)?;
    
    SyncEvent::insert(&ctx.db, SyncEvent {
        event_id: 0,
        room_id,
        event_type: "speed".to_string(),
        event_data: format!(r#"{{"speed":{}}}"#, speed),
        triggered_by: sender_hex,
        timestamp: ctx.timestamp,
    })?;
    
    Ok(())
}

/// Envoyer une réaction synchronisée
#[spacetimedb::reducer]
pub fn send_viewer_reaction(
    ctx: &ReducerContext,
    room_id: u64,
    reaction_type: String,
    reaction_data: String,
) -> Result<(), String> {
    let sender_hex = ctx.sender.to_hex();
    
    // Vérifier membership
    let _member = crate::RoomMember::filter_by_player_identity(&ctx.db, &sender_hex)
        .find(|m| m.room_id == room_id)
        .ok_or("Not a member of this room")?;
    
    // Vérifier le cooldown (1 réaction par seconde)
    let one_second_ago = ctx.timestamp - 1000;
    let recent_reactions = ViewerReaction::filter_by_room_id(&ctx.db, room_id)
        .filter(|r| r.viewer_identity == sender_hex && r.created_at > one_second_ago)
        .count();
    
    if recent_reactions > 0 {
        return Err("Reaction cooldown active".to_string());
    }
    
    // Récupérer le timestamp actuel du stream
    let sync_state = StreamSyncState::find_by_room_id(&ctx.db, room_id)
        .ok_or("Sync not initialized")?;
    
    // Calculer le timestamp actuel en tenant compte du temps écoulé
    let elapsed_ms = ctx.timestamp - sync_state.last_sync_timestamp;
    let current_stream_time = if sync_state.is_playing {
        sync_state.current_time + (elapsed_ms as f64 / 1000.0) * sync_state.playback_rate as f64
    } else {
        sync_state.current_time
    };
    
    ViewerReaction::insert(&ctx.db, ViewerReaction {
        reaction_id: 0,
        room_id,
        viewer_identity: sender_hex,
        reaction_type,
        reaction_data,
        stream_timestamp: current_stream_time,
        created_at: ctx.timestamp,
    })?;
    
    Ok(())
}

/// Récupérer l'état de sync actuel avec calcul du temps
// TODO: SpacetimeDB reducers ne peuvent pas retourner de valeurs pour l'instant
// #[spacetimedb::reducer]
pub fn get_current_sync_state(
    ctx: &ReducerContext,
    room_id: u64,
) -> Result<String, String> {
    let sync_state = StreamSyncState::find_by_room_id(&ctx.db, room_id)
        .ok_or("Sync not initialized")?;
    
    // Calculer le temps actuel
    let elapsed_ms = ctx.timestamp - sync_state.last_sync_timestamp;
    let current_time = if sync_state.is_playing {
        sync_state.current_time + (elapsed_ms as f64 / 1000.0) * sync_state.playback_rate as f64
    } else {
        sync_state.current_time
    };
    
    // Récupérer les réactions récentes (dernières 5 secondes)
    let five_seconds_ago = current_time - 5.0;
    let recent_reactions: Vec<_> = ViewerReaction::filter_by_room_id(&ctx.db, room_id)
        .filter(|r| r.stream_timestamp >= five_seconds_ago)
        .map(|r| serde_json::json!({
            "type": r.reaction_type,
            "data": r.reaction_data,
            "timestamp": r.stream_timestamp,
            "viewer": r.viewer_identity,
        }))
        .collect();
    
    Ok(serde_json::json!({
        "is_playing": sync_state.is_playing,
        "current_time": current_time,
        "playback_rate": sync_state.playback_rate,
        "sync_master": sync_state.sync_master,
        "stream_type": sync_state.stream_type,
        "total_duration": sync_state.total_duration,
        "last_sync": sync_state.last_sync_timestamp,
        "recent_reactions": recent_reactions,
    }).to_string())
}

/// Nettoyer les vieilles réactions
#[spacetimedb::reducer]
pub fn cleanup_old_reactions(ctx: &ReducerContext, room_id: u64) -> Result<(), String> {
    let one_hour_ago = ctx.timestamp - 3600000;
    
    // Supprimer les réactions de plus d'une heure
    let old_reactions: Vec<_> = ViewerReaction::filter_by_room_id(&ctx.db, room_id)
        .filter(|r| r.created_at < one_hour_ago)
        .collect();
    
    for reaction in old_reactions {
        ViewerReaction::delete(&ctx.db, reaction);
    }
    
    Ok(())
}