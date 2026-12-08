import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/**
 * `vite build --mode single`: one self-contained HTML file that runs by double-click.
 * Module scripts cannot be loaded over file://, so JS and CSS must be inline.
 */
function singleHtml(): Plugin {
  return {
    name: 'single-html',
    enforce: 'post',
    generateBundle(_, bundle) {
      const page = bundle['index.html'];
      if (page?.type !== 'asset') return;
      let html = String(page.source);
      for (const [name, file] of Object.entries(bundle)) {
        const tag = new RegExp(`<(script|link)[^>]*(src|href)="\\./${name}"[^>]*>(</script>)?`);
        if (file.type === 'chunk') {
          const code = file.code.replace(/<\/script/gi, '<\\/script');
          html = html.replace(tag, '').replace('</body>', () => `<script type="module">${code}</script></body>`);
        } else if (name.endsWith('.css')) {
          html = html.replace(tag, () => `<style>${String(file.source)}</style>`);
        } else {
          continue;
        }
        delete bundle[name];
      }
      delete bundle['index.html'];
      this.emitFile({ type: 'asset', fileName: 'Open-IELTS.html', source: html });
    },
  };
}

export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [react(), tailwindcss(), mode === 'single' && singleHtml()],
  build: mode === 'single' ? { outDir: 'release' } : {},
  server: {
    port: 5173,
    strictPort: false,
  },
}));
