import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { installPractice } from './scripts/omoba-package.mjs';
import { computePackage } from './scripts/gpu/compute-package.mjs';
import { build as bundleNode } from 'esbuild';
import { build, defineConfig, loadEnv } from 'vite';
import { DEFAULT_AVATARS } from './src/features/avatar/defaultAvatars';
import { guestRooms } from './src/features/guest/rooms';
import react from '@vitejs/plugin-react';
import { nodePolyfills } from 'vite-plugin-node-polyfills';

export default defineConfig(({ mode, command }) => ({
    ...(mode === 'tour' && { cacheDir: 'build/tour-deps', optimizeDeps: { entries: ['tour.html'] } }),
    resolve: {
        // Linked workspace SDKs must resolve injected shims and shared runtime
        // packages from this host app, including during a production build.
        dedupe: ['react', 'react-dom', 'three', '@react-three/fiber', '@solana/web3.js', 'vite-plugin-node-polyfills'],
    },
    plugins: [
        react(),
        {
            name: 'ekza-omoba-practice',
            apply: (_, env) => env.mode !== 'guest' && env.mode !== 'tour',
            async buildStart() {
                if (command === 'build') await installPractice(join(process.cwd(), 'public/games/omoba'));
            },
            configureServer(server) {
                let ready: Promise<void> | undefined;
                server.middlewares.use('/games/omoba', (_req, _res, next) => {
                    ready ??= installPractice(join(process.cwd(), 'public/games/omoba'));
                    ready.then(() => next(), error => { ready = undefined; next(error); });
                });
            },
        },
        {
            name: 'ekza-education-client',
            apply: (_, env) => env.command === 'build' && env.mode !== 'guest' && env.mode !== 'tour',
            async generateBundle() {
                const { outputFiles } = await bundleNode({
                    entryPoints: ['scripts/teachers/volunteer.mjs'],
                    platform: 'node', target: 'node22', format: 'cjs',
                    bundle: true, write: false, legalComments: 'eof',
                });
                this.emitFile({ type: 'asset', fileName: 'ekza-education.cjs', source: outputFiles[0].text });
                for (const [entry, fileName] of [
                    ['kepos', 'ekza-gpu.mjs'],
                    ['manager', 'ekza-gpu-manager.mjs'],
                    ['compute', 'ekza-compute.mjs'],
                ]) {
                    const gpu = await bundleNode({
                        entryPoints: [`scripts/gpu/${entry}.mjs`],
                        platform: 'node', target: 'node22', format: 'esm',
                        bundle: true, write: false, legalComments: 'eof',
                        define: entry === 'compute' ? {
                            __COMPUTE_KITTEN__: JSON.stringify('data:image/webp;base64,' +
                                await readFile('public/avatars/defaults/thumbs/orbit-kitten.webp', 'base64')),
                        } : undefined,
                    });
                    const source = gpu.outputFiles[0].contents;
                    this.emitFile({ type: 'asset', fileName, source });
                    if (entry === 'compute') {
                        this.emitFile({ type: 'asset', fileName: 'ekza-compute.zip', source: computePackage(source) });
                    }
                }
            },
        },
        {
            name: 'ekza-guest-entry',
            apply: (_, { mode }) => mode === 'guest',
            config(_, { mode }) {
                const env = loadEnv(mode, process.cwd(), 'VITE_SPACE_GUEST_ROOMS');
                if (!guestRooms(env.VITE_SPACE_GUEST_ROOMS ?? '').size) {
                    throw new Error('Guest builds require VITE_SPACE_GUEST_ROOMS with approved revisions including room 1');
                }
            },
            // Avoid publishing the full site's mini-game catalogue and releases.
            async generateBundle() {
                const files = [
                    'models/agora/socrates.glb', 'models/agora/CREDITS.txt',
                    'avatars/defaults/ATTRIBUTION.md', 'avatars/defaults/manifest.json',
                ];
                for (const { url, thumbnail } of DEFAULT_AVATARS) {
                    if (!/^\/avatars\/defaults\/[a-z0-9-]+\.glb$/.test(url)) throw new Error('Unknown guest avatar');
                    files.push(url.slice(1));
                    if (thumbnail) files.push(thumbnail.slice(1));
                }
                for (const fileName of files) {
                    this.emitFile({ type: 'asset', fileName, source: await readFile(join('public', fileName)) });
                }
            },
            // Optional sidecars for the standalone guest server. Read the
            // final bytes after Vite resolves preload links and asset hashes.
            async writeBundle({ dir }, bundle) {
                if (!dir) return;
                for (const file of Object.values(bundle)) {
                    if (!/^assets\/.+\.(js|css)$/.test(file.fileName) && !file.fileName.endsWith('.glb')) continue;
                    const path = join(dir, file.fileName);
                    await writeFile(path + '.gz', gzipSync(await readFile(path)));
                }
            },
            transformIndexHtml: {
                order: 'pre',
                handler(html) {
                    if (!html.includes('./src/index.tsx')) throw new Error('Unknown Ekza Space entry point');
                    return html.replace('./src/index.tsx', './src/guest.tsx');
                },
            },
        },
        {
            // Keep the frame outside the game's vendor graph. A shared
            // Rollup input also preloads the wallet and all game renderers.
            name: 'ekza-embed-tour',
            apply: (_, env) => env.command === 'build' && !['guest', 'characters', 'tour'].includes(env.mode),
            async writeBundle({ dir }) {
                if (dir) await build({ mode: 'tour', build: { outDir: dir, emptyOutDir: false } });
            },
        },
        {
            name: 'ekza-solo-tour',
            apply: (_, env) => env.mode === 'tour' && env.command === 'build',
            async generateBundle() {
                for (const font of ['Manrope', 'SpaceGrotesk']) {
                    const fileName = 'fonts/' + font + '-OFL.txt';
                    this.emitFile({ type: 'asset', fileName, source: await readFile(join('src/features/tour', fileName)) });
                }
                for (const asset of ['orbit-kitten.glb', 'orbit.glb', 'thumbs/orbit-kitten.webp', 'ATTRIBUTION.md']) {
                    const fileName = 'avatars/defaults/' + asset;
                    this.emitFile({ type: 'asset', fileName, source: await readFile(join('public', fileName)) });
                }
            },
        },
        mode !== 'tour' && nodePolyfills({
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
            [mode === 'guest' ? '/guest/socket.io' : '/socket.io']: {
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
        copyPublicDir: mode !== 'guest' && mode !== 'tour',
        rollupOptions: {
            input: mode === "tour" ? ["tour.html"] : mode === "guest" ? ["index.html"] : mode === "characters"
                    ? ["index.html", "play.html", "pulse.html", "characters.html"] : ["index.html", "play.html", "pulse.html", "compute.html"],
            output: {
                manualChunks(id) {
                    // Let the pilot load a standalone 3D stage without the wallet bundle.
                    if (mode === "characters" || mode === "tour") return;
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
                },
            },
        },
    },
}));
