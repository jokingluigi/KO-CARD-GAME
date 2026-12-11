import path from 'path';
import {execFileSync} from 'node:child_process';
let sourceRevision=process.env.RENDER_GIT_COMMIT??process.env.VITE_BUILD_REVISION;
if(!sourceRevision){try{sourceRevision=execFileSync('git',['rev-parse','--short=12','HEAD'],{encoding:'utf8',timeout:1000}).trim()+(isLocalDirty()?'_local':'');}catch{sourceRevision='build-'+Date.now();}}
function isLocalDirty(){try{return execFileSync('git',['diff','--quiet'],{timeout:1000,stdio:'ignore'}),false;}catch{return true;}}
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

import runtimeErrorOverlay from '@replit/vite-plugin-runtime-error-modal';

const isBuild = process.argv.some((argument) => argument === 'build');
const rawPort = process.env.PORT ?? (isBuild ? '5173' : undefined);

if (!rawPort) {
  throw new Error(
    'PORT environment variable is required but was not provided.',
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

const basePath = process.env.BASE_PATH ?? (isBuild ? '/' : undefined);

if (!basePath) {
  throw new Error(
    'BASE_PATH environment variable is required but was not provided.',
  );
}

export default defineConfig({
  define:{"import.meta.env.VITE_BUILD_REVISION":JSON.stringify(sourceRevision)},
  base: basePath,
  plugins: [
    {name:'ko-release-version',generateBundle(){this.emitFile({type:'asset',fileName:'version.json',source:JSON.stringify({revision:sourceRevision,builtAtUTC:new Date().toISOString()})});}},
    react(),
    tailwindcss(),
    runtimeErrorOverlay(),
    ...(process.env.NODE_ENV !== 'production' &&
    process.env.REPL_ID !== undefined
      ? [
          await import('@replit/vite-plugin-cartographer').then((m) =>
            m.cartographer({
              root: path.resolve(import.meta.dirname, '..'),
            }),
          ),
          await import('@replit/vite-plugin-dev-banner').then((m) =>
            m.devBanner(),
          ),
        ]
      : []),
  ],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, 'src'),
      '@assets': path.resolve(
        import.meta.dirname,
        '..',
        '..',
        'attached_assets',
      ),
    },
    dedupe: ['react', 'react-dom'],
  },
  root: path.resolve(import.meta.dirname),
  build: {
    outDir: path.resolve(import.meta.dirname, 'dist/public'),
    emptyOutDir: true,
    rollupOptions: {
      output: {
        // 2026-12-12: 아이콘 하나·작은 서버 연결 파일 하나마다 따로 받아 첫 화면에 작은 파일 수십 개를
        // 차례로 내려받았다(느린 휴대폰 망에서 몇 초). 아이콘은 한 묶음으로(약 10KB 압축).
        manualChunks(id) {
          if (id.includes('node_modules') && id.includes('lucide-react')) return 'icons';
          return undefined;
        },
      },
    },
  },
  server: {
    port,
    strictPort: true,
    host: '0.0.0.0',
    allowedHosts: true,
    fs: {
      strict: true,
    },
  },
  preview: {
    port,
    host: '0.0.0.0',
    allowedHosts: true,
  },
});
