import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import path from 'path';
import { transformWithOxc } from 'vite';

// The app's components are .js files containing JSX (React 19 automatic runtime,
// no React import). Vite 8 infers the JSX parser from the extension, so a plain
// .js source fails to parse. This pre-transform re-reads them as .jsx.
const jsxInJs = () => ({
  name: 'sala:jsx-in-js',
  enforce: 'pre',
  async transform(code, id) {
    if (!/\.js$/.test(id) || id.includes('node_modules')) return null;
    if (!code.includes('<')) return null;
    const result = await transformWithOxc(code, id.slice(0, -3) + '.jsx', { lang: 'jsx' });
    return { code: result.code, map: result.map };
  },
});

export default defineConfig({
  plugins: [jsxInJs(), react({ include: /\.(jsx?|tsx?)$/ })],
  test: {
    // lib tests are pure JS; component tests need a DOM.
    environmentMatchGlobs: [['components/**', 'jsdom']],
    include: ['lib/**/*.test.js', 'components/**/*.test.jsx'],
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, '.'),
    },
  },
});