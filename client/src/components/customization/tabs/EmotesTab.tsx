import React, { useState, useEffect, useCallback } from 'react';
import './EmotesTab.css';

interface EmotesTabProps {
  emotesOwned: string;
  equippedEmotes?: string; // Nouvelles emotes équipées
  virtualCurrency: number;
  conn: any;
  onCurrencyUpdate: (newCurrency: number) => void;
  onEmotesUpdate: (newEmotes: string) => void;
  onEquippedEmotesUpdate?: (newEquippedEmotes: string) => void;
}

interface EmoteShopItem {
  emote_id: number;
  emote_name: string;
  emote_file: string;
  price: number;
  category: string;
  is_available: boolean;
  rarity: string;
  description: string;
}

const EMOTE_ICONS: Record<string, string> = {
  // Emotes par défaut (même icônes que dans EmoteWheel)
  wave: '✋',
  clapping: '👐',
  victory: '✌',
  thinking: '🤷',
  dance: '🎵',
  // Emotes de la boutique
  kawai: '🥰',
  cheering: '🎉',
  beakDance: '🐦',
  sillyDance: '🤪',
  capeoeira: '🥋'
};

const RARITY_COLORS = {
  common: '#95a5a6',
  rare: '#3498db',
  epic: '#9b59b6',
  legendary: '#f1c40f',
};

// Categories removed - all emotes in one list

export const EmotesTab: React.FC<EmotesTabProps> = ({
  emotesOwned,
  equippedEmotes = '[]',
  virtualCurrency,
  conn,
  onCurrencyUpdate,
  onEmotesUpdate,
  onEquippedEmotesUpdate
}) => {
  const [shopItems, setShopItems] = useState<EmoteShopItem[]>([]);
  const [ownedEmotes, setOwnedEmotes] = useState<string[]>([]);
  const [equippedEmotesList, setEquippedEmotesList] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'shop' | 'collection'>('shop');
  
  // Système de remplacement simplifié
  const [emoteToEquip, setEmoteToEquip] = useState<string | null>(null);
  const [isInReplaceMode, setIsInReplaceMode] = useState(false);

  // Emotes par défaut disponibles dans la roue
  const DEFAULT_EMOTES = ['wave', 'clapping', 'victory', 'thinking', 'dance'];
  
  // Parse owned emotes et ajouter les emotes par défaut
  useEffect(() => {
    try {
      const parsed = emotesOwned && emotesOwned !== '[]' ? JSON.parse(emotesOwned) : [];
      // Fusionner les emotes par défaut avec les emotes achetées (en excluant "idle")
      const filteredParsed = parsed.filter((emote: string) => !DEFAULT_EMOTES.includes(emote) && emote !== 'idle');
      const allEmotes = [...DEFAULT_EMOTES, ...filteredParsed];
      setOwnedEmotes(allEmotes);
    } catch (e) {
      console.warn('Invalid emotes format:', emotesOwned);
      setOwnedEmotes(DEFAULT_EMOTES); // Au minimum, avoir les emotes par défaut
    }
  }, [emotesOwned]);

  // Parse equipped emotes - initialiser avec les 5 emotes par défaut si vide
  useEffect(() => {
    try {
      const parsed = equippedEmotes && equippedEmotes !== '[]' ? JSON.parse(equippedEmotes) : [];
      
      // Si aucune emote équipée, commencer avec les 5 emotes par défaut
      if (parsed.length === 0) {
        setEquippedEmotesList([...DEFAULT_EMOTES]);
        // Initialiser aussi dans le parent
        if (onEquippedEmotesUpdate) {
          onEquippedEmotesUpdate(JSON.stringify(DEFAULT_EMOTES));
        }
      } else {
        setEquippedEmotesList(parsed);
      }
    } catch (e) {
      console.warn('Invalid equipped emotes format:', equippedEmotes);
      setEquippedEmotesList([...DEFAULT_EMOTES]); // Par défaut, équiper les emotes de base
    }
  }, [equippedEmotes, onEquippedEmotesUpdate]);

  // Load shop items from DB (without populating)
  const loadShopItemsFromDB = useCallback(() => {
    if (!conn) return;
    
    try {
      const realShopItems: EmoteShopItem[] = [];
      
      for (const emote of conn.db.emoteShop.iter()) {
        realShopItems.push({
          emote_id: Number(emote.emoteId),
          emote_name: emote.emoteName,
          emote_file: `/models/emotes/${emote.emoteName}.fbx`,
          price: emote.price,
          category: emote.category,
          is_available: emote.isAvailable,
          rarity: emote.rarity,
          description: emote.description
        });
      }
      
      setShopItems(realShopItems);
      setError(null);
    } catch (error) {
      console.error('Error loading shop items from DB:', error);
      setError('Erreur lors du chargement de la boutique');
    }
  }, [conn]);

  // Initialize shop with proper population handling
  useEffect(() => {
    if (!conn) return;

    // Callback pour détecter l'arrivée des emotes dans la boutique
    const onEmoteShopInsert = () => {
      loadShopItemsFromDB();
    };

    try {
      // Enregistrer le callback pour les nouveaux items
      conn.db.emoteShop.onInsert(onEmoteShopInsert);

      // Vérifier si la boutique est déjà remplie
      const existingItems = Array.from(conn.db.emoteShop.iter());
      
      if (existingItems.length === 0) {
        // Boutique vide, la remplir
        setIsLoading(true);
        conn.reducers.populateEmoteShop().then(() => {
          // Le callback onInsert se chargera du reload quand les données arrivent
        }).catch((error: any) => {
          console.error('Error populating emote shop:', error);
          setError('Erreur lors de l\'initialisation de la boutique');
          setIsLoading(false);
        });
      } else {
        // Boutique déjà remplie, charger directement
        loadShopItemsFromDB();
      }

      // Cleanup function
      return () => {
        // Note: SpacetimeDB callbacks sont automatiquement nettoyés à la déconnexion
      };
    } catch (error) {
      console.error('Error setting up emote shop:', error);
      setError('Erreur lors de l\'initialisation de la boutique');
    }
  }, [conn, loadShopItemsFromDB]);

  // Stop loading when items are loaded
  useEffect(() => {
    if (shopItems.length > 0 && isLoading) {
      setIsLoading(false);
    }
  }, [shopItems.length, isLoading]);

  const handlePurchaseEmote = async (emote: EmoteShopItem) => {
    if (!conn) return;
    
    try {
      setIsLoading(true);
      setError(null);
      
      await conn.reducers.purchaseEmote(BigInt(emote.emote_id));
      
      // Update local state
      const newOwnedEmotes = [...ownedEmotes, emote.emote_name];
      setOwnedEmotes(newOwnedEmotes);
      onEmotesUpdate(JSON.stringify(newOwnedEmotes));
      onCurrencyUpdate(virtualCurrency - emote.price);
      
      // Show success message
      setError(`✅ Emote "${emote.emote_name}" achetée avec succès !`);
      setTimeout(() => setError(null), 3000);
      
    } catch (error: any) {
      console.error('Purchase error:', error);
      setError(error.message || 'Erreur lors de l\'achat');
    } finally {
      setIsLoading(false);
    }
  };

  const handleClaimDaily = async () => {
    if (!conn) return;
    
    try {
      setIsLoading(true);
      setError(null);
      
      await conn.reducers.getDailyCurrency();
      onCurrencyUpdate(virtualCurrency + 50);
      
      // Popup de succès supprimée - pas de notification
      
    } catch (error: any) {
      console.error('Daily claim error:', error);
      setError(error.message || 'Erreur lors de la réclamation');
    } finally {
      setIsLoading(false);
    }
  };

  const handleEquipEmote = async (emoteName: string) => {
    if (!conn) return;

    try {
      setIsLoading(true);
      setError(null);

      // Si on a déjà 5 emotes (limite totale), passer en mode remplacement
      if (equippedEmotesList.length >= 5) {
        setEmoteToEquip(emoteName);
        setIsInReplaceMode(true);
        setIsLoading(false);
        setError(`🔄 Cliquez sur une emote équipée pour la remplacer par "${emoteName}"`);
        return;
      }

      // Sinon, équiper directement
      await conn.reducers.equipEmote(emoteName, null);
      
      // Mettre à jour l'état local
      const newEquippedEmotes = [...equippedEmotesList, emoteName];
      setEquippedEmotesList(newEquippedEmotes);
      
      if (onEquippedEmotesUpdate) {
        onEquippedEmotesUpdate(JSON.stringify(newEquippedEmotes));
      }

      setError(`✅ Emote "${emoteName}" équipée !`);
      setTimeout(() => setError(null), 3000);

    } catch (error: any) {
      console.error('Equip error:', error);
      setError(error.message || 'Erreur lors de l\'équipement');
    } finally {
      setIsLoading(false);
    }
  };

  const handleUnequipEmote = async (emoteName: string) => {
    if (!conn) return;

    // Si on est en mode remplacement, remplacer l'emote cliquée
    if (isInReplaceMode && emoteToEquip) {
      return handleReplaceEmote(emoteName);
    }

    // Empêcher de déséquiper si c'est une emote par défaut
    if (DEFAULT_EMOTES.includes(emoteName)) {
      setError(`❌ Impossible de déséquiper "${emoteName}" (emote par défaut)`);
      setTimeout(() => setError(null), 3000);
      return;
    }

    try {
      setIsLoading(true);
      setError(null);

      await conn.reducers.unequipEmote(emoteName);
      
      // Mettre à jour l'état local
      const newEquippedEmotes = equippedEmotesList.filter(name => name !== emoteName);
      setEquippedEmotesList(newEquippedEmotes);
      
      if (onEquippedEmotesUpdate) {
        onEquippedEmotesUpdate(JSON.stringify(newEquippedEmotes));
      }

      setError(`🔄 Emote "${emoteName}" déséquipée !`);
      setTimeout(() => setError(null), 3000);

    } catch (error: any) {
      console.error('Unequip error:', error);
      setError(error.message || 'Erreur lors du déséquipement');
    } finally {
      setIsLoading(false);
    }
  };

  const handleReplaceEmote = async (emoteToReplace: string) => {
    if (!conn || !emoteToEquip) return;

    try {
      setIsLoading(true);
      setError(null);

      await conn.reducers.equipEmote(emoteToEquip, emoteToReplace);
      
      // Mettre à jour l'état local - remplacer l'emote
      const newEquippedEmotes = equippedEmotesList.map(name => 
        name === emoteToReplace ? emoteToEquip : name
      );
      setEquippedEmotesList(newEquippedEmotes);
      
      if (onEquippedEmotesUpdate) {
        onEquippedEmotesUpdate(JSON.stringify(newEquippedEmotes));
      }

      setError(`🔄 "${emoteToReplace}" remplacée par "${emoteToEquip}" !`);
      setTimeout(() => setError(null), 3000);

      // Sortir du mode remplacement
      setIsInReplaceMode(false);
      setEmoteToEquip(null);

    } catch (error: any) {
      console.error('Replace error:', error);
      setError(error.message || 'Erreur lors du remplacement');
    } finally {
      setIsLoading(false);
    }
  };

  // No more category filtering - show all items

  return (
    <div className="emotes-tab">
      {error && (
        <div className={`notification ${error.startsWith('✅') ? 'success' : 'error'}`}>
          {error}
        </div>
      )}

      <div className="currency-section">
        <div className="currency-info">
          <div className="currency-amount">
            💰 50 WatchCoins
          </div>
          <button 
            className="daily-claim-btn"
            onClick={handleClaimDaily}
            disabled={isLoading}
          >
            🎁 Récompense quotidienne
          </button>
        </div>
      </div>

      <div className="tab-navigation">
        <button
          className={`nav-tab ${activeTab === 'shop' ? 'active' : ''}`}
          onClick={() => setActiveTab('shop')}
        >
          🛒 Boutique
        </button>
        <button
          className={`nav-tab ${activeTab === 'collection' ? 'active' : ''}`}
          onClick={() => setActiveTab('collection')}
        >
          📚 Ma Collection ({ownedEmotes.length})
        </button>
      </div>

      {activeTab === 'shop' && (
        <div className="shop-section">
          <div className="shop-grid">
            {shopItems.map(emote => {
              const canAfford = virtualCurrency >= emote.price;
              const isOwned = ownedEmotes.includes(emote.emote_name);
              
              
              return (
                <EmoteShopCard
                  key={emote.emote_id}
                  emote={emote}
                  isOwned={isOwned}
                  canAfford={canAfford}
                  onPurchase={handlePurchaseEmote}
                  isLoading={isLoading}
                />
              );
            })}
          </div>
        </div>
      )}

      {activeTab === 'collection' && (
        <div className="collection-section">
          <div className="collection-grid">
            {ownedEmotes.map(emoteName => {
              const shopItem = shopItems.find(item => item.emote_name === emoteName);
              const isEquipped = equippedEmotesList.includes(emoteName);
              
              return (
                <EmoteCollectionCard
                  key={emoteName}
                  emoteName={emoteName}
                  emoteData={shopItem}
                  isEquipped={isEquipped}
                  onEquip={() => handleEquipEmote(emoteName)}
                  onUnequip={() => handleUnequipEmote(emoteName)}
                  isLoading={isLoading}
                  isInReplaceMode={isInReplaceMode}
                  emoteToEquip={emoteToEquip}
                />
              );
            })}
          </div>
          
          {ownedEmotes.length === 0 && (
            <div className="empty-collection">
              <div className="empty-icon">📭</div>
              <div>Votre collection est vide</div>
              <div>Achetez des emotes dans la boutique !</div>
            </div>
          )}
        </div>
      )}


    </div>
  );
};

interface EmoteShopCardProps {
  emote: EmoteShopItem;
  isOwned: boolean;
  canAfford: boolean;
  onPurchase: (emote: EmoteShopItem) => void;
  isLoading: boolean;
}

const EmoteShopCard: React.FC<EmoteShopCardProps> = ({
  emote,
  isOwned,
  canAfford,
  onPurchase,
  isLoading
}) => {
  const rarityColor = RARITY_COLORS[emote.rarity as keyof typeof RARITY_COLORS] || '#95a5a6';
  const emoteIcon = EMOTE_ICONS[emote.emote_name] || '🎭';

  return (
    <div 
      className={`emote-shop-card ${isOwned ? 'owned' : ''} rarity-${emote.rarity}`}
      style={{ '--rarity-color': rarityColor } as React.CSSProperties}
    >
      <div className="emote-preview">
        <div className="emote-icon">{emoteIcon}</div>
        {isOwned && <div className="owned-badge">✓ Possédé</div>}
      </div>
      
      <div className="emote-details">
        <div className="emote-name">{emote.emote_name}</div>
        <div className="emote-description">{emote.description}</div>
        <div className="emote-rarity" style={{ color: rarityColor }}>
          {emote.rarity}
        </div>
      </div>

      <div className="emote-price">
        <div className="price-amount">💰 {emote.price}</div>
        <button
          className={`purchase-btn ${isOwned ? 'owned' : canAfford ? 'affordable' : 'expensive'}`}
          onClick={() => onPurchase(emote)}
          disabled={isOwned || !canAfford || isLoading}
        >
          {isOwned ? 'Possédé' : canAfford ? 'Acheter' : 'Trop cher'}
        </button>
      </div>
    </div>
  );
};

interface EmoteCollectionCardProps {
  emoteName: string;
  emoteData?: EmoteShopItem;
  isEquipped: boolean;
  onEquip: () => void;
  onUnequip: () => void;
  isLoading: boolean;
  isInReplaceMode: boolean;
  emoteToEquip?: string | null;
}

const EmoteCollectionCard: React.FC<EmoteCollectionCardProps> = ({ 
  emoteName, 
  emoteData, 
  isEquipped, 
  onEquip, 
  onUnequip, 
  isLoading,
  isInReplaceMode,
  emoteToEquip
}) => {
  const emoteIcon = EMOTE_ICONS[emoteName] || '🎭';
  const rarityColor = emoteData ? RARITY_COLORS[emoteData.rarity as keyof typeof RARITY_COLORS] : '#4a90e2'; // Couleur différente pour les emotes par défaut
  const DEFAULT_EMOTES = ['wave', 'clapping', 'victory', 'thinking', 'dance'];
  const isDefaultEmote = DEFAULT_EMOTES.includes(emoteName);
  
  // Déterminer si cette emote peut être remplacée
  // En mode remplacement, toutes les emotes équipées peuvent être remplacées (y compris les par défaut)
  const canBeReplaced = isInReplaceMode && isEquipped && emoteToEquip && emoteToEquip !== emoteName;

  return (
    <div 
      className={`emote-collection-card ${isEquipped ? 'equipped' : ''} ${isDefaultEmote ? 'default-emote' : ''} ${canBeReplaced ? 'replaceable' : ''}`}
      style={{ '--rarity-color': rarityColor } as React.CSSProperties}
    >
      <div className="collection-emote-icon">{emoteIcon}</div>
      <div className="collection-emote-name">{emoteName}</div>
      
      {isDefaultEmote && (
        <div className="default-badge">Par défaut</div>
      )}
      
      {emoteData && (
        <div className="collection-emote-rarity" style={{ color: rarityColor }}>
          {emoteData.rarity}
        </div>
      )}
      
      <div className="collection-actions">
        {isEquipped ? (
          <button 
            className={`unequip-btn ${canBeReplaced ? 'replaceable-btn' : ''}`}
            onClick={onUnequip}
            disabled={isLoading}
            title={canBeReplaced ? `Remplacer par ${emoteToEquip}` : isDefaultEmote ? 'Impossible de déséquiper (emote par défaut)' : 'Déséquiper'}
          >
            {canBeReplaced ? `🔄 Remplacer par ${emoteToEquip}` : isDefaultEmote ? '🔒 Par défaut' : '🔄 Déséquiper'}
          </button>
        ) : (
          <button 
            className="equip-btn"
            onClick={onEquip}
            disabled={isLoading}
          >
            ⚡ Équiper
          </button>
        )}
      </div>
      
      {isEquipped && (
        <div className="equipped-badge">✓ Équipée</div>
      )}
    </div>
  );
};