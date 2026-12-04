/**
 * game.js
 * Main HTML5 Canvas game engine for G0278 – POWER PLANT.
 * Coordinates the game loop, animated city & generators, energy flow effects,
 * demand curves, stability physics, and user interaction.
 */
(function (global) {
  'use strict';

  const PowerPlant = (global.PowerPlant = global.PowerPlant || {});

  // Safe fallback for older browsers that lack CanvasRenderingContext2D.roundRect
  if (global.CanvasRenderingContext2D && !CanvasRenderingContext2D.prototype.roundRect) {
    CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) {
      const radius = typeof r === 'number' ? r : 0;
      this.moveTo(x + radius, y);
      this.arcTo(x + w, y, x + w, y + h, radius);
      this.arcTo(x + w, y + h, x, y + h, radius);
      this.arcTo(x, y + h, x, y, radius);
      this.arcTo(x, y, x + w, y, radius);
      this.closePath();
      return this;
    };
  }

  class GameEngine {
    constructor() {
      this.canvas = document.getElementById('gameCanvas');
      this.ctx = this.canvas.getContext('2d');

      this.hud = new PowerPlant.HUDController();
      this.hazards = new PowerPlant.HazardManager();
      this.menu = null; // Assigned after instantiation

      this.width = 0;
      this.height = 0;
      this.dpr = Math.min(global.devicePixelRatio || 1, 2);

      // Game State: 'MENU' | 'PLAYING' | 'PAUSED' | 'VICTORY' | 'GAMEOVER'
      this.state = 'MENU';
      this.currentLevelId = 1;
      this.levelConfig = PowerPlant.getLevelConfig(1);

      // Simulation Metrics
      this.score = 0;
      this.stability = 100;
      this.holdProgress = 0;
      this.requiredHoldSeconds = 0;
      this.timeRemaining = 60;
      this.elapsedTime = 0;
      this.demandA = 90;
      this.demandB = 80;
      this.demandShiftTimerA = 0;
      this.demandShiftTimerB = 0;
      this.alertMessage = null;
      this.alertType = null;

      // Interactive Entities
      this.generators = [];
      this.relays = [];
      this.cityBuildings = [];
      this.particles = [];
      this.hoveredControl = null; // { type: 'toggle' | 'inc' | 'dec' | 'route', genId: string }

      this.lastFrameTime = performance.now();
      this.bindCanvasEvents();
      this.resize();
      this.initBackgroundShowcase();
    }

    setMenuController(menu) {
      this.menu = menu;
    }

    bindCanvasEvents() {
      global.addEventListener('resize', () => this.resize());

      this.canvas.addEventListener('mousemove', (e) => {
        if (this.state !== 'PLAYING') {
          this.hoveredControl = null;
          this.canvas.style.cursor = 'default';
          return;
        }
        const pos = this.getPointerPos(e);
        const hit = this.findControlHit(pos.x, pos.y);
        this.hoveredControl = hit ? { type: hit.type, genId: hit.gen.id } : null;
        this.canvas.style.cursor = hit ? 'pointer' : 'default';
      });

      this.canvas.addEventListener('click', (e) => {
        if (this.state !== 'PLAYING') return;
        const pos = this.getPointerPos(e);
        const hit = this.findControlHit(pos.x, pos.y);
        if (!hit) return;

        if (hit.type === 'inc') {
          this.adjustGeneratorOutput(hit.gen, 5);
        } else if (hit.type === 'dec') {
          this.adjustGeneratorOutput(hit.gen, -5);
        } else if (hit.type === 'route') {
          this.cycleGeneratorRoute(hit.gen);
        } else {
          this.toggleGenerator(hit.gen);
        }
      });

      this.canvas.addEventListener(
        'wheel',
        (e) => {
          if (this.state !== 'PLAYING') return;
          const pos = this.getPointerPos(e);
          const hit = this.findControlHit(pos.x, pos.y);
          if (hit) {
            e.preventDefault();
            this.adjustGeneratorOutput(hit.gen, e.deltaY < 0 ? 5 : -5);
          }
        },
        { passive: false }
      );
    }

    getPointerPos(event) {
      const rect = this.canvas.getBoundingClientRect();
      return {
        x: event.clientX - rect.left,
        y: event.clientY - rect.top
      };
    }

    getThrottleButtons(gen) {
      const offset = gen.radius + 18;
      return {
        dec: { x: gen.x - offset, y: gen.y, r: 12 },
        inc: { x: gen.x + offset, y: gen.y, r: 12 },
        route: { x: gen.x - 42, y: gen.y - gen.radius - 26, w: 84, h: 20 }
      };
    }

    findControlHit(px, py) {
      for (const gen of this.generators) {
        const btns = this.getThrottleButtons(gen);
        if (
          !this.levelConfig.dualGrid &&
          px >= btns.route.x &&
          px <= btns.route.x + btns.route.w &&
          py >= btns.route.y &&
          py <= btns.route.y + btns.route.h
        ) {
          return { type: 'route', gen };
        }
        if (Math.hypot(px - btns.dec.x, py - btns.dec.y) <= btns.dec.r + 3) {
          return { type: 'dec', gen };
        }
        if (Math.hypot(px - btns.inc.x, py - btns.inc.y) <= btns.inc.r + 3) {
          return { type: 'inc', gen };
        }
        if (Math.hypot(px - gen.x, py - gen.y) <= gen.radius + 4) {
          return { type: 'toggle', gen };
        }
      }
      return null;
    }

    toggleGenerator(gen) {
      if (gen.active) {
        gen.savedOutput = gen.output > 0 ? gen.output : gen.capacity;
        gen.active = false;
        gen.output = 0;
        this.spawnSparkBurst(gen.x, gen.y, '#00e5ff');
      } else {
        gen.active = true;
        gen.output = gen.savedOutput > 0 ? gen.savedOutput : gen.capacity;
        this.spawnSparkBurst(gen.x, gen.y, '#00ff9d');
      }
      if (!this.levelConfig.dualGrid) {
        this.evaluateLevel1State();
      }
      this.syncHud();
    }

    adjustGeneratorOutput(gen, deltaMW) {
      const next = Math.max(0, Math.min(gen.capacity, gen.output + deltaMW));
      if (next === gen.output) return;
      gen.output = next;
      gen.active = next > 0;
      if (next > 0) {
        gen.savedOutput = next;
      }
      this.spawnSparkBurst(gen.x, gen.y, deltaMW > 0 ? '#00ff9d' : '#00e5ff');
      if (!this.levelConfig.dualGrid) {
        this.evaluateLevel1State();
      }
      this.syncHud();
    }

    cycleGeneratorRoute(gen) {
      if (this.levelConfig.dualGrid) return;
      const order = ['DIRECT', 'NORTH', 'MID', 'SOUTH'];
      const currentIdx = order.indexOf(gen.route || 'DIRECT');
      gen.route = order[(currentIdx + 1) % order.length];
      this.spawnSparkBurst(gen.x, gen.y, '#00e5ff');
      this.evaluateLevel1State();
      this.syncHud();
    }

    resize() {
      this.width = global.innerWidth;
      this.height = global.innerHeight;
      this.dpr = Math.min(global.devicePixelRatio || 1, 2);

      this.canvas.width = Math.floor(this.width * this.dpr);
      this.canvas.height = Math.floor(this.height * this.dpr);
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

      this.repositionEntities();
      this.hazards.resize(this.width, this.height);
    }

    repositionEntities() {
      this.generators.forEach((gen) => {
        gen.x = gen.nx * this.width;
        gen.y = gen.ny * this.height;
      });
      this.relays.forEach((relay) => {
        relay.x = relay.nx * this.width;
        relay.y = relay.ny * this.height;
      });
      this.buildCitySkyline();
    }

    initBackgroundShowcase() {
      // Decorative showcase scene rendered behind the Home Screen
      this.generators = [
        { id: 'DEMO-1', label: 'CORE-01', nx: 0.16, ny: 0.38, capacity: 50, output: 50, savedOutput: 50, grid: 'A', active: true, radius: 32, angle: 0 },
        { id: 'DEMO-2', label: 'CORE-02', nx: 0.16, ny: 0.65, capacity: 50, output: 50, savedOutput: 50, grid: 'A', active: true, radius: 32, angle: 1.2 }
      ];
      this.repositionEntities();
    }

    buildCitySkyline() {
      const baseRightX = this.width * 0.72;
      const spanW = this.width * 0.24;
      const buildingSpecs = [
        { offset: 0.0, w: 0.16, h: 0.28, grid: 'A' },
        { offset: 0.18, w: 0.18, h: 0.38, grid: 'A' },
        { offset: 0.38, w: 0.15, h: 0.24, grid: 'A' },
        { offset: 0.55, w: 0.2, h: 0.42, grid: 'B' },
        { offset: 0.77, w: 0.19, h: 0.31, grid: 'B' }
      ];

      this.cityBuildings = buildingSpecs.map((spec, idx) => ({
        x: baseRightX + spec.offset * spanW,
        w: Math.max(38, spec.w * spanW),
        h: Math.max(110, spec.h * this.height),
        grid: this.levelConfig.dualGrid ? spec.grid : 'A',
        seed: idx + 1
      }));
    }

    startLevel(levelId) {
      this.currentLevelId = levelId;
      this.levelConfig = PowerPlant.getLevelConfig(levelId);
      this.state = 'PLAYING';

      this.score = 0;
      this.stability = this.levelConfig.initialStability;
      this.holdProgress = 0;
      this.requiredHoldSeconds = this.levelConfig.requiredHoldSeconds || 0;
      this.timeRemaining = this.levelConfig.durationSeconds;
      this.demandA = this.levelConfig.grids.A.baseDemand;
      this.demandB = this.levelConfig.dualGrid ? this.levelConfig.grids.B.baseDemand : 0;
      this.demandShiftTimerA =
        this.levelConfig.grids.A.initialShiftDelay || this.levelConfig.grids.A.shiftInterval;
      this.demandShiftTimerB = this.levelConfig.dualGrid ? this.levelConfig.grids.B.shiftInterval : 0;
      this.alertMessage = null;
      this.alertType = null;
      this.particles = [];

      this.relays = (this.levelConfig.relays || []).map((r) => ({
        ...r,
        x: r.nx * this.width,
        y: r.ny * this.height
      }));

      this.generators = this.levelConfig.generators.map((g, i) => ({
        ...g,
        output: g.active ? g.capacity : 0,
        savedOutput: g.capacity,
        route: g.route || 'DIRECT',
        isBlocked: false,
        x: g.nx * this.width,
        y: g.ny * this.height,
        radius: 34,
        angle: i * 0.8
      }));

      this.hazards.loadFromLevel(this.levelConfig, this.width, this.height);
      this.buildCitySkyline();
      if (!this.levelConfig.dualGrid) {
        this.evaluateLevel1State();
      }
      this.hud.show(this.levelConfig);
      this.syncHud();
    }

    pause() {
      if (this.state !== 'PLAYING') return;
      this.state = 'PAUSED';
      if (this.menu) this.menu.showScreen('pause');
    }

    resume() {
      if (this.state !== 'PAUSED') return;
      this.state = 'PLAYING';
      this.lastFrameTime = performance.now();
      if (this.menu) this.menu.hideAllScreens();
    }

    restart() {
      if (this.menu) this.menu.hideAllScreens();
      this.startLevel(this.currentLevelId);
    }

    returnToMenu() {
      this.state = 'MENU';
      this.hud.hide();
      this.relays = [];
      this.hazards.loadFromLevel({ staticObstacles: [], movingHazards: [] }, this.width, this.height);
      this.initBackgroundShowcase();
      if (this.menu) this.menu.showScreen('home');
    }

    getPowerByGrid(gridKey) {
      return this.generators
        .filter((g) => g.active && !g.isBlocked && g.grid === gridKey)
        .reduce((sum, g) => sum + g.output, 0);
    }

    getGeneratorPathPoints(gen) {
      const target = this.getCityTarget(gen.grid);
      if (!this.levelConfig.dualGrid && gen.route && gen.route !== 'DIRECT') {
        const relay = this.relays.find((r) => r.id === gen.route);
        if (relay) {
          return [
            { x: gen.x, y: gen.y },
            { x: relay.x, y: relay.y },
            target
          ];
        }
      }
      return [
        { x: gen.x, y: gen.y },
        target
      ];
    }

    evaluateLevel1State() {
      const blockedNames = [];
      this.generators.forEach((gen) => {
        gen.isBlocked = false;
        if (!gen.active || gen.output <= 0) return;

        const pts = this.getGeneratorPathPoints(gen);
        for (let i = 0; i < pts.length - 1; i++) {
          const hit = this.hazards.lineHitsStaticObstacle(pts[i].x, pts[i].y, pts[i + 1].x, pts[i + 1].y);
          if (hit) {
            gen.isBlocked = true;
            blockedNames.push(gen.label);
            break;
          }
        }
      });

      const powerA = this.getPowerByGrid('A');
      const diff = powerA - this.demandA;
      const tol = this.levelConfig.toleranceMW;
      const isBalanced = blockedNames.length === 0 && Math.abs(diff) <= tol;

      if (!isBalanced) {
        this.holdProgress = 0;
      }

      if (blockedNames.length > 0) {
        this.alertMessage = `BARRIER BLOCKING ${blockedNames[0]} — CLICK ROUTE TO BYPASS!`;
        this.alertType = 'danger';
      } else if (diff < -tol) {
        this.alertMessage = `UNDERPOWER (${diff} MW): Turn ON or increase generators!`;
        this.alertType = 'warn';
      } else if (diff > tol) {
        this.alertMessage = `OVERLOAD (+${diff} MW): Turn OFF or reduce generators!`;
        this.alertType = 'danger';
      } else {
        this.alertMessage = `GRID BALANCED (${powerA} / ${this.demandA} MW) — HOLDING STABILITY`;
        this.alertType = 'ok';
      }

      return { blockedCount: blockedNames.length, powerA, diff };
    }

    spawnSparkBurst(x, y, color) {
      for (let i = 0; i < 14; i++) {
        const angle = (Math.PI * 2 * i) / 14 + Math.random() * 0.3;
        const speed = 50 + Math.random() * 110;
        this.particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          life: 0.45 + Math.random() * 0.25,
          maxLife: 0.7,
          color
        });
      }
    }

    update(dt) {
      this.elapsedTime += dt;

      // Rotate active generator turbines proportionally to their output throttle
      if (this.state !== 'PAUSED') {
        this.generators.forEach((g) => {
          if (g.active && g.output > 0) {
            const loadRatio = g.capacity > 0 ? g.output / g.capacity : 1;
            g.angle += dt * (1.2 + 2.8 * loadRatio);
          }
        });
      }

      // Update spark particles
      this.particles = this.particles.filter((p) => {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.life -= dt;
        return p.life > 0;
      });

      if (this.state !== 'PLAYING') return;

      // Countdown timer
      this.timeRemaining -= dt;
      if (this.timeRemaining <= 0) {
        this.timeRemaining = 0;
        if (!this.levelConfig.dualGrid) {
          this.state = 'GAMEOVER';
          this.syncHud();
          if (this.menu) {
            this.menu.showEndScreen({
              victory: false,
              score: this.score,
              stability: this.stability,
              levelId: this.currentLevelId,
              title: 'SHIFT TIMEOUT',
              message: `Time expired before maintaining balanced power for ${this.requiredHoldSeconds}s.`
            });
          }
          return;
        }
        this.state = 'VICTORY';
        this.syncHud();
        if (this.menu) {
          this.menu.showEndScreen({
            victory: true,
            score: this.score,
            stability: this.stability,
            levelId: this.currentLevelId
          });
        }
        return;
      }

      // Periodic demand shifts
      this.demandShiftTimerA -= dt;
      if (this.demandShiftTimerA <= 0) {
        const cfgA = this.levelConfig.grids.A;
        this.demandA = randomStepDemand(cfgA.minDemand, cfgA.maxDemand, 5, this.demandA);
        this.demandShiftTimerA = cfgA.shiftInterval;
      }

      if (this.levelConfig.dualGrid) {
        this.demandShiftTimerB -= dt;
        if (this.demandShiftTimerB <= 0) {
          const cfgB = this.levelConfig.grids.B;
          this.demandB = randomStepDemand(cfgB.minDemand, cfgB.maxDemand, 5, this.demandB);
          this.demandShiftTimerB = cfgB.shiftInterval;
        }
      }

      // Update hazards
      this.hazards.update(dt, this.width, this.height);

      // Level 1: Static obstacle routing + hold-duration victory + blackout check
      if (!this.levelConfig.dualGrid) {
        const evalResult = this.evaluateLevel1State();
        const tol = this.levelConfig.toleranceMW;
        const imbalance = Math.max(0, Math.abs(evalResult.diff) - tol);

        if (imbalance === 0 && evalResult.blockedCount === 0) {
          this.stability = Math.min(100, this.stability + dt * 4.5);
          this.holdProgress += dt;
          this.score += dt * 55;

          if (this.holdProgress >= this.requiredHoldSeconds) {
            this.holdProgress = this.requiredHoldSeconds;
            this.state = 'VICTORY';
            this.syncHud();
            if (this.menu) {
              this.menu.showEndScreen({
                victory: true,
                score: this.score + this.timeRemaining * 15,
                stability: this.stability,
                levelId: this.currentLevelId,
                title: 'GRID STABILIZED',
                message: `City demand balanced for ${this.requiredHoldSeconds}s with ${Math.ceil(this.timeRemaining)}s remaining!`
              });
            }
            return;
          }
        } else {
          this.holdProgress = 0;
          const drain = (imbalance * 0.35 + evalResult.blockedCount * 6) * dt;
          this.stability = Math.max(0, this.stability - drain);
          this.score += dt * 5;
        }

        if (this.stability <= 0) {
          this.stability = 0;
          this.state = 'GAMEOVER';
          this.syncHud();
          if (this.menu) {
            this.menu.showEndScreen({
              victory: false,
              score: this.score,
              stability: 0,
              levelId: this.currentLevelId,
              title: 'GRID BLACKOUT',
              message: 'Grid stability dropped to 0%. Balance generator MW and route around static barriers!'
            });
          }
          return;
        }

        this.syncHud();
        return;
      }

      // Level 2: Evaluate dual grid balance & moving hazard interference
      const powerA = this.getPowerByGrid('A');
      const diffA = Math.abs(powerA - this.demandA);
      const tol = this.levelConfig.toleranceMW;

      let totalImbalance = Math.max(0, diffA - tol);
      let hazardPenalty = 0;
      let alert = null;

      const powerB = this.getPowerByGrid('B');
      const diffB = Math.abs(powerB - this.demandB);
      totalImbalance += Math.max(0, diffB - tol);

      // Check if moving hazards cross active transmission lines
      const cityBTarget = this.getCityTarget('B');
      const cityATarget = this.getCityTarget('A');
      for (const gen of this.generators) {
        if (!gen.active) continue;
        const target = gen.grid === 'B' ? cityBTarget : cityATarget;
        const hit = this.hazards.lineHitsHazard(gen.x, gen.y, target.x, target.y);
        if (hit) {
          hazardPenalty += 6;
          alert = `SURGE INTERFERENCE NEAR ${gen.label}!`;
        }
      }

      if (!alert && totalImbalance > 0) {
        if (powerA > this.demandA + tol) {
          alert = 'WARNING: GRID OVERLOAD — REDUCE OUTPUT';
        } else {
          alert = 'WARNING: UNDERPOWER — ACTIVATE GENERATORS';
        }
      }
      this.alertMessage = alert;
      this.alertType = alert ? 'danger' : null;

      if (totalImbalance === 0 && hazardPenalty === 0) {
        this.stability = Math.min(100, this.stability + dt * 4.5);
        this.score += dt * 45;
      } else {
        const drain = (totalImbalance * 0.28 + hazardPenalty) * dt;
        this.stability = Math.max(0, this.stability - drain);
        this.score += dt * 8;
      }

      if (this.stability <= 0) {
        this.stability = 0;
        this.state = 'GAMEOVER';
        this.syncHud();
        if (this.menu) {
          this.menu.showEndScreen({
            victory: false,
            score: this.score,
            stability: 0,
            levelId: this.currentLevelId
          });
        }
        return;
      }

      this.syncHud();
    }

    syncHud() {
      this.hud.update({
        score: this.score,
        timeRemaining: this.timeRemaining,
        powerA: this.getPowerByGrid('A'),
        demandA: this.demandA,
        powerB: this.levelConfig.dualGrid ? this.getPowerByGrid('B') : 0,
        demandB: this.demandB,
        dualGrid: this.levelConfig.dualGrid,
        toleranceMW: this.levelConfig.toleranceMW,
        stability: this.stability,
        holdProgress: this.holdProgress,
        requiredHoldSeconds: this.requiredHoldSeconds,
        alertMessage: this.alertMessage,
        alertType: this.alertType
      });
    }

    getCityTarget(gridKey) {
      const matching = this.cityBuildings.filter((b) => b.grid === gridKey);
      const ref = matching[0] || this.cityBuildings[0] || { x: this.width * 0.8, w: 50, h: 160 };
      if (!this.levelConfig.dualGrid && this.state !== 'MENU') {
        return {
          x: ref.x + 12,
          y: this.height * 0.54
        };
      }
      return {
        x: ref.x + ref.w * 0.5,
        y: this.height - ref.h * 0.55
      };
    }

    draw() {
      const ctx = this.ctx;
      ctx.clearRect(0, 0, this.width, this.height);

      this.drawCyberGrid(ctx);
      this.drawCitySkyline(ctx);
      this.drawTransmissionLines(ctx);
      this.hazards.draw(ctx, this.elapsedTime);
      this.drawRelays(ctx);
      this.drawGenerators(ctx);
      this.drawParticles(ctx);

      if (this.state === 'PLAYING') {
        this.drawControlHint(ctx);
      }
    }

    drawCyberGrid(ctx) {
      ctx.save();
      const grad = ctx.createLinearGradient(0, 0, 0, this.height);
      grad.addColorStop(0, '#040914');
      grad.addColorStop(0.65, '#07142b');
      grad.addColorStop(1, '#0a1c3a');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, this.width, this.height);

      // Subtle blueprint grid lines
      const spacing = 48;
      ctx.strokeStyle = 'rgba(0, 229, 255, 0.06)';
      ctx.lineWidth = 1;
      for (let x = 0; x < this.width; x += spacing) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, this.height);
        ctx.stroke();
      }
      for (let y = 0; y < this.height; y += spacing) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(this.width, y);
        ctx.stroke();
      }

      // Ground line
      ctx.strokeStyle = 'rgba(0, 255, 157, 0.25)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, this.height - 22);
      ctx.lineTo(this.width, this.height - 22);
      ctx.stroke();
      ctx.restore();
    }

    drawCitySkyline(ctx) {
      ctx.save();
      const groundY = this.height - 22;

      this.cityBuildings.forEach((b) => {
        const topY = groundY - b.h;
        const isSectorB = b.grid === 'B';
        const accent = isSectorB ? '#00e5ff' : '#00ff9d';

        // Building silhouette
        ctx.fillStyle = '#091730';
        ctx.strokeStyle = isSectorB ? 'rgba(0, 229, 255, 0.45)' : 'rgba(0, 255, 157, 0.4)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.rect(b.x, topY, b.w, b.h);
        ctx.fill();
        ctx.stroke();

        // Animated lit windows
        const cols = Math.max(2, Math.floor((b.w - 14) / 14));
        const rows = Math.max(4, Math.floor((b.h - 20) / 18));
        const winW = 7;
        const winH = 9;

        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const flicker = Math.sin(this.elapsedTime * 2 + b.seed * 3 + r * 1.7 + c * 2.3);
            const lit = flicker > -0.35;
            ctx.fillStyle = lit ? accent : 'rgba(255, 255, 255, 0.06)';
            ctx.globalAlpha = lit ? 0.65 + 0.25 * flicker : 1;
            ctx.fillRect(b.x + 8 + c * 14, topY + 12 + r * 18, winW, winH);
          }
        }
        ctx.globalAlpha = 1;
      });

      // Sector labels above buildings during gameplay
      if (this.state === 'PLAYING' && this.cityBuildings.length > 0) {
        ctx.font = '700 13px Orbitron, sans-serif';
        ctx.textAlign = 'center';
        const targetA = this.getCityTarget('A');
        if (this.levelConfig.dualGrid) {
          ctx.fillStyle = '#00ff9d';
          ctx.fillText(`SECTOR A (${this.demandA} MW)`, targetA.x + 30, Math.max(118, targetA.y - 90));
          const targetB = this.getCityTarget('B');
          ctx.fillStyle = '#00e5ff';
          ctx.fillText(`SECTOR B (${this.demandB} MW)`, targetB.x + 20, Math.max(118, targetB.y - 110));
        } else {
          const supplied = this.getPowerByGrid('A');
          const diff = supplied - this.demandA;
          const isBalanced = Math.abs(diff) <= this.levelConfig.toleranceMW;
          const hubX = this.width * 0.84;
          const hubY = Math.max(130, this.height * 0.34);

          ctx.fillStyle = '#00ff9d';
          ctx.fillText(`CITY DEMAND: ${this.demandA} MW`, hubX, hubY);
          ctx.font = '700 12px Rajdhani, sans-serif';
          ctx.fillStyle = isBalanced ? '#00ff9d' : '#ffb020';
          ctx.fillText(
            `SUPPLY: ${supplied} MW (${isBalanced ? 'BALANCED' : diff > 0 ? `+${diff} MW OVER` : `${diff} MW LOW`})`,
            hubX,
            hubY + 20
          );
          ctx.fillStyle = '#93abc9';
          ctx.fillText(`NEXT SHIFT: ${Math.ceil(this.demandShiftTimerA)}s`, hubX, hubY + 38);

          // City Substation Hub Anchor
          ctx.beginPath();
          ctx.arc(targetA.x, targetA.y, 10, 0, Math.PI * 2);
          ctx.fillStyle = isBalanced ? '#00ff9d' : '#ffb020';
          ctx.shadowColor = isBalanced ? '#00ff9d' : '#ffb020';
          ctx.shadowBlur = 14;
          ctx.fill();
          ctx.shadowBlur = 0;
        }
      }

      ctx.restore();
    }

    drawRelays(ctx) {
      if (this.state === 'MENU' || this.levelConfig.dualGrid || !this.relays.length) return;
      ctx.save();
      this.relays.forEach((relay) => {
        const inUse = this.generators.some((g) => g.active && g.route === relay.id);
        ctx.beginPath();
        ctx.arc(relay.x, relay.y, 12, 0, Math.PI * 2);
        ctx.fillStyle = inUse ? 'rgba(0, 229, 255, 0.25)' : 'rgba(8, 18, 38, 0.85)';
        ctx.strokeStyle = inUse ? '#00e5ff' : 'rgba(147, 171, 201, 0.45)';
        ctx.lineWidth = inUse ? 2.5 : 1.5;
        if (inUse) {
          ctx.shadowColor = '#00e5ff';
          ctx.shadowBlur = 14;
        }
        ctx.fill();
        ctx.stroke();
        ctx.shadowBlur = 0;

        ctx.font = '600 10px Orbitron, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = inUse ? '#00e5ff' : 'rgba(147, 171, 201, 0.75)';
        ctx.fillText(relay.label, relay.x, relay.y - 18);
      });
      ctx.restore();
    }

    drawTransmissionLines(ctx) {
      ctx.save();
      this.generators.forEach((gen) => {
        const pts = this.getGeneratorPathPoints(gen);
        const lineColor = gen.isBlocked ? '#ff3b5c' : gen.grid === 'B' ? '#00e5ff' : '#00ff9d';

        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length; i++) {
          ctx.lineTo(pts[i].x, pts[i].y);
        }

        if (gen.active && gen.output > 0) {
          ctx.strokeStyle = lineColor;
          ctx.lineWidth = gen.isBlocked ? 2.5 : 3;
          ctx.shadowColor = lineColor;
          ctx.shadowBlur = 12;
          if (gen.isBlocked) {
            ctx.setLineDash([8, 6]);
          }
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.shadowBlur = 0;

          if (!gen.isBlocked) {
            // Moving electricity pulses along each segment of the cable
            for (let i = 0; i < pts.length - 1; i++) {
              const p1 = pts[i];
              const p2 = pts[i + 1];
              for (let p = 0; p < 2; p++) {
                const t = (this.elapsedTime * 0.7 + p * 0.5) % 1;
                const px = p1.x + (p2.x - p1.x) * t;
                const py = p1.y + (p2.y - p1.y) * t;
                ctx.fillStyle = '#ffffff';
                ctx.beginPath();
                ctx.arc(px, py, 3.2, 0, Math.PI * 2);
                ctx.fill();
              }
            }
          }
        } else {
          ctx.strokeStyle = 'rgba(147, 171, 201, 0.22)';
          ctx.lineWidth = 1.5;
          ctx.setLineDash([6, 6]);
          ctx.stroke();
          ctx.setLineDash([]);
        }
      });
      ctx.restore();
    }

    drawGenerators(ctx) {
      ctx.save();
      this.generators.forEach((gen) => {
        const hoverType =
          this.hoveredControl && this.hoveredControl.genId === gen.id ? this.hoveredControl.type : null;
        const isCoreHovered = hoverType === 'toggle';
        const accent = gen.grid === 'B' ? '#00e5ff' : '#00ff9d';
        const ringColor = gen.active ? accent : '#566d8e';
        const loadRatio = gen.capacity > 0 ? Math.max(0, Math.min(1, gen.output / gen.capacity)) : 0;

        // Base generator body
        ctx.beginPath();
        ctx.arc(gen.x, gen.y, gen.radius + (isCoreHovered ? 3 : 0), 0, Math.PI * 2);
        ctx.fillStyle = gen.active ? 'rgba(0, 255, 157, 0.10)' : 'rgba(15, 27, 48, 0.82)';
        ctx.strokeStyle = 'rgba(86, 109, 142, 0.45)';
        ctx.lineWidth = 2;
        ctx.fill();
        ctx.stroke();

        // Throttle percentage progress arc
        if (loadRatio > 0) {
          ctx.beginPath();
          ctx.arc(
            gen.x,
            gen.y,
            gen.radius + (isCoreHovered ? 3 : 0),
            -Math.PI / 2,
            -Math.PI / 2 + Math.PI * 2 * loadRatio
          );
          ctx.strokeStyle = ringColor;
          ctx.lineWidth = isCoreHovered ? 4 : 3.2;
          ctx.shadowColor = accent;
          ctx.shadowBlur = 16;
          ctx.stroke();
          ctx.shadowBlur = 0;
        }

        // Spinning turbine blades
        ctx.save();
        ctx.translate(gen.x, gen.y);
        ctx.rotate(gen.angle);
        ctx.strokeStyle = gen.active ? '#ffffff' : '#6c82a3';
        ctx.lineWidth = 2.5;
        for (let b = 0; b < 3; b++) {
          const a = (b * Math.PI * 2) / 3;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(a) * (gen.radius - 10), Math.sin(a) * (gen.radius - 10));
          ctx.stroke();
        }
        ctx.restore();

        // Center hub dot
        ctx.beginPath();
        ctx.arc(gen.x, gen.y, 6, 0, Math.PI * 2);
        ctx.fillStyle = gen.active ? accent : '#4a5f7d';
        ctx.fill();

        // Interactive - / + throttle buttons, route pill (Level 1), & MW readout during gameplay
        if (this.state !== 'MENU') {
          const btns = this.getThrottleButtons(gen);
          this.drawMiniButton(ctx, btns.dec, '-', hoverType === 'dec', accent, gen.output > 0);
          this.drawMiniButton(ctx, btns.inc, '+', hoverType === 'inc', accent, gen.output < gen.capacity);

          if (!this.levelConfig.dualGrid) {
            this.drawRoutePill(ctx, btns.route, gen.route || 'DIRECT', hoverType === 'route', gen.isBlocked);
          }

          ctx.font = '700 12px Orbitron, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillStyle = '#eef6ff';
          ctx.fillText(gen.label, gen.x, gen.y + gen.radius + 18);

          ctx.font = '600 12px Rajdhani, sans-serif';
          ctx.fillStyle = gen.isBlocked ? '#ff3b5c' : gen.active ? accent : '#93abc9';
          ctx.fillText(
            gen.isBlocked
              ? `BLOCKED (0 / ${gen.capacity} MW)`
              : gen.active
                ? `ONLINE: ${gen.output} / ${gen.capacity} MW`
                : `OFFLINE (0 / ${gen.capacity} MW)`,
            gen.x,
            gen.y + gen.radius + 34
          );
        }
      });
      ctx.restore();
    }

    drawRoutePill(ctx, box, routeLabel, isHovered, isBlocked) {
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(box.x, box.y, box.w, box.h, 999);
      ctx.fillStyle = isBlocked
        ? 'rgba(255, 59, 92, 0.28)'
        : isHovered
          ? 'rgba(0, 229, 255, 0.28)'
          : 'rgba(8, 18, 38, 0.92)';
      ctx.strokeStyle = isBlocked ? '#ff3b5c' : isHovered ? '#ffffff' : 'rgba(0, 229, 255, 0.6)';
      ctx.lineWidth = 1.5;
      ctx.fill();
      ctx.stroke();

      ctx.font = '700 10px Orbitron, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = isBlocked ? '#ffd3db' : '#eef6ff';
      ctx.fillText(isBlocked ? '! ROUTE' : `PATH:${routeLabel}`, box.x + box.w / 2, box.y + box.h / 2 + 0.5);
      ctx.restore();
    }

    drawMiniButton(ctx, btn, symbol, isHovered, accent, isEnabled) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(btn.x, btn.y, btn.r, 0, Math.PI * 2);
      ctx.fillStyle = isHovered && isEnabled ? 'rgba(0, 229, 255, 0.28)' : 'rgba(8, 18, 38, 0.9)';
      ctx.strokeStyle = isEnabled ? (isHovered ? '#ffffff' : accent) : 'rgba(147, 171, 201, 0.3)';
      ctx.lineWidth = isHovered && isEnabled ? 2 : 1.5;
      ctx.fill();
      ctx.stroke();

      ctx.font = '700 15px Orbitron, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = isEnabled ? '#eef6ff' : 'rgba(147, 171, 201, 0.4)';
      ctx.fillText(symbol, btn.x, btn.y + 1);
      ctx.restore();
    }

    drawParticles(ctx) {
      ctx.save();
      this.particles.forEach((p) => {
        ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 2.5, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.restore();
    }

    drawControlHint(ctx) {
      ctx.save();
      if (this.levelConfig.dualGrid) {
        ctx.font = '600 14px Rajdhani, sans-serif';
        ctx.fillStyle = 'rgba(147, 171, 201, 0.85)';
        ctx.textAlign = 'left';
        ctx.fillText(
          'TIP: Click a generator core to toggle ON/OFF, or use - / + buttons (or mouse wheel) to tune MW output.',
          24,
          this.height - 34
        );
        ctx.restore();
        return;
      }

      const boxX = 20;
      const boxW = Math.min(540, this.width - 40);
      const boxH = 62;
      const boxY = this.height - boxH - 28;

      ctx.fillStyle = 'rgba(6, 14, 30, 0.84)';
      ctx.strokeStyle = 'rgba(0, 229, 255, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(boxX, boxY, boxW, boxH, 10);
      ctx.fill();
      ctx.stroke();

      ctx.font = '700 11px Orbitron, sans-serif';
      ctx.fillStyle = '#00e5ff';
      ctx.textAlign = 'left';
      ctx.fillText('LEVEL 1 CONTROLS & GOAL', boxX + 14, boxY + 18);

      ctx.font = '600 13px Rajdhani, sans-serif';
      ctx.fillStyle = '#eef6ff';
      ctx.fillText(
        '• Click Core: ON/OFF   • Click - / + (or Scroll): Tune MW   • Click PATH/ROUTE: Bypass Barriers',
        boxX + 14,
        boxY + 37
      );
      ctx.fillStyle = '#00ff9d';
      ctx.fillText(
        `• Goal: Match City Demand (±${this.levelConfig.toleranceMW} MW) & fill Stability Hold (${this.requiredHoldSeconds}s) before timer ends.`,
        boxX + 14,
        boxY + 54
      );
      ctx.restore();
    }

    loop = (now) => {
      const dt = Math.min(0.05, (now - this.lastFrameTime) / 1000);
      this.lastFrameTime = now;

      this.update(dt);
      this.draw();

      global.requestAnimationFrame(this.loop);
    };

    start() {
      this.lastFrameTime = performance.now();
      global.requestAnimationFrame(this.loop);
    }
  }

  function randomStepDemand(min, max, step, previous) {
    const count = Math.floor((max - min) / step);
    let next = min + Math.floor(Math.random() * (count + 1)) * step;
    if (typeof previous === 'number' && count > 2 && Math.abs(next - previous) < 15) {
      next = previous + 20 <= max ? previous + 20 : previous - 20;
    }
    return next;
  }

  // Initialize game when DOM is ready
  global.addEventListener('DOMContentLoaded', () => {
    const engine = new GameEngine();
    const menu = new PowerPlant.MenuController(engine);
    engine.setMenuController(menu);
    engine.start();

    PowerPlant.engine = engine;
  });
})(window);
