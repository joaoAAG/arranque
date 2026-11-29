import { defineConfig, minimal2023Preset } from '@vite-pwa/assets-generator/config';

export default defineConfig({
  preset: {
    ...minimal2023Preset,
    maskable: { ...minimal2023Preset.maskable, resizeOptions: { background: '#0A0A0A' } },
    apple: { ...minimal2023Preset.apple, resizeOptions: { background: '#0A0A0A' } },
  },
  images: ['public/logo.svg'],
});
