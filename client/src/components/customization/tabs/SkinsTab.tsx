import React from 'react';
import './SkinsTab.css';

interface Skin {
  id: string;
  name: string;
  description: string;
  rarity: 'common' | 'rare' | 'epic' | 'legendary';
  preview: string;
}

interface SkinsTabProps {
  currentSkin: string;
  onSkinChange: (skinId: string) => void;
  onImmediateApply?: (skinId: string) => void;
}

const AVAILABLE_SKINS: Skin[] = [
  {
    id: 'Paladin',
    name: 'Villageois',
    description: 'Habitant simple du village',
    rarity: 'common',
    preview: '👨‍🌾'
  },
  {
    id: 'Erika',
    name: 'Erika',
    description: 'Magicienne experte en arts mystiques',
    rarity: 'common',
    preview: '🧙‍♀️'
  },
  {
    id: 'Vampire',
    name: 'Vampire',
    description: 'Créature nocturne aux pouvoirs mystiques',
    rarity: 'rare',
    preview: '🧛‍♂️'
  },
  {
    id: 'ibot',
    name: 'ibot',
    description: 'Robot futuriste avec intelligence artificielle',
    rarity: 'epic',
    preview: '🤖'
  },
  {
    id: 'Viking',
    name: 'Viking',
    description: 'Guerrier nordique avec hache et bouclier',
    rarity: 'epic',
    preview: '⚔️'
  },
  {
    id: 'Ezreal',
    name: 'Ezreal',
    description: 'Explorateur mystique avec pouvoirs arcaniques',
    rarity: 'legendary',
    preview: '🔮'
  },
  {
    id: 'Kachujin',
    name: 'Kachujin',
    description: 'Guerrier martial aux techniques ancestrales',
    rarity: 'rare',
    preview: '🥋'
  },
  {
    id: 'xbot',
    name: 'xbot',
    description: 'Robot de combat avancé',
    rarity: 'epic',
    preview: '🦾'
  },
  {
    id: 'Ganfaul',
    name: 'Ganfaul',
    description: 'Sorcier des ombres maîtrisant les arts obscurs',
    rarity: 'legendary',
    preview: '🌑'
  },
  {
    id: 'Nightshade',
    name: 'Nightshade',
    description: 'Assassin furtif des ténèbres',
    rarity: 'legendary',
    preview: '🗡️'
  },
  {
    id: 'Warrok',
    name: 'Warrok',
    description: 'Berserker sauvage aux forces primitives',
    rarity: 'epic',
    preview: '🪓'
  },
];

const RARITY_COLORS = {
  common: '#95a5a6',
  rare: '#3498db',
  epic: '#9b59b6',
  legendary: '#f1c40f',
};

const RARITY_LABELS = {
  common: 'Commun',
  rare: 'Rare',
  epic: 'Épique',
  legendary: 'Légendaire',
};

export const SkinsTab: React.FC<SkinsTabProps> = ({ currentSkin, onSkinChange, onImmediateApply }) => {
  return (
    <div className="skins-tab">
      <div className="skins-grid">
        {AVAILABLE_SKINS.map((skin) => (
          <SkinCard
            key={skin.id}
            skin={skin}
            isSelected={currentSkin === skin.id}
            onSelect={(skinId) => {
              onSkinChange(skinId);
              onImmediateApply?.(skinId);
            }}
          />
        ))}
      </div>
    </div>
  );
};

interface SkinCardProps {
  skin: Skin;
  isSelected: boolean;
  onSelect: (skinId: string) => void;
}

const SkinCard: React.FC<SkinCardProps> = ({ skin, isSelected, onSelect }) => {
  const rarityColor = RARITY_COLORS[skin.rarity];
  const rarityLabel = RARITY_LABELS[skin.rarity];

  // Map skin ID to photo filename
  const getPhotoPath = (skinId: string): string => {
    const photoMap: { [key: string]: string } = {
      'Paladin': 'paladin.png',
      'Erika': 'erika.png',
      'Vampire': 'vampire.png',
      'ibot': 'ibot.png',
      'Viking': 'viking.png',
      'Ezreal': 'ezreal.png',
      'Kachujin': 'kachujin.png',
      'xbot': 'xbot.png',
      'Ganfaul': 'ganfaul.png',
      'Nightshade': 'nightshade.png',
      'Warrok': 'warrok.png'
    };
    return `/models/photo/${photoMap[skinId] || 'erika.png'}`;
  };

  return (
    <div 
      className={`skin-card ${isSelected ? 'selected' : ''} rarity-${skin.rarity}`}
      onClick={() => onSelect(skin.id)}
      style={{ '--rarity-color': rarityColor } as React.CSSProperties}
    >
      <div className="skin-preview-photo">
        <img 
          src={getPhotoPath(skin.id)} 
          alt={skin.name}
          className="skin-photo"
          loading="lazy"
        />
        {isSelected && <div className="selected-indicator">✓</div>}
      </div>
      
      <div className="skin-details">
        <div className="skin-name">{skin.name}</div>
        <div className="skin-description">{skin.description}</div>
        <div className="skin-rarity" style={{ color: rarityColor }}>
          {rarityLabel}
        </div>
      </div>

      <div className="skin-actions">
        <button 
          className={`select-button ${isSelected ? 'selected' : ''}`}
          onClick={(e) => {
            e.stopPropagation();
            onSelect(skin.id);
          }}
        >
          {isSelected ? 'Sélectionné' : 'Sélectionner'}
        </button>
      </div>
    </div>
  );
};