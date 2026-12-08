/**
 * @fileoverview Vite configuration for Veilbreakers.
 * Supports two build flavors:
 * - 'studio' (default): includes Player (/), GM (/#/gm), and Admin (/#/admin) routes.
 * - 'player': commercial Google Play build with GM/Admin dead-code eliminated.
 */
import { defineConfig } from 'vite';
import { adminSyncPlugin } from './vite/adminSyncPlugin.js';

export default defineConfig(({ mode }) => {
  const flavor = process.env.VITE_APP_FLAVOR === 'player' ? 'player' : 'studio';

  return {
    define: {
      'import.meta.env.VITE_APP_FLAVOR': JSON.stringify(flavor)
    },
    plugins: [
      adminSyncPlugin()
    ],
    build: {
      outDir: flavor === 'player' ? 'dist-playstore' : 'dist',
      emptyOutDir: true,
      sourcemap: mode === 'development',
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('/src/routes/admin/') || id.includes('\\src\\routes\\admin\\')) {
              return 'route-admin';
            }
            if (id.includes('/src/routes/gm/') || id.includes('\\src\\routes\\gm\\')) {
              return 'route-gm';
            }
            return undefined;
          }
        }
      }
    }
  };
});
