import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { nodePolyfills } from 'vite-plugin-node-polyfills';

export default defineConfig({
    plugins: [
        react(),
        nodePolyfills({
            include: ['path', 'stream', 'util'],
            globals: {
                Buffer: true,
                global: true,
                process: true,
            },
        }),
    ],
    server: {
        port: Number(process.env.PORT || process.env.VITE_PORT || 7103),
        strictPort: true,
        proxy: {
            '/socket.io': {
                target: 'http://localhost:3001',
                ws: true,
                changeOrigin: true,
            },
        },
    },
    build: {
        target: 'esnext',
        rollupOptions: {
            output: {
                manualChunks(id) {
                    if (id.includes('/node_modules/')) {
                        if (id.includes('/react/') || id.includes('/react-dom/') || id.includes('/react-router')) {
                            return 'react';
                        }
                        if (id.includes('/@solana/') || id.includes('/@coral-xyz/')) {
                            return 'web3';
                        }
                        if (id.includes('/@react-three/') || id.includes('/three/') || id.includes('/simplex-noise/')) {
                            return 'three';
                        }
                        if (id.includes('/@supabase/') || id.includes('/@vercel/')) {
                            return 'analytics';
                        }
                    }
                    if (id.includes('/src/components/scenes/')) {
                        return 'scenes';
                    }
                },
            },
        },
    },
});
