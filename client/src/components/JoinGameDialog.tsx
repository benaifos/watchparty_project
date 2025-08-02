/**
 * JoinGameDialog.tsx
 * 
 * Professional entry point component with modern design trends:
 * - Glassmorphism effects with blur and transparency
 * - Logo integration with parallax background effect
 * - Smooth animations and micro-interactions
 * - Modern typography and spacing
 * - Professional color scheme and gradients
 * - Responsive design with mobile-first approach
 */

import React, { useState, useEffect } from 'react';

interface JoinGameDialogProps {
  onJoin: (username: string, characterClass: string) => void;
}

export const JoinGameDialog: React.FC<JoinGameDialogProps> = ({ onJoin }) => {
  const [username, setUsername] = useState('');
  const [gender, setGender] = useState('Femme');
  const [isLoading, setIsLoading] = useState(false);
  const [focusedField, setFocusedField] = useState<string | null>(null);

  // Parallax effect pour le logo
  const [mousePosition, setMousePosition] = useState({ x: 0, y: 0 });

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      const x = (e.clientX / window.innerWidth) * 20 - 10;
      const y = (e.clientY / window.innerHeight) * 20 - 10;
      setMousePosition({ x, y });
    };

    window.addEventListener('mousemove', handleMouseMove);
    return () => window.removeEventListener('mousemove', handleMouseMove);
  }, []);

  // Mapping genre vers modèle 3D
  const genderToModel = {
    'Femme': 'xbot',  // Using xbot for female avatar
    'Homme': 'ibot'   // Using ibot for male avatar
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!username.trim()) return;
    
    const finalUsername = username.trim();
    const characterClass = genderToModel[gender as keyof typeof genderToModel];
    
    setIsLoading(true);
    
    // Animation de transition
    await new Promise(resolve => setTimeout(resolve, 800));
    onJoin(finalUsername, characterClass);
  };

  return (
    <div style={styles.overlay}>
      {/* Fond dynamique avec effet parallaxe */}
      <div style={styles.background}>
        {/* Logo en arrière-plan avec effet parallaxe */}
        <div 
          style={{
            ...styles.backgroundLogo,
            transform: `translate(${mousePosition.x}px, ${mousePosition.y}px)`,
          }}
        >
          <img 
            src="/watchplogo.png" 
            alt="Background Logo" 
            style={styles.logoImage}
          />
        </div>
        
        {/* Grille de points décorative */}
        <div style={styles.dotsGrid}>
          {Array.from({ length: 50 }, (_, i) => (
            <div
              key={i}
              style={{
                ...styles.dot,
                left: `${Math.random() * 100}%`,
                top: `${Math.random() * 100}%`,
                animationDelay: `${Math.random() * 3}s`,
              }}
            />
          ))}
        </div>
      </div>

      {/* Contenu principal */}
      <div style={styles.container}>
        <div style={styles.card}>
          {/* Header moderne */}
          <div style={styles.header}>
            <div style={styles.logoContainer}>
              <img 
                src="/watchplogo.png" 
                alt="WatchParty" 
                style={styles.logo}
              />
            </div>
            <h1 style={styles.title}>Bienvenue sur WatchParty</h1>
            <p style={styles.subtitle}>
              Rejoignez vos amis dans un monde virtuel et regardez vos streams préférés ensemble
            </p>
          </div>

          {/* Formulaire moderne */}
          <form onSubmit={handleSubmit} style={styles.form}>
            {/* Champ nom */}
            <div style={styles.inputGroup}>
              <label style={styles.label}>Nom d'utilisateur</label>
              <div style={{position: 'relative'}}>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Entrez votre nom d'utilisateur"
                  className="input-field"
                  style={{paddingLeft: '56px'}}
                  maxLength={16}
                  required
                  disabled={isLoading}
                />
                <div style={{
                  position: 'absolute',
                  left: '20px',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  fontSize: '18px',
                  opacity: 0.7,
                  pointerEvents: 'none'
                }}>👤</div>
              </div>
            </div>

            {/* Sélection avatar */}
            <div style={styles.inputGroup}>
              <label style={styles.label}>Avatar</label>
              <div style={styles.avatarSelection}>
                <div
                  style={{
                    ...styles.avatarOption,
                    ...(gender === 'Femme' ? styles.avatarOptionActive : {})
                  }}
                  onClick={() => setGender('Femme')}
                >
                  <div style={styles.avatarIcon}>👩</div>
                  <div style={styles.avatarInfo}>
                    <div style={styles.avatarName}>Femme</div>
                    <div style={styles.avatarDesc}>Avatar féminin</div>
                  </div>
                </div>
                
                <div
                  style={{
                    ...styles.avatarOption,
                    ...(gender === 'Homme' ? styles.avatarOptionActive : {})
                  }}
                  onClick={() => setGender('Homme')}
                >
                  <div style={styles.avatarIcon}>👨</div>
                  <div style={styles.avatarInfo}>
                    <div style={styles.avatarName}>Homme</div>
                    <div style={styles.avatarDesc}>Avatar masculin</div>
                  </div>
                </div>
                

              </div>
            </div>

            {/* Bouton d'action */}
            <button
              type="submit"
              disabled={isLoading || !username.trim()}
              style={{
                ...styles.submitButton,
                ...(isLoading ? styles.submitButtonLoading : {}),
                ...(!username.trim() ? styles.submitButtonDisabled : {})
              }}
            >
              <span style={styles.buttonText}>
                {isLoading ? 'Connexion en cours...' : 'Entrer dans le monde virtuel'}
              </span>
              {isLoading && <div style={styles.loader} />}
            </button>
          </form>

          {/* Footer informatif */}
          <div style={styles.footer}>
            <div style={styles.features}>
              <div style={styles.feature}>
                <span style={styles.featureIcon}>🎮</span>
                <span style={styles.featureText}>Monde 3D immersif</span>
              </div>
              <div style={styles.feature}>
                <span style={styles.featureIcon}>👥</span>
                <span style={styles.featureText}>Regardez ensemble</span>
              </div>
              <div style={styles.feature}>
                <span style={styles.featureIcon}>💬</span>
                <span style={styles.featureText}>Chat en temps réel</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

// Styles professionnels modernes
const styles: { [key: string]: React.CSSProperties } = {
  overlay: {
    position: 'fixed',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1000,
    overflow: 'hidden',
  },
  background: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    background: 'radial-gradient(circle at 20% 80%, rgba(120, 119, 198, 0.3) 0%, transparent 50%), radial-gradient(circle at 80% 20%, rgba(255, 119, 198, 0.3) 0%, transparent 50%), radial-gradient(circle at 40% 40%, rgba(120, 119, 198, 0.2) 0%, transparent 50%), linear-gradient(135deg, #0f0f23 0%, #1a1a2e 50%, #16213e 100%)',
    filter: 'blur(0px)',
  },
  backgroundLogo: {
    position: 'absolute',
    top: '50%',
    left: '50%',
    transform: 'translate(-50%, -50%)',
    transition: 'transform 0.1s ease-out',
    zIndex: 1,
    opacity: 0.08,
  },
  logoImage: {
    width: '800px',
    height: 'auto',
    maxWidth: '90vw',
    filter: 'blur(1px)',
  },
  dotsGrid: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 2,
  },
  dot: {
    position: 'absolute',
    width: '2px',
    height: '2px',
    background: 'rgba(255, 255, 255, 0.3)',
    borderRadius: '50%',
    animation: 'twinkle 3s infinite',
  },
  container: {
    position: 'relative',
    zIndex: 10,
    width: '100%',
    maxWidth: '480px',
    margin: '0 auto',
    padding: '20px',
  },
  card: {
    background: 'rgba(255, 255, 255, 0.03)',
    backdropFilter: 'blur(40px)',
    border: '1px solid rgba(255, 255, 255, 0.1)',
    borderRadius: '32px',
    padding: '48px',
    boxShadow: '0 32px 64px rgba(0, 0, 0, 0.4), inset 0 1px 0 rgba(255, 255, 255, 0.1)',
    position: 'relative',
    overflow: 'hidden',
  },
  header: {
    textAlign: 'center',
    marginBottom: '40px',
  },
  logoContainer: {
    marginBottom: '24px',
  },
  logo: {
    height: '64px',
    width: 'auto',
    filter: 'drop-shadow(0 4px 16px rgba(255, 255, 255, 0.1))',
  },
  title: {
    fontSize: '32px',
    fontWeight: '700',
    color: '#ffffff',
    margin: '0 0 16px 0',
    background: 'linear-gradient(135deg, #ffffff 0%, #e0e7ff 100%)',
    WebkitBackgroundClip: 'text',
    WebkitTextFillColor: 'transparent',
    backgroundClip: 'text',
    lineHeight: '1.2',
  },
  subtitle: {
    fontSize: '16px',
    color: 'rgba(255, 255, 255, 0.8)',
    lineHeight: '1.6',
    margin: '0',
    fontWeight: '400',
  },
  form: {
    display: 'flex',
    flexDirection: 'column',
    gap: '32px',
  },
  inputGroup: {
    display: 'flex',
    flexDirection: 'column',
    gap: '12px',
  },
  label: {
    fontSize: '14px',
    fontWeight: '600',
    color: 'rgba(255, 255, 255, 0.9)',
    textTransform: 'uppercase',
    letterSpacing: '0.5px',
  },
  inputContainer: {
    position: 'relative',
  },
  input: {
    width: '100%',
    padding: '18px 24px 18px 56px',
    background: 'rgba(255, 255, 255, 0.05)',
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: 'rgba(255, 255, 255, 0.1)',
    borderRadius: '16px',
    color: '#ffffff',
    fontSize: '16px',
    fontWeight: '400',
    transition: 'all 0.3s ease',
    boxSizing: 'border-box',
    outline: 'none',
  },
  inputFocused: {
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: 'rgba(139, 92, 246, 0.6)',
    boxShadow: '0 0 0 4px rgba(139, 92, 246, 0.1)',
    background: 'rgba(255, 255, 255, 0.08)',
  },
  inputIcon: {
    position: 'absolute',
    left: '20px',
    top: '50%',
    transform: 'translateY(-50%)',
    fontSize: '18px',
    opacity: 0.7,
  },
  avatarSelection: {
    display: 'flex',
    gap: '16px',
  },
  avatarOption: {
    flex: 1,
    padding: '24px 20px',
    background: 'rgba(255, 255, 255, 0.05)',
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: 'rgba(255, 255, 255, 0.1)',
    borderRadius: '16px',
    cursor: 'pointer',
    transition: 'all 0.3s ease',
    textAlign: 'center',
    position: 'relative',
    overflow: 'hidden',
  },
  avatarOptionActive: {
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: 'rgba(139, 92, 246, 0.6)',
    background: 'rgba(139, 92, 246, 0.1)',
    boxShadow: '0 0 0 4px rgba(139, 92, 246, 0.1)',
  },
  avatarIcon: {
    fontSize: '32px',
    marginBottom: '12px',
  },
  avatarInfo: {
    display: 'flex',
    flexDirection: 'column',
    gap: '4px',
  },
  avatarName: {
    fontSize: '16px',
    fontWeight: '600',
    color: '#ffffff',
  },
  avatarDesc: {
    fontSize: '12px',
    color: 'rgba(255, 255, 255, 0.6)',
  },
  submitButton: {
    position: 'relative',
    padding: '20px 32px',
    background: 'linear-gradient(135deg, #8b5cf6 0%, #7c3aed 100%)',
    border: 'none',
    borderRadius: '16px',
    color: '#ffffff',
    fontSize: '16px',
    fontWeight: '600',
    cursor: 'pointer',
    transition: 'all 0.3s ease',
    boxShadow: '0 8px 24px rgba(139, 92, 246, 0.4)',
    overflow: 'hidden',
    textAlign: 'center',
  },
  submitButtonLoading: {
    background: 'linear-gradient(135deg, #6b46c1 0%, #5b21b6 100%)',
    cursor: 'not-allowed',
  },
  submitButtonDisabled: {
    background: 'rgba(255, 255, 255, 0.1)',
    cursor: 'not-allowed',
    boxShadow: 'none',
  },
  buttonText: {
    display: 'block',
    textTransform: 'uppercase',
    letterSpacing: '0.5px',
  },
  loader: {
    position: 'absolute',
    top: '50%',
    right: '20px',
    transform: 'translateY(-50%)',
    width: '20px',
    height: '20px',
    border: '2px solid rgba(255, 255, 255, 0.3)',
    borderTop: '2px solid #ffffff',
    borderRadius: '50%',
    animation: 'spin 1s linear infinite',
  },
  footer: {
    marginTop: '40px',
    paddingTop: '32px',
    borderTop: '1px solid rgba(255, 255, 255, 0.1)',
  },
  features: {
    display: 'flex',
    justifyContent: 'space-around',
    gap: '20px',
  },
  feature: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: '8px',
    flex: 1,
  },
  featureIcon: {
    fontSize: '24px',
    marginBottom: '4px',
  },
  featureText: {
    fontSize: '12px',
    color: 'rgba(255, 255, 255, 0.7)',
    textAlign: 'center',
    fontWeight: '500',
  },
};

// Ajouter les animations CSS globales
const globalStyles = document.createElement('style');
globalStyles.textContent = `
  @keyframes twinkle {
    0%, 100% { opacity: 0.3; transform: scale(1); }
    50% { opacity: 1; transform: scale(1.5); }
  }
  
  @keyframes spin {
    0% { transform: translateY(-50%) rotate(0deg); }
    100% { transform: translateY(-50%) rotate(360deg); }
  }
  
  input::placeholder {
    color: rgba(255, 255, 255, 0.4) !important;
  }
  
  /* Effet hover pour les options d'avatar */
  .avatar-option:hover {
    transform: translateY(-2px) !important;
    box-shadow: 0 12px 32px rgba(139, 92, 246, 0.2) !important;
  }
  
  /* Effet hover pour le bouton */
  button:not(:disabled):hover {
    transform: translateY(-2px) !important;
    box-shadow: 0 16px 32px rgba(139, 92, 246, 0.5) !important;
  }
  
  /* Effet de pulsation pour le logo */
  .logo-pulse {
    animation: pulse 2s infinite;
  }
  
  @keyframes pulse {
    0%, 100% { opacity: 1; }
    50% { opacity: 0.8; }
  }
`;

if (!document.head.querySelector('style[data-join-dialog-modern]')) {
  globalStyles.setAttribute('data-join-dialog-modern', 'true');
  document.head.appendChild(globalStyles);
}
