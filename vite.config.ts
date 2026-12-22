import react from "@vitejs/plugin-react";
import {defineConfig} from "vite";

export default defineConfig({
    // GitHub Pages serves the site from `https://kkysen.github.io/scramble/`.
    base: "/scramble/",
    plugins: [react()],
});
