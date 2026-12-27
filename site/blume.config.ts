import { defineConfig } from "blume";

export default defineConfig({
  title: "Kinet",
  description: "Design and render Manim animations on Windows.",
  deployment: { site: "https://docs.trykinet.com" },
  markdown: { imageZoom: true },
  theme: { accent: "teal", radius: "md", mode: "system" },
});

