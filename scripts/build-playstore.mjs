/**
 * @fileoverview Cross-platform build script for the commercial Google Play ("player") flavor.
 * Strips GM and Admin routes completely via VITE_APP_FLAVOR=player and outputs to dist-playstore/.
 */
import { build } from 'vite';

process.env.VITE_APP_FLAVOR = 'player';

await build({
  mode: 'production',
  build: {
    outDir: 'dist-playstore',
    emptyOutDir: true
  }
});
