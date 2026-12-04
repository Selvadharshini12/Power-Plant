# G0278 – POWER PLANT

A 2D electricity management simulation game built with **HTML5, CSS3, Vanilla JavaScript, and HTML5 Canvas**.

---

## Project Overview

In **G0278 – POWER PLANT**, players act as grid operators balancing live electricity generation with city power demand while avoiding static and moving hazards.

### Levels
1. **Level 1 – Grid Stabilization**: Match a single city grid's fluctuating power demand using generators while avoiding static overload barriers.
2. **Level 2 – Dual Grid Challenge**: Balance two independent city power sectors simultaneously while avoiding moving electrical surge hazards.

---

## Project Structure

```text
Power-Plant/
├── index.html      # Main HTML document, canvas, HUD, and menu overlays
├── style.css       # Futuristic dark navy, neon blue & green styling
├── game.js         # Core HTML5 Canvas engine, game loop, city & generator rendering
├── menu.js         # Screen transitions, pause/resume, level select, and modals
├── levels.js       # Level 1 & Level 2 configuration data
├── hazards.js      # Static obstacles & moving surge hazard classes
├── hud.js          # Live HUD controller (Score, Timer, Power, Demand, Stability)
├── assets/         # Icons, graphics, and visual assets
│   └── logo.svg
└── README.md       # Project documentation and GitHub collaboration guide
```

---

## How to Run & Test Locally

### Option 1: Open Directly in Browser
1. Open the `Power-Plant` folder.
2. Double-click `index.html` to launch it in Chrome, Edge, or Firefox.

### Option 2: VS Code Live Server (Recommended)
1. Open the `Power-Plant` folder in VS Code.
2. Install the **Live Server** extension.
3. Right-click `index.html` and choose **Open with Live Server**.

---

## Team Collaboration Plan (4 Members & 20+ Commits)

Because the code is split into clean modular files, 4 team members can work in parallel with minimal merge conflicts:

| Team Member | Primary Ownership | Suggested Branches |
| :--- | :--- | :--- |
| **Member 1** | Core Engine & Physics (`game.js`) | `feature/canvas-engine`, `feature/power-physics` |
| **Member 2** | UI, Theme & Menus (`index.html`, `style.css`, `menu.js`) | `feature/home-ui`, `feature/menu-flows` |
| **Member 3** | Level Design & HUD (`levels.js`, `hud.js`) | `feature/level-1`, `feature/level-2`, `feature/hud-polish` |
| **Member 4** | Hazards, Effects & Docs (`hazards.js`, `assets/`, `README.md`) | `feature/hazards`, `feature/effects` |

### Suggested Git Workflow (20+ Meaningful Commits)
- Create small, focused commits (e.g., `feat: add animated home screen skyline`, `feat: implement level 1 demand curve`, `fix: clamp stability percentage on overload`).
- Open Pull Requests into `main` so teammates review changes before merging.
