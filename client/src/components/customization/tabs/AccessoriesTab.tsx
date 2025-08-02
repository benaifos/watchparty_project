import React, { useState, useCallback, useRef } from 'react';
import PetPreview from '../PetPreview';
import SharedPetCanvas from '../SharedPetCanvas';
import '../ModernAccessoriesTab.css';
// Import du type DbConnection
interface DbConnection {
  reducers: {
    purchaseFamiliar: (familiarType: string) => void;
    setActiveFamiliar: (familiarData: string) => void;
  };
}

interface FamiliarsTabProps {
  accessories: string;
  maxAccessories: number;
  onAccessoriesChange: (accessories: string) => void;
  familiarsOwned?: string; // JSON array des familiers possédés
  activeFamiliar?: string; // JSON du familier actif
  virtualCurrency?: number; // WatchCoins disponibles
  conn?: DbConnection; // Connexion SpacetimeDB
  onFamiliarUpdate?: (newActiveFamiliar: string, newAccessories?: string) => void; // Callback avec les nouvelles données
}

interface Familiar {
  id: string;
  type: 'bird' | 'demonDeLave' | 'electricOrb' | 'elfe' | 'renardDeGlace' | 'sireneWater';
  size?: number;
  position?: { x: number; y: number; z: number };
  behavior?: 'orbit' | 'follow' | 'float';
}

interface FamiliarTemplate {
  type: Familiar['type'];
  name: string;
  modelPath: string;
  description: string;
  category: 'aerien' | 'infernal' | 'elementaire' | 'mystique';
  price: number; // Prix en WatchCoins
}

const FAMILIAR_TEMPLATES: FamiliarTemplate[] = [
  {
    type: 'bird',
    name: 'Oiseau Compagnon',
    modelPath: '/models/pets/bird.glb',
    description: 'Un fidèle oiseau qui vole autour de vous',
    category: 'aerien',
    price: 100
  },
  {
    type: 'demonDeLave',
    name: 'Démon de Lave',
    modelPath: '/models/pets/demonDeLave.glb',
    description: 'Une créature ardente des profondeurs',
    category: 'infernal',
    price: 100
  },
  {
    type: 'electricOrb',
    name: 'Orbe Électrique',
    modelPath: '/models/pets/electricOrb.glb',
    description: 'Une sphère d\'énergie électrique',
    category: 'elementaire',
    price: 100
  },
  {
    type: 'elfe',
    name: 'Esprit Elfe',
    modelPath: '/models/pets/elfe.glb',
    description: 'Un esprit elfique gracieux et lumineux',
    category: 'mystique',
    price: 100
  },
  {
    type: 'renardDeGlace',
    name: 'Renard de Glace',
    modelPath: '/models/pets/renardDeGlace.glb',
    description: 'Un renard cristallin des terres glacées',
    category: 'elementaire',
    price: 100
  },
  {
    type: 'sireneWater',
    name: 'Sirène Aquatique',
    modelPath: '/models/pets/sireneWater.glb',
    description: 'Une sirène des eaux profondes',
    category: 'elementaire',
    price: 100
  }
];


export const FamiliarsTab: React.FC<FamiliarsTabProps> = ({
  accessories,
  maxAccessories,
  onAccessoriesChange,
  familiarsOwned,
  activeFamiliar,
  virtualCurrency,
  conn,
  onFamiliarUpdate
}) => {
  const [currentFamiliars, setCurrentFamiliars] = useState<Familiar[]>(() => {
    try {
      return accessories && accessories !== '[]' ? JSON.parse(accessories) : [];
    } catch {
      return [];
    }
  });

  const [editingFamiliar, setEditingFamiliar] = useState<string | null>(null);
  const [recallingFamiliar, setRecallingFamiliar] = useState<string | null>(null);
  const recallTimeoutRef = useRef<number | null>(null);

  // Reset recalling state when activeFamiliar changes (SpacetimeDB sync complete)
  React.useEffect(() => {
    if (recallingFamiliar) {
      let activeData = null;
      try {
        if (activeFamiliar && activeFamiliar !== '{}' && activeFamiliar !== '') {
          activeData = JSON.parse(activeFamiliar);
        }
      } catch (error) {
        // Parsing error - keep activeData as null
      }
      
      const shouldReset = !activeData || activeData.type !== recallingFamiliar;
      
      if (shouldReset) {
        // Nettoyer le timeout de sécurité s'il existe
        if (recallTimeoutRef.current) {
          clearTimeout(recallTimeoutRef.current);
          recallTimeoutRef.current = null;
        }
        
        setRecallingFamiliar(null);
      }
    }
  }, [activeFamiliar, recallingFamiliar]);

  // Cleanup timeout on unmount
  React.useEffect(() => {
    return () => {
      if (recallTimeoutRef.current) {
        clearTimeout(recallTimeoutRef.current);
        recallTimeoutRef.current = null;
      }
    };
  }, []);

  const updateFamiliars = useCallback((newFamiliars: Familiar[]) => {
    setCurrentFamiliars(newFamiliars);
    onAccessoriesChange(JSON.stringify(newFamiliars));
  }, [onAccessoriesChange]);

  // Handlers pour le système d'achat/invocation
  const handlePurchaseFamiliar = useCallback(async (template: FamiliarTemplate) => {
    if (!conn) {
      return;
    }
    
    try {
      const result = await conn.reducers.purchaseFamiliar(template.type);
      // Pas besoin de mettre à jour ici car l'achat ne change pas le familier actif
      // La mise à jour viendra automatiquement via SpacetimeDB
    } catch (error) {
      alert(`Erreur lors de l'achat: ${error?.message || error}`);
    }
  }, [conn, onFamiliarUpdate, onAccessoriesChange]);

  const handleInvokeFamiliar = useCallback(async (template: FamiliarTemplate) => {
    if (!conn) {
      return;
    }
    
    // Créer les données du familier comme avant, mais pour un seul familier actif
    const familiarData = {
      type: template.type,
      position: { x: 0, y: 0, z: 0 },
      size: 1,
      behavior: 'orbit'
    };
    
    try {
      // SEULEMENT mettre à jour via handleImmediateApply - laisser SpacetimeDB gérer l'état
      onFamiliarUpdate?.(JSON.stringify(familiarData), undefined);
    } catch (error) {
      alert(`Erreur lors de l'invocation: ${error}`);
    }
  }, [conn, onFamiliarUpdate, onAccessoriesChange]);

  const handleRecallFamiliar = useCallback(async (familiarType: string) => {
    if (!conn) {
      return;
    }
    
    // Vérifier si déjà en cours de rappel
    if (recallingFamiliar === familiarType) {
      return;
    }
    
    setRecallingFamiliar(familiarType);
    
    // Nettoyer tout timeout existant
    if (recallTimeoutRef.current) {
      clearTimeout(recallTimeoutRef.current);
      recallTimeoutRef.current = null;
    }
    
    // Timeout de sécurité : forcer la réinitialisation après 3 secondes
    recallTimeoutRef.current = setTimeout(() => {
      setRecallingFamiliar(null);
      recallTimeoutRef.current = null;
    }, 3000);
    
    try {
      // Un seul appel pour éviter que le 2ème écrase le 1er
      // Utiliser "{}" au lieu de "" pour être cohérent avec le serveur
      onFamiliarUpdate?.('{}', '[]');
    } catch (error) {
      alert(`Erreur lors du rappel: ${error}`);
      
      // Nettoyer en cas d'erreur
      if (recallTimeoutRef.current) {
        clearTimeout(recallTimeoutRef.current);
        recallTimeoutRef.current = null;
      }
      setRecallingFamiliar(null);
    }
  }, [conn, onFamiliarUpdate, onAccessoriesChange, recallingFamiliar, activeFamiliar]);

  const addFamiliar = useCallback((template: FamiliarTemplate) => {
    if (currentFamiliars.length >= maxAccessories) {
      return; // Maximum atteint
    }

    const newFamiliar: Familiar = {
      id: `${template.type}-${Date.now()}`,
      type: template.type,
      size: 1,
      position: { x: 0, y: 0, z: 0 },
      behavior: 'orbit'
    };

    updateFamiliars([...currentFamiliars, newFamiliar]);
  }, [currentFamiliars, maxAccessories, updateFamiliars]);

  const removeFamiliar = useCallback((familiarId: string) => {
    updateFamiliars(currentFamiliars.filter(fam => fam.id !== familiarId));
  }, [currentFamiliars, updateFamiliars]);

  const updateFamiliar = useCallback((familiarId: string, updates: Partial<Familiar>) => {
    updateFamiliars(
      currentFamiliars.map(fam => 
        fam.id === familiarId ? { ...fam, ...updates } : fam
      )
    );
  }, [currentFamiliars, updateFamiliars]);



  return (
    <div className="familiars-tab">
      <div className="familiars-content">


        {/* Templates de familiers */}
        <div className="templates-section">
          <h4>Familiers disponibles</h4>
          <div className="templates-grid">
            {FAMILIAR_TEMPLATES.map(template => (
              <FamiliarTemplate
                key={template.type}
                template={template}
                familiarsOwned={familiarsOwned}
                activeFamiliar={activeFamiliar}
                virtualCurrency={virtualCurrency}
                recallingFamiliar={recallingFamiliar}
                onPurchase={handlePurchaseFamiliar}
                onInvoke={handleInvokeFamiliar}
                onRecall={() => handleRecallFamiliar(template.type)}
              />
            ))}
          </div>
        </div>

        {/* Familiers actuels */}
        {currentFamiliars.length > 0 && (
          <div className="current-familiars-section">
            <h4>Familiers invoqués</h4>
            <div className="familiars-list">
              {currentFamiliars.map(familiar => {
                const template = FAMILIAR_TEMPLATES.find(t => t.type === familiar.type);
                if (!template) {
                  return null; // Skip this familiar if template not found
                }
                return (
                  <FamiliarEditor
                    key={familiar.id}
                    familiar={familiar}
                    template={template}
                    isEditing={editingFamiliar === familiar.id}
                    onStartEdit={() => setEditingFamiliar(familiar.id)}
                    onStopEdit={() => setEditingFamiliar(null)}
                    onUpdate={(updates) => updateFamiliar(familiar.id, updates)}
                    onRemove={() => removeFamiliar(familiar.id)}
                  />
                );
              })}
            </div>
          </div>
        )}

      </div>
    </div>
  );
};

interface FamiliarTemplateProps {
  template: FamiliarTemplate;
  familiarsOwned?: string;
  activeFamiliar?: string;
  virtualCurrency?: number;
  recallingFamiliar?: string | null;
  onPurchase: (template: FamiliarTemplate) => void;
  onInvoke: (template: FamiliarTemplate) => void;
  onRecall: () => void;
}

const FamiliarTemplate: React.FC<FamiliarTemplateProps> = ({
  template,
  familiarsOwned,
  activeFamiliar,
  virtualCurrency,
  recallingFamiliar,
  onPurchase,
  onInvoke,
  onRecall
}) => {
  
  // Parse les données avec gestion d'erreur
  let ownedList = [];
  try {
    if (familiarsOwned && typeof familiarsOwned === 'string' && familiarsOwned !== '[]') {
      ownedList = JSON.parse(familiarsOwned);
    }
  } catch (error) {
    ownedList = [];
  }
  
  // Gérer correctement activeFamiliar vide ou invalide
  let activeData = null;
  try {
    if (activeFamiliar && activeFamiliar !== '{}' && activeFamiliar !== '') {
      activeData = JSON.parse(activeFamiliar);
    }
  } catch (error) {
    activeData = null;
  }
  
  // Détermine l'état du familier
  const isOwned = ownedList.includes(template.type);
  const isActive = activeData?.type === template.type;
  const canAfford = (virtualCurrency || 0) >= template.price;
  const hasActiveFamiliar = activeData !== null;
  const isInTransition = recallingFamiliar === template.type;
  
  
  // Détermine le texte et l'action du bouton
  let buttonText = '';
  let buttonAction = () => {};
  let buttonDisabled = false;
  
  if (!isOwned) {
    // Pas encore acheté
    buttonText = `Acheter (${template.price} WatchCoins)`;
    buttonAction = () => {
      onPurchase(template);
    };
    buttonDisabled = !canAfford;
  } else if (isInTransition) {
    // En cours de transition (rappel ou invocation)
    buttonText = 'En cours...';
    buttonAction = () => {};
    buttonDisabled = true;
  } else if (isActive) {
    // Actuellement actif
    buttonText = 'Rappeler';
    buttonAction = () => onRecall();
    buttonDisabled = false;
  } else {
    // Possédé mais pas actif
    buttonText = 'Invoquer';
    buttonAction = () => onInvoke(template);
    buttonDisabled = hasActiveFamiliar;
  }
  
  return (
    <div className={`template-card ${isActive ? 'active' : ''}`}>
      <div className="template-model">
        <PetPreview 
          type={template.type}
          size={0.8}
          animate={true}
          className="template-preview"
        />
      </div>
      <div className="template-info">
        <div className="template-name">{template.name}</div>
        <div className="template-description">{template.description}</div>
        {!isOwned && (
          <div className="template-price">{template.price} WatchCoins</div>
        )}
        {isOwned && !isActive && hasActiveFamiliar && (
          <div className="template-note">Rappeler le familier actuel d'abord</div>
        )}
      </div>
      <button
        className={`add-btn ${isActive ? 'recall' : isOwned ? 'invoke' : 'purchase'}`}
        onClick={buttonAction}
        disabled={buttonDisabled}
      >
        {buttonText}
      </button>
    </div>
  );
};

interface FamiliarEditorProps {
  familiar: Familiar;
  template: FamiliarTemplate;
  isEditing: boolean;
  onStartEdit: () => void;
  onStopEdit: () => void;
  onUpdate: (updates: Partial<Familiar>) => void;
  onRemove: () => void;
}

const FamiliarEditor: React.FC<FamiliarEditorProps> = ({
  familiar,
  template,
  isEditing,
  onStartEdit,
  onStopEdit,
  onUpdate,
  onRemove
}) => {
  // Protection contre template undefined
  if (!template) {
    return <div>Erreur: Template de familier non trouvé</div>;
  }
  return (
    <div className={`familiar-editor ${isEditing ? 'editing' : ''}`}>
      <div className="familiar-header">
        <div className="familiar-basic-info">
          <div className="familiar-model-small">
            <PetPreview 
              type={template.type}
              size={0.6}
              animate={false}
              className="familiar-mini-preview"
            />
          </div>
          <span className="familiar-name">{template.name}</span>
        </div>
        <div className="familiar-actions">
          <button
            className="edit-btn"
            onClick={isEditing ? onStopEdit : onStartEdit}
          >
            {isEditing ? '✓' : '✏'}
          </button>
          <button className="remove-btn" onClick={onRemove}>
            ×
          </button>
        </div>
      </div>

      {isEditing && (
        <div className="familiar-controls">

          <div className="control-group">
            <label>Taille</label>
            <input
              type="range"
              min="0.5"
              max="2"
              step="0.1"
              value={familiar.size || 1}
              onChange={(e) => onUpdate({ size: parseFloat(e.target.value) })}
              className="input-field"
            />
            <span className="size-value">{((familiar.size || 1) * 100).toFixed(0)}%</span>
          </div>

          <div className="control-group">
            <label>Comportement</label>
            <select
              value={familiar.behavior || 'orbit'}
              onChange={(e) => onUpdate({ behavior: e.target.value as 'orbit' | 'follow' | 'float' })}
              className="select-field"
            >
              <option value="orbit">Orbite</option>
              <option value="follow">Suivi</option>
              <option value="float">Flottement</option>
            </select>
          </div>
        </div>
      )}
    </div>
  );
};

interface FamiliarsPreviewProps {
  familiars: Familiar[];
}

const FamiliarsPreview: React.FC<FamiliarsPreviewProps> = ({ familiars }) => {
  if (familiars.length === 0) {
    return (
      <div className="preview-empty">
        <div className="empty-character">◯</div>
        <div>Aucun familier invoqué</div>
      </div>
    );
  }

  // Use SharedPetCanvas for a single Canvas instance
  const models = familiars.map((familiar, index) => {
    const template = FAMILIAR_TEMPLATES.find(t => t.type === familiar.type);
    return {
      id: familiar.id,
      modelPath: template?.modelPath || '/models/pets/bird.glb',
      size: (familiar.size || 1) * 0.5,
      position: [index * 1.5 - (familiars.length - 1) * 0.75, 0, 0] as [number, number, number],
      animate: true
    };
  });

  return (
    <div className="preview-container">
      <div className="preview-character">
        <div className="character-base">◯</div>
        <div className="familiars-3d-preview">
          <SharedPetCanvas 
            models={models}
            width={200}
            height={150}
            className="familiars-canvas"
            enableControls={true}
          />
        </div>
      </div>
      <div className="preview-summary">
        {familiars.map(familiar => {
          const template = FAMILIAR_TEMPLATES.find(t => t.type === familiar.type);
          return (
            <div key={familiar.id} className="summary-item">
              <div className="summary-model">
                <PetPreview 
                  type={template?.type || 'bird'}
                  size={0.4}
                  animate={false}
                  className="summary-pet"
                />
              </div>
              <span className="summary-name">{template?.name}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
};