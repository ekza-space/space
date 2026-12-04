import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { nodePolyfills } from 'vite-plugin-node-polyfills';

export default defineConfig({
    resolve: {
        // Linked workspace SDKs must resolve injected shims and shared runtime
        // packages from this host app, including during a production build.
        dedupe: ['react', 'react-dom', 'three', '@react-three/fiber', '@solana/web3.js', 'vite-plugin-node-polyfills'],
    },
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
                // Pin loopback to IPv4: on macOS `localhost` may resolve to
                // ::1 while the local Rust server is listening on IPv4.
                target: 'http://127.0.0.1:3001',
                ws: true,
                changeOrigin: true,
            },
        },
    },
    build: {
        target: 'esnext',
        rollupOptions: {
            input: ["index.html", "play.html"],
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
