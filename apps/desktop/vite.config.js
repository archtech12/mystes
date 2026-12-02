import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
export default defineConfig({
    plugins: [react()],
    clearScreen: false,
    server: {
        port: 1420,
        strictPort: true,
        // Tauri watches Rust sources itself; Vite must never inspect Cargo's locked build output.
        watch: { ignored: ["**/src-tauri/**"] },
    },
});
