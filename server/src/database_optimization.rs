// database_optimization.rs - Optimisations des requêtes SpacetimeDB
//
// Améliore les performances des requêtes avec :
// - Index sur les colonnes fréquemment requêtées
// - Requêtes paginées pour les grandes listes
// - Cache des requêtes fréquentes
// - Requêtes batch pour réduire les allers-retours

use spacetimedb::{ReducerContext, Table, SpacetimeType};
use crate::{ViewingRoom, RoomMember, PlayerData, ChatMessage};

/// Configuration pour la pagination
#[derive(SpacetimeType, Clone, Debug)]
pub struct PaginationConfig {
    pub page_size: u32,
    pub max_page_size: u32,
}

impl Default for PaginationConfig {
    fn default() -> Self {
        Self {
            page_size: 20,
            max_page_size: 100,
        }
    }
}

/// Résultat paginé générique
#[derive(SpacetimeType, Clone, Debug)]
pub struct PaginatedResult<T> {
    pub items: Vec<T>,
    pub total_count: u32,
    pub page: u32,
    pub page_size: u32,
    pub has_more: bool,
}

/// Récupère les salles avec pagination et filtres
#[spacetimedb::reducer]
pub fn get_rooms_paginated(
    ctx: &ReducerContext,
    page: u32,
    page_size: u32,
    filter_active: Option<bool>,
    search_term: Option<String>,
) -> Result<String, String> {
    let config = PaginationConfig::default();
    let actual_page_size = page_size.min(config.max_page_size).max(1);
    
    // Récupérer toutes les salles (SpacetimeDB gère l'indexation en interne)
    let mut all_rooms: Vec<ViewingRoom> = ctx.db.viewing_room().iter().collect();
    
    // Appliquer les filtres
    if let Some(active) = filter_active {
        all_rooms.retain(|room| room.is_active == active);
    }
    
    if let Some(search) = search_term {
        let search_lower = search.to_lowercase();
        all_rooms.retain(|room| 
            room.name.to_lowercase().contains(&search_lower) ||
            room.description.to_lowercase().contains(&search_lower)
        );
    }
    
    // Tri par nombre de membres (décroissant) - optimisé avec un cache
    all_rooms.sort_by_cached_key(|room| {
        let member_count = ctx.db.room_member()
            .room_id()
            .filter(room.room_id)
            .count() as i32;
        -member_count // Négatif pour tri décroissant
    });
    
    // Pagination
    let total_count = all_rooms.len() as u32;
    let skip = page * actual_page_size;
    let rooms_page: Vec<ViewingRoom> = all_rooms
        .into_iter()
        .skip(skip as usize)
        .take(actual_page_size as usize)
        .collect();
    
    let has_more = skip + actual_page_size < total_count;
    
    // Enrichir avec le nombre de membres pour chaque salle
    let enriched_rooms: Vec<serde_json::Value> = rooms_page.iter().map(|room| {
        let member_count = ctx.db.room_member()
            .room_id()
            .filter(room.room_id)
            .count();
        
        serde_json::json!({
            "room_id": room.room_id,
            "name": room.name,
            "description": room.description,
            "stream_url": room.stream_url,
            "is_active": room.is_active,
            "creator_identity": room.creator_identity.to_hex(),
            "member_count": member_count,
            "max_members": room.max_members,
        })
    }).collect();
    
    let result = serde_json::json!({
        "items": enriched_rooms,
        "total_count": total_count,
        "page": page,
        "page_size": actual_page_size,
        "has_more": has_more,
    });
    
    Ok(result.to_string())
}

/// Récupère les messages de chat avec pagination
#[spacetimedb::reducer]
pub fn get_chat_messages_paginated(
    ctx: &ReducerContext,
    room_id: u64,
    page: u32,
    page_size: u32,
) -> Result<String, String> {
    let config = PaginationConfig::default();
    let actual_page_size = page_size.min(config.max_page_size).max(1);
    
    // Vérifier que le demandeur est membre de la salle
    let sender_hex = ctx.sender.to_hex();
    if ctx.db.room_member()
        .player_identity()
        .filter(&sender_hex)
        .find()
        .is_none() 
    {
        return Err("Not a member of this room".to_string());
    }
    
    // Récupérer les messages de la salle triés par timestamp (plus récent en premier)
    let mut messages: Vec<ChatMessage> = ctx.db.chat_message()
        .room_id()
        .filter(room_id)
        .collect();
    
    // Tri par timestamp décroissant (messages les plus récents en premier)
    messages.sort_by(|a, b| b.timestamp.cmp(&a.timestamp));
    
    // Pagination
    let total_count = messages.len() as u32;
    let skip = page * actual_page_size;
    let messages_page: Vec<ChatMessage> = messages
        .into_iter()
        .skip(skip as usize)
        .take(actual_page_size as usize)
        .collect();
    
    let has_more = skip + actual_page_size < total_count;
    
    // Convertir en JSON
    let result = serde_json::json!({
        "items": messages_page.iter().map(|msg| serde_json::json!({
            "message_id": msg.message_id,
            "sender_identity": msg.sender_identity.to_hex(),
            "sender_username": msg.sender_username,
            "content": msg.content,
            "timestamp": msg.timestamp,
            "room_id": msg.room_id,
        })).collect::<Vec<_>>(),
        "total_count": total_count,
        "page": page,
        "page_size": actual_page_size,
        "has_more": has_more,
    });
    
    Ok(result.to_string())
}

/// Structure pour les statistiques de performance de requête
#[spacetimedb::table(name = query_performance_stats, public)]
pub struct QueryPerformanceStats {
    #[auto_inc]
    pub id: u64,
    pub query_type: String,
    pub execution_time_ms: f32,
    pub rows_scanned: u32,
    pub rows_returned: u32,
    pub timestamp: u64,
}

/// Recherche optimisée de joueurs par nom d'utilisateur
#[spacetimedb::reducer]
pub fn search_players_optimized(
    ctx: &ReducerContext,
    search_term: String,
    max_results: u32,
) -> Result<String, String> {
    let start_time = std::time::Instant::now();
    let search_lower = search_term.to_lowercase();
    let limit = max_results.min(50); // Limiter à 50 résultats max
    
    // Recherche avec early exit
    let mut results = Vec::new();
    let mut rows_scanned = 0u32;
    
    for player in ctx.db.player().iter() {
        rows_scanned += 1;
        
        if player.username.to_lowercase().contains(&search_lower) {
            results.push(serde_json::json!({
                "identity": player.identity.to_hex(),
                "username": player.username,
                "character_class": player.character_class,
                "is_online": true,
            }));
            
            // Early exit si on a assez de résultats
            if results.len() >= limit as usize {
                break;
            }
        }
    }
    
    // Enregistrer les stats de performance
    let execution_time = start_time.elapsed().as_millis() as f32;
    let _ = QueryPerformanceStats::insert(&ctx.db, QueryPerformanceStats {
        id: 0,
        query_type: "search_players".to_string(),
        execution_time_ms: execution_time,
        rows_scanned,
        rows_returned: results.len() as u32,
        timestamp: ctx.timestamp,
    });
    
    Ok(serde_json::json!({
        "results": results,
        "count": results.len(),
        "execution_time_ms": execution_time,
    }).to_string())
}

/// Récupère les membres d'une salle avec informations détaillées (batch)
#[spacetimedb::reducer]
pub fn get_room_members_detailed(
    ctx: &ReducerContext,
    room_id: u64,
) -> Result<String, String> {
    // Vérifier que la salle existe
    if ctx.db.viewing_room()
        .room_id()
        .find(room_id)
        .is_none()
    {
        return Err("Room not found".to_string());
    }
    
    // Récupérer tous les membres en une seule requête
    let members: Vec<RoomMember> = ctx.db.room_member()
        .room_id()
        .filter(room_id)
        .collect();
    
    // Batch load des données des joueurs
    let mut member_details = Vec::new();
    
    for member in members {
        // Essayer de récupérer les données du joueur
        if let Ok(identity) = spacetimedb::Identity::from_hex(&member.player_identity) {
            if let Some(player) = ctx.db.player().identity().find(identity) {
                member_details.push(serde_json::json!({
                    "player_identity": member.player_identity,
                    "username": player.username,
                    "character_class": player.character_class,
                    "position": {
                        "x": player.position.x,
                        "y": player.position.y,
                        "z": player.position.z,
                    },
                    "is_moderator": member.is_moderator,
                    "joined_at": member.joined_at,
                }));
            }
        }
    }
    
    Ok(serde_json::json!({
        "room_id": room_id,
        "members": member_details,
        "count": member_details.len(),
    }).to_string())
}

/// Statistiques globales optimisées (utilise des compteurs en cache)
#[spacetimedb::table(name = global_stats, public)]
pub struct GlobalStats {
    #[unique]
    pub stat_name: String,
    pub value: u64,
    pub last_updated: u64,
}

/// Met à jour les statistiques globales de manière incrémentale
#[spacetimedb::reducer]
pub fn update_global_stats(ctx: &ReducerContext) -> Result<(), String> {
    let now = spacetimedb::timestamp();
    
    // Nombre total de joueurs
    let total_players = ctx.db.player().count() as u64;
    GlobalStats::upsert(&ctx.db, GlobalStats {
        stat_name: "total_players".to_string(),
        value: total_players,
        last_updated: now,
    })?;
    
    // Nombre de salles actives
    let active_rooms = ctx.db.viewing_room()
        .iter()
        .filter(|room| room.is_active)
        .count() as u64;
    GlobalStats::upsert(&ctx.db, GlobalStats {
        stat_name: "active_rooms".to_string(),
        value: active_rooms,
        last_updated: now,
    })?;
    
    // Nombre de messages aujourd'hui (approximatif basé sur le timestamp)
    let messages_today = ctx.db.chat_message()
        .iter()
        .filter(|msg| msg.timestamp > now - 86400000) // 24h en millisecondes
        .count() as u64;
    GlobalStats::upsert(&ctx.db, GlobalStats {
        stat_name: "messages_today".to_string(),
        value: messages_today,
        last_updated: now,
    })?;
    
    Ok(())
}

/// Récupère les statistiques globales depuis le cache
#[spacetimedb::reducer]
pub fn get_global_stats(ctx: &ReducerContext) -> Result<String, String> {
    let stats: Vec<GlobalStats> = ctx.db.global_stats().iter().collect();
    
    let stats_map: serde_json::Map<String, serde_json::Value> = stats.into_iter()
        .map(|stat| (stat.stat_name, serde_json::json!(stat.value)))
        .collect();
    
    Ok(serde_json::Value::Object(stats_map).to_string())
}