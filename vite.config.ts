import { defineConfig } from 'vite';

// GitHub Pages のプロジェクトページは /neko-murezukuri-2/ 配下。本番ビルドだけベースパスを付ける。
export default defineConfig(({ command }) => ({
  base: command === 'build' ? '/neko-murezukuri-2/' : '/',
}));
