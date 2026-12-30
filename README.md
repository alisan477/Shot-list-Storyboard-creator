# Shot List / Storyboard Creator

A web app for drafting scenes, assigning shots, sketching storyboards, and exporting shot lists for film and video productions.

## Live demo

https://alisan477.github.io/Shot-list-Storyboard-creator/

## Features

- **Scenes**: number, description, location (INT/EXT), time of day
- **Shots**: number, size (EWS–ECU), action, camera movement, lens, duration
- **Production numbering**: toggle "1A numbering" in the header to auto-number shots within each scene (1A, 1B, 2A…)
- **Two views**: List view (edit scenes/shots) and Pages view (print-ready storyboard pages)
- **Pages view**: arrange shots on virtual pages with configurable grid (2×2, 2×3, 3×4) and frame aspect ratio. Each cell shows the shot thumbnail, number, and description. Prints one page per sheet.
- **Sketch editor** (click a shot thumbnail):
  - **Layers**: multiple drawing layers per shot with visibility toggles, opacity sliders, and add/delete
  - Drawing tools: brush, eraser, line, arrow, rectangle, ellipse
  - **Text tool**: click canvas to place text labels
  - **Stamps**: 8 preset stamps (person, camera, light, furniture…) — click a stamp, then click canvas to place
  - **Posable figures**: 6 pose presets (standing, walking, sitting, aiming, running, crouching). Click a preset, then click canvas to place. Click a placed figure to edit joint angles with sliders, flip, or delete.
  - **3D Blocking**: click the "3D" button to open a 3D viewport with posable mannequins. Orbit the camera, pick camera presets (wide, medium, close-up, top-down, low angle), pose figures, then capture the view onto the active layer.
  - Color palette (4 colors) and brush size slider (1–20px)
  - Undo (up to 20 steps) and clear canvas
  - Aspect ratio selector: 16:9, 2.39:1, 4:3, 1:1
  - Larger canvas with draggable frame overlay — draw past the frame, reframe anytime
  - Rule-of-thirds grid on the frame
- **Drag-and-drop**: reorder scenes, reorder/move shots between scenes
- **Runtime calculator**: per-shot duration, per-scene subtotal, total runtime
- **Share via URL**: encode the entire project in a shareable link
- **Export**: CSV and print-friendly view (list or pages)
- Auto-saves to browser localStorage

## Run locally

Open `index.html` in any browser, or serve the folder with any static file server. The 3D blocking feature loads Three.js from a CDN and requires an internet connection.
