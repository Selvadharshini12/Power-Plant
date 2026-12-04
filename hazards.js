/**
 * hazards.js
 * Manages static obstacles (Level 1) and moving surge hazards (Level 2)
 * on the HTML5 Canvas.
 */
(function (global) {
  'use strict';

  const PowerPlant = (global.PowerPlant = global.PowerPlant || {});

  class StaticObstacle {
    constructor(config, width, height) {
      this.config = config;
      this.label = config.label || 'OBSTACLE';
      this.resize(width, height);
    }

    resize(width, height) {
      this.x = this.config.nx * width;
      this.y = this.config.ny * height;
      this.w = Math.max(24, this.config.nw * width);
      this.h = Math.max(70, this.config.nh * height);
    }

    draw(ctx, time) {
      const pulse = 0.5 + 0.5 * Math.sin(time * 4);
      ctx.save();

      // Hazard body
      ctx.fillStyle = 'rgba(255, 59, 92, 0.16)';
      ctx.strokeStyle = `rgba(255, 94, 120, ${0.55 + pulse * 0.35})`;
      ctx.lineWidth = 2;
      ctx.shadowColor = '#ff3b5c';
      ctx.shadowBlur = 14;

      ctx.beginPath();
      ctx.roundRect(this.x - this.w / 2, this.y - this.h / 2, this.w, this.h, 8);
      ctx.fill();
      ctx.stroke();

      // Diagonal warning stripes
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(255, 176, 32, 0.38)';
      ctx.lineWidth = 2;
      for (let sy = -this.h / 2 + 12; sy < this.h / 2 - 8; sy += 16) {
        ctx.beginPath();
        ctx.moveTo(this.x - this.w / 2 + 5, this.y + sy);
        ctx.lineTo(this.x + this.w / 2 - 5, this.y + sy - 8);
        ctx.stroke();
      }

      ctx.restore();
    }
  }

  class MovingHazard {
    constructor(config, width, height) {
      this.config = config;
      this.label = config.label || 'SURGE DRONE';
      this.radius = config.radius || 22;
      this.vx = config.vx || 0;
      this.vy = config.vy || 120;
      this.nx = config.nx;
      this.ny = config.ny;
      this.resize(width, height);
    }

    resize(width, height) {
      this.x = this.nx * width;
      this.y = this.ny * height;
      this.minY = (this.config.minY || 0.22) * height;
      this.maxY = (this.config.maxY || 0.88) * height;
    }

    update(dt, width, height) {
      this.x += this.vx * dt;
      this.y += this.vy * dt;

      if (this.y - this.radius < this.minY) {
        this.y = this.minY + this.radius;
        this.vy = Math.abs(this.vy);
      } else if (this.y + this.radius > this.maxY) {
        this.y = this.maxY - this.radius;
        this.vy = -Math.abs(this.vy);
      }

      this.nx = width > 0 ? this.x / width : this.nx;
      this.ny = height > 0 ? this.y / height : this.ny;
    }

    draw(ctx, time) {
      ctx.save();
      const angle = time * 3.5;

      // Outer danger ring
      ctx.strokeStyle = 'rgba(255, 59, 92, 0.75)';
      ctx.lineWidth = 2.5;
      ctx.shadowColor = '#ff3b5c';
      ctx.shadowBlur = 18;
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
      ctx.stroke();

      // Core orb
      ctx.fillStyle = 'rgba(255, 59, 92, 0.35)';
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.radius * 0.6, 0, Math.PI * 2);
      ctx.fill();

      // Rotating electric prongs
      ctx.strokeStyle = '#ffb020';
      ctx.lineWidth = 2;
      for (let i = 0; i < 4; i++) {
        const a = angle + (i * Math.PI) / 2;
        ctx.beginPath();
        ctx.moveTo(this.x + Math.cos(a) * (this.radius * 0.45), this.y + Math.sin(a) * (this.radius * 0.45));
        ctx.lineTo(this.x + Math.cos(a) * (this.radius * 1.15), this.y + Math.sin(a) * (this.radius * 1.15));
        ctx.stroke();
      }

      ctx.restore();
    }
  }

  class HazardManager {
    constructor() {
      this.staticObstacles = [];
      this.movingHazards = [];
    }

    loadFromLevel(levelConfig, width, height) {
      this.staticObstacles = (levelConfig.staticObstacles || []).map(
        (cfg) => new StaticObstacle(cfg, width, height)
      );
      this.movingHazards = (levelConfig.movingHazards || []).map(
        (cfg) => new MovingHazard(cfg, width, height)
      );
    }

    resize(width, height) {
      this.staticObstacles.forEach((obs) => obs.resize(width, height));
      this.movingHazards.forEach((haz) => haz.resize(width, height));
    }

    update(dt, width, height) {
      this.movingHazards.forEach((haz) => haz.update(dt, width, height));
    }

    draw(ctx, time) {
      this.staticObstacles.forEach((obs) => obs.draw(ctx, time));
      this.movingHazards.forEach((haz) => haz.draw(ctx, time));
    }

    /**
     * Checks whether a transmission line segment intersects any moving hazard.
     */
    lineHitsHazard(x1, y1, x2, y2) {
      for (const haz of this.movingHazards) {
        if (pointToSegmentDistance(haz.x, haz.y, x1, y1, x2, y2) <= haz.radius + 4) {
          return haz;
        }
      }
      return null;
    }

    /**
     * Checks whether a transmission line segment intersects any static obstacle rectangle.
     */
    lineHitsStaticObstacle(x1, y1, x2, y2) {
      for (const obs of this.staticObstacles) {
        const left = obs.x - obs.w / 2;
        const top = obs.y - obs.h / 2;
        if (segmentIntersectsRect(x1, y1, x2, y2, left, top, obs.w, obs.h)) {
          return obs;
        }
      }
      return null;
    }
  }

  function segmentIntersectsRect(x1, y1, x2, y2, rx, ry, rw, rh) {
    if (pointInRect(x1, y1, rx, ry, rw, rh) || pointInRect(x2, y2, rx, ry, rw, rh)) {
      return true;
    }
    const right = rx + rw;
    const bottom = ry + rh;
    return (
      segmentsIntersect(x1, y1, x2, y2, rx, ry, right, ry) ||
      segmentsIntersect(x1, y1, x2, y2, right, ry, right, bottom) ||
      segmentsIntersect(x1, y1, x2, y2, right, bottom, rx, bottom) ||
      segmentsIntersect(x1, y1, x2, y2, rx, bottom, rx, ry)
    );
  }

  function pointInRect(px, py, rx, ry, rw, rh) {
    return px >= rx && px <= rx + rw && py >= ry && py <= ry + rh;
  }

  function segmentsIntersect(ax, ay, bx, by, cx, cy, dx, dy) {
    const ccw = (p1x, p1y, p2x, p2y, p3x, p3y) =>
      (p3y - p1y) * (p2x - p1x) > (p2y - p1y) * (p3x - p1x);
    return (
      ccw(ax, ay, cx, cy, dx, dy) !== ccw(bx, by, cx, cy, dx, dy) &&
      ccw(ax, ay, bx, by, cx, cy) !== ccw(ax, ay, bx, by, dx, dy)
    );
  }

  function pointToSegmentDistance(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const lenSq = dx * dx + dy * dy;
    if (lenSq === 0) return Math.hypot(px - x1, py - y1);
    const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
  }

  PowerPlant.HazardManager = HazardManager;
})(window);
