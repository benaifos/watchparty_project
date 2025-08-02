import React, { useState, useEffect, useCallback } from 'react';
import './design-system.css';
import './CustomizationSelector.css';
import { SkinsTab } from './tabs/SkinsTab';
import { EmotesTab } from './tabs/EmotesTab';
import { FamiliarsTab } from './tabs/AccessoriesTab';
import { ModelPreview } from './preview/ModelPreview';
import { CurrencyDisplay } from './ui/CurrencyDisplay';
import { useDebounce } from './hooks/useDebounce';

type CustomizationTab = 'skins' | 'emotes' | 'accessories';

// Import du type généré SpacetimeDB 
import { PlayerCustomization } from '../../generated';

interface CustomizationSelectorProps {
  isVisible: boolean;
  onClose: () => void;
  currentCustomization: PlayerCustomization | null;
  onCustomizationChange: (customization: Partial<PlayerCustomization>) => void;
  conn: any; // SpacetimeDB connection
}

// Create default customization if none exists
const createDefaultCustomization = (discordId?: string): PlayerCustomization => ({
  discordId: discordId || '',
  currentIdentity: { __type: 'identity', __identity: 'temp' } as any,
      skinId: 'ibot',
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
});

export const CustomizationSelector: React.FC<CustomizationSelectorProps> = ({
  isVisible,
  onClose,
  currentCustomization,
  onCustomizationChange,
  conn
}) => {
  const [activeTab, setActiveTab] = useState<CustomizationTab>('skins');
  const [previewCustomization, setPreviewCustomization] = useState<PlayerCustomization | null>(
    currentCustomization || createDefaultCustomization()
  );
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingOperations, setPendingOperations] = useState<Set<string>>(new Set());

  // Debounce preview updates for performance
  const [debouncedPreview] = useDebounce(previewCustomization, 300);

  useEffect(() => {
    // Ne pas écraser si une opération est en cours
    if (pendingOperations.size > 0) {
      return;
    }
    
    setPreviewCustomization(currentCustomization || createDefaultCustomization());
  }, [currentCustomization, pendingOperations]);


  const handleImmediateApply = useCallback(async (updates: Partial<PlayerCustomization>) => {
    if (!conn) return;
    
    const operationId = `op-${Date.now()}`;
    
    // Marquer l'opération comme en cours
    setPendingOperations(prev => new Set(prev).add(operationId));
    
    setIsLoading(true);
    setError(null);
    
    try {
      // Fusionner les mises à jour avec l'état actuel
      const mergedCustomization = previewCustomization ? { ...previewCustomization, ...updates } : updates;
      
      // IMPORTANT: Mettre à jour l'état local immédiatement pour une UI réactive
      setPreviewCustomization(mergedCustomization as PlayerCustomization);
      
      const result = await conn.reducers.updatePlayerCustomization(
        updates.skinId !== undefined ? mergedCustomization.skinId : undefined,
        undefined, // colorScheme no longer used
        updates.auraEffect !== undefined ? mergedCustomization.auraEffect : undefined,
        updates.auraColor !== undefined ? mergedCustomization.auraColor : undefined,
        updates.auraIntensity !== undefined ? mergedCustomization.auraIntensity : undefined,
        updates.accessories !== undefined ? updates.accessories : undefined,
        updates.equippedEmotes !== undefined ? (mergedCustomization.equippedEmotes && mergedCustomization.equippedEmotes !== '[]' ? mergedCustomization.equippedEmotes : undefined) : undefined,
        updates.activeFamiliar !== undefined ? updates.activeFamiliar : undefined
      );
      
      // IMPORTANT: On doit appeler onCustomizationChange pour déclencher la synchronisation
      // Même si on compte sur SpacetimeDB, il faut un trigger initial
      onCustomizationChange(updates);
      
      // Attendre un peu pour la synchronisation
      setTimeout(() => {
        setPendingOperations(prev => {
          const newSet = new Set(prev);
          newSet.delete(operationId);
          return newSet;
        });
      }, 1000); // Délai suffisant pour la sync SpacetimeDB
    } catch (error: any) {
      console.error('Erreur lors de la mise à jour:', error);
      setError(error.message || 'Erreur lors de la mise à jour');
      // Nettoyer en cas d'erreur
      setPendingOperations(prev => {
        const newSet = new Set(prev);
        newSet.delete(operationId);
        return newSet;
      });
    } finally {
      setIsLoading(false);
    }
  }, [conn, onCustomizationChange, previewCustomization]);


  if (!isVisible) return null;

  const tabs = [
    { id: 'skins', label: 'Skins', icon: '' },
    { id: 'emotes', label: 'Emotes', icon: '' },
    { id: 'accessories', label: 'Familiers', icon: '' },
  ];

  return (
    <div className="customization-overlay" data-no-pointer-lock="true">
      <div className="customization-modal">
        <div className="customization-header">
          <h2>Personnalisation</h2>
          {currentCustomization && (
            <CurrencyDisplay 
              currency={currentCustomization.virtualCurrency} 
              cap={currentCustomization.currencyCap}
            />
          )}
          <button className="close-button" onClick={onClose} disabled={isLoading}>
            ×
          </button>
        </div>

        {error && (
          <div className="error-banner">
            <span>Erreur: {error}</span>
            <button onClick={() => setError(null)}>×</button>
          </div>
        )}

        <div className="customization-content">
          <div className="customization-tabs">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                className={`tab-button ${activeTab === tab.id ? 'active' : ''}`}
                onClick={() => setActiveTab(tab.id as CustomizationTab)}
                disabled={isLoading}
              >
                <span className="tab-icon">{tab.icon}</span>
                <span className="tab-label">{tab.label}</span>
              </button>
            ))}
          </div>

          <div className="customization-main">
            <div className="tab-content">
              {previewCustomization && (
                <>
                  {activeTab === 'skins' && (
                    <SkinsTab
                      currentSkin={previewCustomization.skinId}
                      onSkinChange={(skin) => 
                        setPreviewCustomization(prev => prev ? { ...prev, skinId: skin } : null)
                      }
                      onImmediateApply={(skinId) => handleImmediateApply({ skinId })}
                    />
                  )}
                  {activeTab === 'emotes' && (
                    <EmotesTab
                      emotesOwned={previewCustomization.emotesOwned}
                      equippedEmotes={previewCustomization.equippedEmotes}
                      virtualCurrency={previewCustomization.virtualCurrency ?? 0}
                      conn={conn}
                      onCurrencyUpdate={(newCurrency) => {
                        setPreviewCustomization(prev => prev ? { ...prev, virtualCurrency: newCurrency } : null);
                        onCustomizationChange({ virtualCurrency: newCurrency });
                      }}
                      onEmotesUpdate={(newEmotes) => 
                        setPreviewCustomization(prev => prev ? { ...prev, emotesOwned: newEmotes } : null)
                      }
                      onEquippedEmotesUpdate={(newEquippedEmotes) => {
                        setPreviewCustomization(prev => prev ? { ...prev, equippedEmotes: newEquippedEmotes } : null);
                        onCustomizationChange({ equippedEmotes: newEquippedEmotes });
                      }}
                    />
                  )}
                  {activeTab === 'accessories' && (
                    <FamiliarsTab
                      accessories={previewCustomization.accessories}
                      maxAccessories={previewCustomization.maxAccessories}
                      onAccessoriesChange={(acc) => {
                        // Ne pas mettre à jour immédiatement - attendre SpacetimeDB
                        handleImmediateApply({ accessories: acc });
                      }}
                      familiarsOwned={previewCustomization.familiarsOwned}
                      activeFamiliar={previewCustomization.activeFamiliar}
                      virtualCurrency={previewCustomization.virtualCurrency}
                      conn={conn}
                      onFamiliarUpdate={(newActiveFamiliar, newAccessories) => {
                        // Construire l'objet de mise à jour
                        const updates: any = {};
                        if (newActiveFamiliar !== undefined) {
                          updates.activeFamiliar = newActiveFamiliar;
                        }
                        if (newAccessories !== undefined) {
                          updates.accessories = newAccessories;
                        }
                        
                        if (Object.keys(updates).length > 0) {
                          // Un seul appel pour éviter les écrasements
                          handleImmediateApply(updates);
                        }
                      }}
                    />
                  )}
                </>
              )}
            </div>

            {/* Show preview for skins tab */}
            {activeTab === 'skins' && (
              <div className="preview-panel">
                <ModelPreview customization={debouncedPreview} />
              </div>
            )}
          </div>

        </div>
      </div>
    </div>
  );
};