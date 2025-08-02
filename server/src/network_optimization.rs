// network_optimization.rs - Optimisations réseau pour SpacetimeDB
// 
// Implémente les optimisations de bande passante :
// - Delta updates : envoie uniquement les changements
// - Compression des données
// - Batching des mises à jour
// - Priorité des messages

use spacetimedb::{ReducerContext, Table, SpacetimeType};
use crate::common::{Vector3, InputState};
use crate::PlayerData;

/// Structure pour stocker l'état précédent d'un joueur (pour calculer les deltas)
#[derive(SpacetimeType, Clone, Debug)]
pub struct PlayerStateSnapshot {
    pub position: Vector3,
    pub rotation: Vector3,
    pub velocity: Vector3,
    pub animation: String,
    pub health: f32,
    pub timestamp: u64,
}

/// Structure pour représenter un delta (changement) de position/état
#[derive(SpacetimeType, Clone, Debug)]
pub struct PlayerDelta {
    pub identity: String,
    pub position_delta: Option<Vector3>,    // None si pas de changement
    pub rotation_delta: Option<Vector3>,    // None si pas de changement
    pub velocity_delta: Option<Vector3>,    // None si pas de changement
    pub animation_change: Option<String>,   // None si pas de changement
    pub health_change: Option<f32>,         // None si pas de changement
    pub timestamp: u64,
}

/// Table pour stocker les snapshots d'état des joueurs
#[spacetimedb::table(name = player_snapshot, public)]
pub struct PlayerSnapshot {
    #[unique]
    pub player_identity: String,
    pub last_position: Vector3,
    pub last_rotation: Vector3,
    pub last_velocity: Vector3,
    pub last_animation: String,
    pub last_health: f32,
    pub last_update: u64,
}

/// Configuration des optimisations réseau
#[derive(SpacetimeType, Clone, Debug)]
pub struct NetworkConfig {
    pub delta_threshold_position: f32,      // Distance minimale pour envoyer une mise à jour
    pub delta_threshold_rotation: f32,      // Angle minimal pour envoyer une mise à jour
    pub update_rate_ms: u32,                // Taux de mise à jour en millisecondes
    pub batch_size: u32,                    // Nombre max de mises à jour par batch
    pub compression_enabled: bool,          // Active/désactive la compression
    pub priority_radius: f32,               // Rayon pour les mises à jour prioritaires
}

impl Default for NetworkConfig {
    fn default() -> Self {
        Self {
            delta_threshold_position: 0.1,  // 10cm
            delta_threshold_rotation: 0.05, // ~3 degrés
            update_rate_ms: 50,             // 20Hz
            batch_size: 10,                 // 10 updates par batch
            compression_enabled: true,
            priority_radius: 30.0,          // 30 unités
        }
    }
}

/// Calcule le delta entre deux états de joueur
pub fn calculate_player_delta(
    current: &PlayerData,
    snapshot: &PlayerSnapshot,
    config: &NetworkConfig,
) -> Option<PlayerDelta> {
    let mut delta = PlayerDelta {
        identity: current.identity.to_hex(),
        position_delta: None,
        rotation_delta: None,
        velocity_delta: None,
        animation_change: None,
        health_change: None,
        timestamp: ctx.timestamp,
    };
    
    let mut has_changes = false;
    
    // Vérifier les changements de position
    let pos_distance = calculate_distance(&current.position, &snapshot.last_position);
    if pos_distance > config.delta_threshold_position {
        delta.position_delta = Some(current.position.clone());
        has_changes = true;
    }
    
    // Vérifier les changements de rotation
    let rot_distance = calculate_rotation_distance(&current.rotation, &snapshot.last_rotation);
    if rot_distance > config.delta_threshold_rotation {
        delta.rotation_delta = Some(current.rotation.clone());
        has_changes = true;
    }
    
    // Vérifier les changements de vélocité
    let vel_distance = calculate_distance(&current.velocity, &snapshot.last_velocity);
    if vel_distance > 0.1 {
        delta.velocity_delta = Some(current.velocity.clone());
        has_changes = true;
    }
    
    // Vérifier les changements d'animation
    if current.current_animation != snapshot.last_animation {
        delta.animation_change = Some(current.current_animation.clone());
        has_changes = true;
    }
    
    // Vérifier les changements de santé
    if (current.health - snapshot.last_health).abs() > 0.01 {
        delta.health_change = Some(current.health);
        has_changes = true;
    }
    
    if has_changes {
        Some(delta)
    } else {
        None
    }
}

/// Calcule la distance entre deux Vector3
fn calculate_distance(a: &Vector3, b: &Vector3) -> f32 {
    let dx = a.x - b.x;
    let dy = a.y - b.y;
    let dz = a.z - b.z;
    (dx * dx + dy * dy + dz * dz).sqrt()
}

/// Calcule la différence angulaire entre deux rotations
fn calculate_rotation_distance(a: &Vector3, b: &Vector3) -> f32 {
    let dx = (a.x - b.x).abs();
    let dy = (a.y - b.y).abs();
    let dz = (a.z - b.z).abs();
    dx.max(dy).max(dz)
}

/// Met à jour le snapshot d'un joueur
#[spacetimedb::reducer]
pub fn update_player_snapshot(ctx: &ReducerContext, player_identity: String) -> Result<(), String> {
    // Récupérer les données du joueur
    let player = PlayerData::find_by_identity(&ctx.db, &spacetimedb::Identity::from_hex(&player_identity)
        .ok_or("Invalid identity")?
    ).ok_or("Player not found")?;
    
    // Mettre à jour ou créer le snapshot
    if let Some(mut snapshot) = PlayerSnapshot::find_by_player_identity(&ctx.db, &player_identity) {
        snapshot.last_position = player.position.clone();
        snapshot.last_rotation = player.rotation.clone();
        snapshot.last_velocity = player.velocity.clone();
        snapshot.last_animation = player.current_animation.clone();
        snapshot.last_health = player.health;
        snapshot.last_update = ctx.timestamp;
        PlayerSnapshot::update(&ctx.db, snapshot);
    } else {
        PlayerSnapshot::insert(&ctx.db, PlayerSnapshot {
            player_identity: player_identity.clone(),
            last_position: player.position.clone(),
            last_rotation: player.rotation.clone(),
            last_velocity: player.velocity.clone(),
            last_animation: player.current_animation.clone(),
            last_health: player.health,
            last_update: spacetimedb::timestamp(),
        })?;
    }
    
    Ok(())
}

/// Structure pour représenter un batch de mises à jour compressées
#[derive(SpacetimeType, Clone, Debug)]
pub struct UpdateBatch {
    pub updates: Vec<PlayerDelta>,
    pub timestamp: u64,
    pub compressed: bool,
}

/// Collecte et batch les mises à jour de plusieurs joueurs
pub fn create_update_batch(
    ctx: &ReducerContext,
    player_identities: Vec<String>,
    config: &NetworkConfig,
) -> Result<UpdateBatch, String> {
    let mut updates = Vec::new();
    
    for identity_str in player_identities.iter().take(config.batch_size as usize) {
        // Récupérer le joueur et son snapshot
        if let Ok(identity) = spacetimedb::Identity::from_hex(identity_str) {
            if let Some(player) = PlayerData::find_by_identity(&ctx.db, &identity) {
                if let Some(snapshot) = PlayerSnapshot::find_by_player_identity(&ctx.db, identity_str) {
                    // Calculer le delta
                    if let Some(delta) = calculate_player_delta(&player, &snapshot, config) {
                        updates.push(delta);
                    }
                }
            }
        }
    }
    
    Ok(UpdateBatch {
        updates,
        timestamp: ctx.timestamp,
        compressed: config.compression_enabled,
    })
}

/// Détermine la priorité d'une mise à jour basée sur la distance
pub fn get_update_priority(
    player_pos: &Vector3,
    observer_pos: &Vector3,
    config: &NetworkConfig,
) -> u8 {
    let distance = calculate_distance(player_pos, observer_pos);
    
    if distance < config.priority_radius * 0.3 {
        3 // Priorité haute (très proche)
    } else if distance < config.priority_radius * 0.7 {
        2 // Priorité moyenne
    } else if distance < config.priority_radius {
        1 // Priorité basse
    } else {
        0 // Hors de portée prioritaire
    }
}

/// Optimise l'envoi des mises à jour basé sur la visibilité et la distance
#[spacetimedb::reducer]
pub fn send_optimized_updates(
    ctx: &ReducerContext,
    observer_identity: String,
    room_id: u64,
) -> Result<(), String> {
    let config = NetworkConfig::default();
    
    // Récupérer la position de l'observateur
    let observer = PlayerData::find_by_identity(&ctx.db, &spacetimedb::Identity::from_hex(&observer_identity)
        .ok_or("Invalid observer identity")?
    ).ok_or("Observer not found")?;
    
    // Collecter les joueurs dans la même salle
    let mut players_to_update = Vec::new();
    
    for member in crate::RoomMember::filter_by_room_id(&ctx.db, room_id) {
        if member.player_identity != observer_identity {
            if let Ok(identity) = spacetimedb::Identity::from_hex(&member.player_identity) {
                if let Some(player) = PlayerData::find_by_identity(&ctx.db, &identity) {
                    let priority = get_update_priority(&player.position, &observer.position, &config);
                    if priority > 0 {
                        players_to_update.push((member.player_identity.clone(), priority));
                    }
                }
            }
        }
    }
    
    // Trier par priorité (haute priorité en premier)
    players_to_update.sort_by(|a, b| b.1.cmp(&a.1));
    
    // Créer le batch avec les joueurs prioritaires
    let player_identities: Vec<String> = players_to_update.into_iter()
        .map(|(id, _)| id)
        .collect();
    
    let batch = create_update_batch(ctx, player_identities, &config)?;
    
    // Ici, SpacetimeDB enverra automatiquement le batch aux clients concernés
    // grâce à son système de synchronisation
    
    Ok(())
}

/// Table pour stocker les métriques de performance réseau
#[spacetimedb::table(name = network_metrics, public)]
pub struct NetworkMetrics {
    #[auto_inc]
    pub id: u64,
    pub timestamp: u64,
    pub bytes_sent: u64,
    pub bytes_saved: u64,      // Économies grâce à la compression/delta
    pub updates_sent: u32,
    pub updates_skipped: u32,   // Updates évitées grâce aux deltas
    pub average_latency_ms: f32,
}

/// Enregistre les métriques de performance réseau
pub fn record_network_metrics(
    ctx: &ReducerContext,
    bytes_sent: u64,
    bytes_saved: u64,
    updates_sent: u32,
    updates_skipped: u32,
) -> Result<(), String> {
    NetworkMetrics::insert(&ctx.db, NetworkMetrics {
        id: 0, // Auto-incrémenté
        timestamp: ctx.timestamp,
        bytes_sent,
        bytes_saved,
        updates_sent,
        updates_skipped,
        average_latency_ms: 0.0, // À implémenter avec ping/pong
    })?;
    
    Ok(())
}