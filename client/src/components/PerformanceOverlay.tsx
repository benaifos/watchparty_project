/**
 * PerformanceOverlay.tsx - Overlay de monitoring des performances
 * 
 * Affiche les statistiques de performance en temps réel
 * Utile pour le debug et l'optimisation
 */

import React, { useState, useEffect } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import { performanceMonitor } from '../utils/PerformanceMonitor';

interface PerformanceOverlayProps {
  enabled?: boolean;
  position?: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
  detailed?: boolean;
}

export const PerformanceOverlay: React.FC<PerformanceOverlayProps> = ({
  enabled = true,
  position = 'top-right',
  detailed = false
}) => {
  const { gl } = useThree();
  const [stats, setStats] = useState<ReturnType<typeof performanceMonitor.getStats>>();

  // Configuration des callbacks pour auto-ajustement
  useEffect(() => {
    performanceMonitor.setCallbacks(
      (severity) => {
        console.warn(`⚠️ Performance drop detected: ${severity}`);
        // Ici on pourrait ajuster automatiquement les paramètres graphiques
      },
      () => {
        console.log('✅ Performance recovered');
      }
    );

    return () => {
      performanceMonitor.setCallbacks();
    };
  }, []);

  // Mise à jour des stats chaque frame
  useFrame(() => {
    if (!enabled) return;
    
    // Mise à jour du moniteur avec le renderer
    performanceMonitor.update(gl);
    
    // Mise à jour de l'affichage toutes les 10 frames
    if (Math.random() < 0.1) {
      setStats(performanceMonitor.getStats());
    }
  });

  if (!enabled || !stats || !stats.current) return null;

  const positionStyles = {
    'top-left': { top: 10, left: 10 },
    'top-right': { top: 10, right: 10 },
    'bottom-left': { bottom: 10, left: 10 },
    'bottom-right': { bottom: 10, right: 10 }
  };

  const getTrendIcon = (trend: string) => {
    switch (trend) {
      case 'improving': return '📈';
      case 'degrading': return '📉';
      default: return '➡️';
    }
  };

  const getQualityColor = (level: string) => {
    switch (level) {
      case 'ultra': return '#4ade80';
      case 'high': return '#22c55e';
      case 'medium': return '#f59e0b';
      case 'low': return '#ef4444';
      default: return '#ffffff';
    }
  };

  return (
    <Html
      position={[0, 0, 0]}
      style={{
        position: 'fixed',
        ...positionStyles[position],
        background: 'rgba(0, 0, 0, 0.8)',
        color: 'white',
        padding: '10px',
        borderRadius: '8px',
        fontFamily: 'monospace',
        fontSize: '12px',
        minWidth: '200px',
        pointerEvents: 'none',
        userSelect: 'none',
        zIndex: 1000
      }}
    >
      <div>
        <h3 style={{ margin: '0 0 8px 0', fontSize: '14px', borderBottom: '1px solid #444', paddingBottom: '4px' }}>
          🎮 Performance Monitor
        </h3>
        
        <div style={{ marginBottom: '4px' }}>
          <strong>FPS:</strong> {stats.current.fps} / {stats.current.averageFPS} avg
          <span style={{ marginLeft: '8px' }}>{getTrendIcon(stats.trend)}</span>
        </div>
        
        <div style={{ marginBottom: '4px' }}>
          <strong>Frame Time:</strong> {stats.current.frameTime}ms
        </div>
        
        <div style={{ marginBottom: '4px' }}>
          <strong>Quality:</strong> 
          <span style={{ color: getQualityColor(stats.qualityLevel), marginLeft: '4px' }}>
            {stats.qualityLevel.toUpperCase()}
          </span>
        </div>

        {detailed && (
          <>
            <div style={{ borderTop: '1px solid #444', marginTop: '8px', paddingTop: '8px' }}>
              <div style={{ marginBottom: '4px' }}>
                <strong>Draw Calls:</strong> {stats.current.drawCalls}
              </div>
              
              <div style={{ marginBottom: '4px' }}>
                <strong>Triangles:</strong> {(stats.current.triangles / 1000).toFixed(1)}k
              </div>
              
              <div style={{ marginBottom: '4px' }}>
                <strong>Memory:</strong> {stats.current.memoryUsage}MB
              </div>
              
              <div style={{ marginBottom: '4px' }}>
                <strong>GPU Textures:</strong> {stats.current.gpuMemory}
              </div>
            </div>
            
            {/* Recommendations */}
            {stats.current.fps < 30 && (
              <div style={{ 
                borderTop: '1px solid #444', 
                marginTop: '8px', 
                paddingTop: '8px',
                color: '#ef4444',
                fontSize: '11px'
              }}>
                ⚠️ Low FPS detected!<br/>
                Reducing quality settings...
              </div>
            )}
          </>
        )}
      </div>
    </Html>
  );
};

// Hook pour accéder aux stats de performance depuis d'autres composants
export const usePerformanceStats = () => {
  const [stats, setStats] = useState<ReturnType<typeof performanceMonitor.getStats>>();
  
  useEffect(() => {
    const interval = setInterval(() => {
      setStats(performanceMonitor.getStats());
    }, 1000);
    
    return () => clearInterval(interval);
  }, []);
  
  return stats;
};