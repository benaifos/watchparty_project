/**
 * DiscordOAuthDialog.tsx
 * 
 * Composant d'authentification Discord OAuth avec fallback vers connexion invité.
 * Interface moderne avec glassmorphism et animations professionnelles.
 * 
 * Fonctionnalités :
 * - OAuth Discord avec redirection
 * - Mode invité (utilise l'ancien système)
 * - Mapping automatique Discord username -> character class
 * - Interface moderne avec parallax et effets visuels
 */

import React, { useState, useEffect } from 'react';

interface DiscordOAuthDialogProps {
  onDiscordAuth: (discordData: DiscordUserData, characterClass: string) => void;
  onGuestAuth: (username: string, characterClass: string) => void;
}

interface DiscordUserData {
  id: string;
  username: string;
  discriminator: string;
  avatar?: string;
}

export const DiscordOAuthDialog: React.FC<DiscordOAuthDialogProps> = ({
  onDiscordAuth,
  onGuestAuth
}) => {
  const [authMethod, setAuthMethod] = useState<'choice' | 'discord' | 'guest'>('choice');
  const [isLoading, setIsLoading] = useState(false);
  const [guestUsername, setGuestUsername] = useState('');
  const [guestGender, setGuestGender] = useState('Femme');
  const [mousePosition, setMousePosition] = useState({ x: 0, y: 0 });

  // Parallax effect
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      const x = (e.clientX / window.innerWidth) * 20 - 10;
      const y = (e.clientY / window.innerHeight) * 20 - 10;
      setMousePosition({ x, y });
    };
    window.addEventListener('mousemove', handleMouseMove);
    return () => window.removeEventListener('mousemove', handleMouseMove);
  }, []);

  // Configuration Discord OAuth
  const DISCORD_CLIENT_ID = '1396542090342564081';
  // URL de redirection - temporairement fixe pour Discord OAuth
  const DISCORD_REDIRECT_URI = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
    ? `http://localhost:5173/discord-auth.html`  // Développement - port fixe pour Discord OAuth
    : `https://watchparty.fr/discord-auth.html`; // Production
  const DISCORD_SCOPE = 'identify';

  // Handle Discord OAuth flow avec Implicit Grant
  const handleDiscordLogin = () => {
    setIsLoading(true);
    
    // Utilisation d'Implicit Grant Flow (response_type=token) pour éviter le besoin d'un backend
    const discordAuthUrl = `https://discord.com/api/oauth2/authorize?client_id=${DISCORD_CLIENT_ID}&redirect_uri=${encodeURIComponent(DISCORD_REDIRECT_URI)}&response_type=token&scope=${DISCORD_SCOPE}`;
    
    
    // Ouvrir une popup pour l'authentification Discord
    const popup = window.open(
      discordAuthUrl,
      'discordAuth',
      'width=500,height=700,scrollbars=yes,resizable=yes'
    );

    // Écouter les messages de la popup
    const messageListener = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      
      if (event.data.type === 'DISCORD_AUTH_SUCCESS') {
        const discordData: DiscordUserData = event.data.userData;
        popup?.close();
        window.removeEventListener('message', messageListener);
        setIsLoading(false);
        onDiscordAuth(discordData, 'ibot'); // Default to ibot for Discord users
      } else if (event.data.type === 'DISCORD_AUTH_ERROR') {
        popup?.close();
        window.removeEventListener('message', messageListener);
        setIsLoading(false);
        console.error('Discord auth error:', event.data.error);
        // Fallback vers mode invité en cas d'erreur
        setAuthMethod('guest');
      }
    };

    window.addEventListener('message', messageListener);

    // Nettoyer si la popup est fermée manuellement
    const checkClosed = setInterval(() => {
      if (popup?.closed) {
        clearInterval(checkClosed);
        window.removeEventListener('message', messageListener);
        setIsLoading(false);
      }
    }, 1000);
  };

  // Handle guest login
  const handleGuestLogin = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!guestUsername.trim()) return;
    
    setIsLoading(true);
    await new Promise(resolve => setTimeout(resolve, 800));
    
    const genderToModel = {
      'Femme': 'xbot',  // Using xbot for female avatar
      'Homme': 'ibot'   // Using ibot for male avatar
    };
    
    const characterClass = genderToModel[guestGender as keyof typeof genderToModel];
    onGuestAuth(guestUsername.trim(), characterClass);
  };

  // Écran de choix principal
  if (authMethod === 'choice') {
    return (
      <div style={styles.overlay}>
        <div style={styles.background}>
          <div 
            style={{
              ...styles.backgroundLogo,
              transform: `translate(${mousePosition.x}px, ${mousePosition.y}px)`,
            }}
          >
            <img src="/watchplogo.png" alt="Background Logo" style={styles.logoImage} />
          </div>
        </div>

        <div style={styles.container}>
          <div style={styles.card}>
            <div style={styles.header}>
              <div style={styles.logoContainer}>
                <img src="/watchplogo.png" alt="WatchParty" style={styles.logo} />
              </div>
              <h1 style={styles.title}>Bienvenue sur WatchParty</h1>
              <p style={styles.subtitle}>
                Choisissez votre méthode de connexion pour rejoindre le monde virtuel
              </p>
            </div>

            <div style={styles.authMethods}>
              {/* Option Discord */}
              <button
                onClick={() => setAuthMethod('discord')}
                style={styles.authMethodButton}
                disabled={isLoading}
              >
                <div style={styles.authMethodIcon}>
                  <img src="/discord-logo.svg" alt="Discord" style={styles.discordLogo} />
                </div>
                <div style={styles.authMethodContent}>
                  <div style={styles.authMethodTitle}>Se connecter avec Discord</div>
                  <div style={styles.authMethodDesc}>
                    Utilisez votre compte Discord pour une connexion rapide
                  </div>
                </div>
                <div style={styles.authMethodArrow}>→</div>
              </button>

              {/* Option Invité */}
              <button
                onClick={() => setAuthMethod('guest')}
                style={{...styles.authMethodButton, ...styles.guestButton}}
                disabled={isLoading}
              >
                <div style={styles.authMethodIcon}>👤</div>
                <div style={styles.authMethodContent}>
                  <div style={styles.authMethodTitle}>Continuer en tant qu'invité</div>
                  <div style={styles.authMethodDesc}>
                    Connexion rapide sans compte requis
                  </div>
                </div>
                <div style={styles.authMethodArrow}>→</div>
              </button>
            </div>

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
                <a 
                  href="https://discord.gg/RgTxJVTrRw" 
                  target="_blank" 
                  rel="noopener noreferrer" 
                  style={styles.discordFeature}
                  onMouseEnter={(e) => e.currentTarget.style.transform = 'scale(1.05)'}
                  onMouseLeave={(e) => e.currentTarget.style.transform = 'scale(1)'}
                >
                  <img 
                    src="/models/photo/discord.png" 
                    alt="Discord" 
                    style={styles.discordIcon}
                  />
                  <span style={styles.featureText}>Rejoindre Discord</span>
                </a>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Écran Discord OAuth
  if (authMethod === 'discord') {
    return (
      <div style={styles.overlay}>
        <div style={styles.background}>
          <div 
            style={{
              ...styles.backgroundLogo,
              transform: `translate(${mousePosition.x}px, ${mousePosition.y}px)`,
            }}
          >
            <img src="/watchplogo.png" alt="Background Logo" style={styles.logoImage} />
          </div>
        </div>

        <div style={styles.container}>
          <div style={styles.card}>
            <button
              onClick={() => setAuthMethod('choice')}
              style={styles.backButton}
              disabled={isLoading}
            >
              ← Retour
            </button>

            <div style={styles.header}>
              <div style={styles.discordHeader}>
                <img src="/discord-logo.svg" alt="Discord" style={styles.discordLogoBig} />
                <h1 style={styles.title}>Connexion Discord</h1>
              </div>
              <p style={styles.subtitle}>
                Autorisez WatchParty à accéder à votre profil Discord
              </p>
            </div>

            <div style={styles.discordAuthContainer}>
              <button
                onClick={handleDiscordLogin}
                disabled={isLoading}
                style={{
                  ...styles.discordAuthButton,
                  ...(isLoading ? styles.submitButtonLoading : {})
                }}
              >
                <span style={styles.buttonText}>
                  {isLoading ? 'Connexion en cours...' : 'Se connecter avec Discord'}
                </span>
                {isLoading && <div style={styles.loader} />}
              </button>

              <div style={styles.authInfo}>
                <p style={styles.authInfoText}>
                  En vous connectant, vous autorisez WatchParty à accéder à :
                </p>
                <ul style={styles.authInfoList}>
                  <li>Votre nom d'utilisateur Discord</li>
                  <li>Votre avatar Discord</li>
                  <li>Votre identifiant utilisateur</li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Écran connexion invité (réutilise l'ancien système)
  if (authMethod === 'guest') {
    return (
      <div style={styles.overlay}>
        <div style={styles.background}>
          <div 
            style={{
              ...styles.backgroundLogo,
              transform: `translate(${mousePosition.x}px, ${mousePosition.y}px)`,
            }}
          >
            <img src="/watchplogo.png" alt="Background Logo" style={styles.logoImage} />
          </div>
        </div>

        <div style={styles.container}>
          <div style={styles.card}>
            <button
              onClick={() => setAuthMethod('choice')}
              style={styles.backButton}
              disabled={isLoading}
            >
              ← Retour
            </button>

            <div style={styles.header}>
              <h1 style={styles.title}>Connexion Invité</h1>
              <p style={styles.subtitle}>
                Choisissez un nom d'utilisateur pour continuer
              </p>
            </div>

            <form onSubmit={handleGuestLogin} style={styles.form}>
              <div style={styles.inputGroup}>
                <label style={styles.label}>Nom d'utilisateur</label>
                <div style={{position: 'relative'}}>
                  <input
                    type="text"
                    value={guestUsername}
                    onChange={(e) => setGuestUsername(e.target.value)}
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

              <div style={styles.inputGroup}>
                <label style={styles.label}>Avatar</label>
                <div style={styles.avatarSelection}>
                  <div
                    style={{
                      ...styles.avatarOption,
                      ...(guestGender === 'Femme' ? styles.avatarOptionActive : {})
                    }}
                    onClick={() => setGuestGender('Femme')}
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
                      ...(guestGender === 'Homme' ? styles.avatarOptionActive : {})
                    }}
                    onClick={() => setGuestGender('Homme')}
                  >
                    <div style={styles.avatarIcon}>👨</div>
                    <div style={styles.avatarInfo}>
                      <div style={styles.avatarName}>Homme</div>
                      <div style={styles.avatarDesc}>Avatar masculin</div>
                    </div>
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoading || !guestUsername.trim()}
                style={{
                  ...styles.submitButton,
                  ...(isLoading ? styles.submitButtonLoading : {}),
                  ...(!guestUsername.trim() ? styles.submitButtonDisabled : {})
                }}
              >
                <span style={styles.buttonText}>
                  {isLoading ? 'Connexion en cours...' : 'Entrer dans le monde virtuel'}
                </span>
                {isLoading && <div style={styles.loader} />}
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  return null;
};

// Styles (réutilise et étend les styles du JoinGameDialog original)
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
  backButton: {
    position: 'absolute',
    top: '24px',
    left: '24px',
    background: 'rgba(255, 255, 255, 0.1)',
    border: '1px solid rgba(255, 255, 255, 0.2)',
    borderRadius: '12px',
    color: 'rgba(255, 255, 255, 0.8)',
    padding: '8px 16px',
    fontSize: '14px',
    cursor: 'pointer',
    transition: 'all 0.3s ease',
  },
  header: {
    textAlign: 'center',
    marginBottom: '40px',
  },
  logoContainer: {
    marginTop: '20px', // Descend le logo WatchParty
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
  authMethods: {
    display: 'flex',
    flexDirection: 'column',
    gap: '20px',
    marginBottom: '40px',
  },
  authMethodButton: {
    display: 'flex',
    alignItems: 'center',
    padding: '24px',
    background: 'rgba(255, 255, 255, 0.05)',
    border: '1px solid rgba(255, 255, 255, 0.1)',
    borderRadius: '20px',
    cursor: 'pointer',
    transition: 'all 0.3s ease',
    textAlign: 'left',
    width: '100%',
    color: '#ffffff',
  },
  guestButton: {
    background: 'rgba(255, 255, 255, 0.03)',
  },
  authMethodIcon: {
    marginRight: '20px',
    fontSize: '32px',
    minWidth: '48px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  authMethodContent: {
    flex: 1,
  },
  authMethodTitle: {
    fontSize: '18px',
    fontWeight: '600',
    marginBottom: '4px',
  },
  authMethodDesc: {
    fontSize: '14px',
    color: 'rgba(255, 255, 255, 0.7)',
  },
  authMethodArrow: {
    fontSize: '20px',
    color: 'rgba(255, 255, 255, 0.5)',
  },
  discordLogo: {
    width: '32px',
    height: '32px',
  },
  discordHeader: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: '16px',
  },
  discordLogoBig: {
    width: '64px',
    height: '64px',
  },
  discordAuthContainer: {
    display: 'flex',
    flexDirection: 'column',
    gap: '24px',
  },
  discordAuthButton: {
    padding: '20px 32px',
    background: '#5865F2',
    border: 'none',
    borderRadius: '16px',
    color: '#ffffff',
    fontSize: '16px',
    fontWeight: '600',
    cursor: 'pointer',
    transition: 'all 0.3s ease',
    position: 'relative',
    overflow: 'hidden',
    textAlign: 'center',
  },
  authInfo: {
    background: 'rgba(255, 255, 255, 0.05)',
    border: '1px solid rgba(255, 255, 255, 0.1)',
    borderRadius: '16px',
    padding: '20px',
  },
  authInfoText: {
    fontSize: '14px',
    color: 'rgba(255, 255, 255, 0.8)',
    margin: '0 0 12px 0',
  },
  authInfoList: {
    margin: 0,
    paddingLeft: '20px',
    fontSize: '14px',
    color: 'rgba(255, 255, 255, 0.7)',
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
    border: '1px solid rgba(255, 255, 255, 0.1)',
    borderRadius: '16px',
    color: '#ffffff',
    fontSize: '16px',
    transition: 'all 0.3s ease',
    boxSizing: 'border-box',
    outline: 'none',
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
    border: '1px solid rgba(255, 255, 255, 0.1)',
    borderRadius: '16px',
    cursor: 'pointer',
    transition: 'all 0.3s ease',
    textAlign: 'center',
  },
  avatarOptionActive: {
    border: '1px solid rgba(139, 92, 246, 0.6)',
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
    position: 'relative',
    bottom: '25px', // Décolle les 4 éléments du bas de l'écran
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
    marginBottom: '6px', // Ajusté pour aligner avec l'icône Discord
  },
  featureText: {
    fontSize: '12px',
    color: 'rgba(255, 255, 255, 0.7)',
    textAlign: 'center',
    fontWeight: '500',
  },
  discordFeature: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: '8px',
    flex: 1,
    textDecoration: 'none',
    color: 'inherit',
    cursor: 'pointer',
    borderRadius: '8px',
    padding: '8px',
    transition: 'all 0.2s ease',
  },
  discordIcon: {
    width: '24px',
    height: '24px',
    marginBottom: '6px', // Même margin que les autres icônes
  },
};