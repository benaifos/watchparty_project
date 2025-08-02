/**
 * WebGL Context Manager
 * Gère les contextes WebGL pour éviter les débordements
 */

class WebGLContextManager {
  private static instance: WebGLContextManager;
  private activeContexts: Set<WebGLRenderingContext | WebGL2RenderingContext> = new Set();
  private maxContexts = 8; // Limite conservative
  
  static getInstance(): WebGLContextManager {
    if (!WebGLContextManager.instance) {
      WebGLContextManager.instance = new WebGLContextManager();
    }
    return WebGLContextManager.instance;
  }

  registerContext(context: WebGLRenderingContext | WebGL2RenderingContext): boolean {
    if (this.activeContexts.size >= this.maxContexts) {
      console.warn(`WebGL: Maximum contexts (${this.maxContexts}) reached. Cannot create new context.`);
      return false;
    }
    
    this.activeContexts.add(context);
    // WebGL context registered
    return true;
  }

  unregisterContext(context: WebGLRenderingContext | WebGL2RenderingContext): void {
    this.activeContexts.delete(context);
    // WebGL context unregistered
  }

  getActiveContextCount(): number {
    return this.activeContexts.size;
  }

  canCreateContext(): boolean {
    return this.activeContexts.size < this.maxContexts;
  }

  forceCleanup(): void {
    console.warn('WebGL: Forcing cleanup of all contexts');
    this.activeContexts.clear();
  }
}

export const webglContextManager = WebGLContextManager.getInstance();

// Configuration optimisée pour les Canvas React Three Fiber
export const getOptimizedGLConfig = (priority: 'high' | 'normal' | 'low' = 'normal') => {
  const baseConfig = {
    alpha: true,
    preserveDrawingBuffer: false,
    failIfMajorPerformanceCaveat: false,
  };

  switch (priority) {
    case 'high': // Pour GameScene principal
      return {
        ...baseConfig,
        powerPreference: "high-performance" as const,
        antialias: false,
        stencil: true,
      };
    
    case 'normal': // Pour UI panels
      return {
        ...baseConfig,
        powerPreference: "default" as const,
        antialias: false,
        stencil: false,
      };
    
    case 'low': // Pour prévisualisations
      return {
        ...baseConfig,
        powerPreference: "low-power" as const,
        antialias: false,
        stencil: false,
      };
  }
};

// Hook pour gérer automatiquement les contextes
export const createContextAwareGLConfig = (priority: 'high' | 'normal' | 'low' = 'normal') => {
  const config = getOptimizedGLConfig(priority);
  
  return {
    gl: config,
    onCreated: ({ gl }: { gl: any }) => {
      const context = gl.getContext();
      if (webglContextManager.registerContext(context)) {
        // Optimisations pixels selon la priorité
        const pixelRatioLimit = priority === 'high' ? 2 : priority === 'normal' ? 1.5 : 1;
        gl.setPixelRatio(Math.min(window.devicePixelRatio, pixelRatioLimit));
        
        // WebGL context created
        
        // Gérer les événements de contexte WebGL directement
        const canvas = gl.domElement;
        canvas.addEventListener('webglcontextlost', (event: Event) => {
          // WebGL context lost
          event.preventDefault();
        });
        
        canvas.addEventListener('webglcontextrestored', () => {
          // WebGL context restored
        });
      } else {
        throw new Error('Cannot create WebGL context: limit exceeded');
      }
    }
  };
};