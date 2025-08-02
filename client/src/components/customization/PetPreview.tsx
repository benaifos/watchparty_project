import React from 'react';

interface PetPreviewProps {
  type: 'bird' | 'demonDeLave' | 'electricOrb' | 'elfe' | 'renardDeGlace' | 'sireneWater';
  size?: number;
  animate?: boolean;
  className?: string;
}

// Photo preview for familiars
const PetPreview: React.FC<PetPreviewProps> = ({ 
  type, 
  size = 1, 
  animate = true,
  className = '' 
}) => {
  // Map familiar type to photo filename
  const getPhotoPath = (familiarType: string): string => {
    const photoMap: { [key: string]: string } = {
      'bird': 'bird.png',
      'demonDeLave': 'demonDeLave.png',
      'electricOrb': 'electricOrb.png',
      'elfe': 'elfe.png',
      'renardDeGlace': 'renardDeGlace.png',
      'sireneWater': 'sireneWater.png'
    };
    return `/models/photo/${photoMap[familiarType] || 'bird.png'}`;
  };

  return (
    <div 
      className={`pet-preview-photo ${className}`}
      style={{
        width: `${120 * size}px`,
        height: `${120 * size}px`,
        border: `2px solid rgba(124, 58, 237, 0.3)`,
        borderRadius: 'var(--radius-lg)',
        backgroundColor: `rgba(15, 23, 42, 0.8)`,
        position: 'relative',
        overflow: 'hidden',
        transition: 'all var(--transition-fast)',
        cursor: 'pointer'
      }}
    >
      <img 
        src={getPhotoPath(type)} 
        alt={type}
        className="pet-photo"
        loading="lazy"
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'contain',
          transition: 'transform var(--transition-fast)',
          borderRadius: 'var(--radius-lg)'
        }}
      />
      
      <style>{`
        .pet-preview-photo:hover {
          transform: translateY(-2px);
          box-shadow: 0 10px 25px -5px rgba(124, 58, 237, 0.2);
          border-color: rgba(124, 58, 237, 0.6);
        }
        
        .pet-preview-photo:hover .pet-photo {
          transform: scale(1.05);
        }
      `}</style>
    </div>
  );
};


export default PetPreview;