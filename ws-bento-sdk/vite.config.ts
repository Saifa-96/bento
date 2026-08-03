import { defineConfig } from 'vite'
import dts from 'vite-plugin-dts'

export default defineConfig({
  build: {
    lib: {
      entry: {
        index: import.meta.dirname + '/src/index.ts',
        react: import.meta.dirname + '/src/react.ts',
      },
      formats: ['es'],
    },
    outDir: 'dist',
    rollupOptions: {
      external: ['penpal', 'react'],
    },
  },
  plugins: [
    dts({
      rollupTypes: true,
      tsconfigPath: './tsconfig.json',
      entryRoot: 'src',
      outDir: 'dist',
    }),
  ],
})
