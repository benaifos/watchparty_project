/**
 * Secure Authentication Server for WatchP
 * Handles Discord OAuth flow with proper security measures
 */

import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import crypto from 'crypto';

// Load environment variables
const __dirname = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: join(__dirname, '../.env') });

const app = express();
const PORT = process.env.PORT || 3001;

// Security middleware
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      scriptSrc: ["'self'"],
      imgSrc: ["'self'", "data:", "https:"],
      connectSrc: ["'self'", process.env.CLIENT_URL, "https://discord.com"],
      frameSrc: ["'none'"],
      objectSrc: ["'none'"]
    },
  },
  crossOriginEmbedderPolicy: false
}));

// CORS configuration
const corsOptions = {
  origin: function (origin, callback) {
    const allowedOrigins = process.env.ALLOWED_ORIGINS?.split(',') || [];
    if (!origin || allowedOrigins.includes(origin)) {
      callback(null, true);
    } else {
      callback(new Error('Not allowed by CORS'));
    }
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-CSRF-Token']
};

app.use(cors(corsOptions));

// Rate limiting
const limiter = rateLimit({
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000, // 15 minutes
  max: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS) || 100,
  message: {
    error: 'Too many requests from this IP, please try again later.'
  },
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    console.warn(`Rate limit exceeded for IP: ${req.ip}`);
    res.status(429).json({
      error: 'Too many requests',
      retryAfter: Math.round(limiter.windowMs / 1000)
    });
  }
});

app.use(limiter);

// Body parsing and cookies
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(cookieParser(process.env.SESSION_SECRET));

// Trust proxy for rate limiting (important for production)
app.set('trust proxy', 1);

// Security headers middleware
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  
  // Add CSRF token to all responses
  if (!req.csrfToken) {
    req.csrfToken = crypto.randomBytes(32).toString('hex');
  }
  res.setHeader('X-CSRF-Token', req.csrfToken);
  
  next();
});

// Health check endpoint
app.get('/health', (req, res) => {
  res.status(200).json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    environment: process.env.NODE_ENV
  });
});

// CSRF token endpoint
app.get('/auth/csrf', (req, res) => {
  const token = crypto.randomBytes(32).toString('hex');
  
  res.cookie('csrf-token', token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    maxAge: 30 * 60 * 1000 // 30 minutes
  });
  
  res.json({ csrfToken: token });
});

// Discord OAuth initiation
app.post('/auth/discord/initiate', async (req, res) => {
  try {
    const { redirectUri } = req.body;
    
    if (!redirectUri || !redirectUri.startsWith(process.env.CLIENT_URL)) {
      return res.status(400).json({ error: 'Invalid redirect URI' });
    }
    
    // Generate secure state for CSRF protection
    const state = crypto.randomBytes(32).toString('hex');
    
    // Store state in secure cookie
    res.cookie('oauth-state', state, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 5 * 60 * 1000 // 5 minutes
    });
    
    // Build Discord OAuth URL
    const discordAuthUrl = new URL('https://discord.com/api/oauth2/authorize');
    discordAuthUrl.searchParams.set('client_id', process.env.DISCORD_CLIENT_ID);
    discordAuthUrl.searchParams.set('redirect_uri', process.env.DISCORD_REDIRECT_URI);
    discordAuthUrl.searchParams.set('response_type', 'code');
    discordAuthUrl.searchParams.set('scope', 'identify email');
    discordAuthUrl.searchParams.set('state', state);
    
    console.log(`OAuth initiated for state: ${state}`);
    
    res.json({
      authUrl: discordAuthUrl.toString(),
      state
    });
    
  } catch (error) {
    console.error('OAuth initiation error:', error);
    res.status(500).json({ error: 'Authentication initiation failed' });
  }
});

// Discord OAuth callback
app.get('/auth/discord/callback', async (req, res) => {
  try {
    const { code, state, error } = req.query;
    
    // Check for OAuth errors
    if (error) {
      console.error('Discord OAuth error:', error);
      return res.redirect(`${process.env.CLIENT_URL}/auth/error?error=${encodeURIComponent(error)}`);
    }
    
    // Verify state (CSRF protection)
    const storedState = req.cookies['oauth-state'];
    if (!storedState || storedState !== state) {
      console.error('Invalid OAuth state - possible CSRF attack');
      return res.redirect(`${process.env.CLIENT_URL}/auth/error?error=invalid_state`);
    }
    
    // Clear state cookie
    res.clearCookie('oauth-state');
    
    if (!code) {
      return res.redirect(`${process.env.CLIENT_URL}/auth/error?error=no_code`);
    }
    
    // Exchange code for Discord tokens
    const tokenResponse = await fetch('https://discord.com/api/oauth2/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        client_id: process.env.DISCORD_CLIENT_ID,
        client_secret: process.env.DISCORD_CLIENT_SECRET,
        code: code,
        grant_type: 'authorization_code',
        redirect_uri: process.env.DISCORD_REDIRECT_URI,
      }),
    });
    
    if (!tokenResponse.ok) {
      console.error('Discord token exchange failed:', tokenResponse.statusText);
      return res.redirect(`${process.env.CLIENT_URL}/auth/error?error=token_exchange_failed`);
    }
    
    const tokens = await tokenResponse.json();
    
    // Get Discord user info
    const userResponse = await fetch('https://discord.com/api/users/@me', {
      headers: {
        'Authorization': `Bearer ${tokens.access_token}`,
      },
    });
    
    if (!userResponse.ok) {
      console.error('Discord user fetch failed:', userResponse.statusText);
      return res.redirect(`${process.env.CLIENT_URL}/auth/error?error=user_fetch_failed`);
    }
    
    const discordUser = await userResponse.json();
    
    // Generate session token
    const sessionToken = crypto.randomBytes(64).toString('hex');
    
    // Hash tokens for storage (never store plain tokens)
    const accessTokenHash = crypto.createHash('sha256').update(tokens.access_token).digest('hex');
    const refreshTokenHash = tokens.refresh_token ? 
      crypto.createHash('sha256').update(tokens.refresh_token).digest('hex') : '';
    
    // Here you would call your SpacetimeDB create_auth_session reducer
    // For now, we'll simulate success
    console.log('Session created for Discord user:', {
      id: discordUser.id,
      username: discordUser.username,
      discriminator: discordUser.discriminator
    });
    
    // Set secure session cookie
    res.cookie('session-token', sessionToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: process.env.SAME_SITE || 'lax',
      maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days
    });
    
    // Redirect to client with success
    res.redirect(`${process.env.CLIENT_URL}/auth/success`);
    
  } catch (error) {
    console.error('OAuth callback error:', error);
    res.redirect(`${process.env.CLIENT_URL}/auth/error?error=callback_failed`);
  }
});

// Session validation endpoint
app.post('/auth/validate', (req, res) => {
  try {
    const sessionToken = req.cookies['session-token'];
    
    if (!sessionToken) {
      return res.status(401).json({ error: 'No session token' });
    }
    
    // Here you would validate with SpacetimeDB
    // For now, simulate validation
    const isValid = sessionToken.length === 128; // Basic check
    
    if (!isValid) {
      res.clearCookie('session-token');
      return res.status(401).json({ error: 'Invalid session' });
    }
    
    res.json({
      valid: true,
      user: {
        // Return user info from your database
        id: 'mock-user-id',
        username: 'mock-username'
      }
    });
    
  } catch (error) {
    console.error('Session validation error:', error);
    res.status(500).json({ error: 'Validation failed' });
  }
});

// Logout endpoint
app.post('/auth/logout', (req, res) => {
  try {
    const sessionToken = req.cookies['session-token'];
    
    if (sessionToken) {
      // Here you would call SpacetimeDB logout reducer
      console.log('User logged out');
    }
    
    res.clearCookie('session-token');
    res.clearCookie('csrf-token');
    
    res.json({ success: true });
    
  } catch (error) {
    console.error('Logout error:', error);
    res.status(500).json({ error: 'Logout failed' });
  }
});

// Error handling middleware
app.use((error, req, res, next) => {
  console.error('Server error:', error);
  
  if (error.message === 'Not allowed by CORS') {
    return res.status(403).json({ error: 'CORS policy violation' });
  }
  
  res.status(500).json({
    error: 'Internal server error',
    ...(process.env.NODE_ENV === 'development' && { details: error.message })
  });
});

// 404 handler
app.use('*', (req, res) => {
  res.status(404).json({ error: 'Endpoint not found' });
});

// Start server
const server = app.listen(PORT, () => {
  console.log(`🔐 Auth server running on port ${PORT}`);
  console.log(`Environment: ${process.env.NODE_ENV}`);
  console.log(`Client URL: ${process.env.CLIENT_URL}`);
  console.log(`Discord Client ID: ${process.env.DISCORD_CLIENT_ID ? 'Set' : 'Missing'}`);
  console.log(`Discord Client Secret: ${process.env.DISCORD_CLIENT_SECRET ? 'Set' : 'Missing'}`);
});

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('SIGTERM signal received: closing HTTP server');
  server.close(() => {
    console.log('HTTP server closed');
  });
});

process.on('SIGINT', () => {
  console.log('SIGINT signal received: closing HTTP server');
  server.close(() => {
    console.log('HTTP server closed');
  });
});

export default app;