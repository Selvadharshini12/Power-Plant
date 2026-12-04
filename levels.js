/**
 * levels.js
 * Defines level configurations for G0278 – POWER PLANT.
 * Coordinates use normalized values (0.0 to 1.0) so levels scale cleanly to any screen size.
 */
(function (global) {
  'use strict';

  const PowerPlant = (global.PowerPlant = global.PowerPlant || {});

  const LEVELS = {
    1: {
      id: 1,
      name: 'LEVEL 1: GRID STABILIZATION',
      shortTitle: 'Grid Stabilization',
      durationSeconds: 60,
      requiredHoldSeconds: 25,
      dualGrid: false,
      toleranceMW: 10,
      initialStability: 100,
      grids: {
        A: {
          label: 'CITY GRID',
          baseDemand: 90,
          minDemand: 60,
          maxDemand: 140,
          initialShiftDelay: 6,
          shiftInterval: 32
        }
      },
      relays: [
        { id: 'NORTH', label: 'NORTH RELAY', nx: 0.55, ny: 0.19 },
        { id: 'MID', label: 'CENTER RELAY', nx: 0.55, ny: 0.52 },
        { id: 'SOUTH', label: 'SOUTH RELAY', nx: 0.55, ny: 0.84 }
      ],
      generators: [
        { id: 'G1', label: 'SOLAR-01', nx: 0.20, ny: 0.24, capacity: 40, grid: 'A', active: true, route: 'NORTH' },
        { id: 'G2', label: 'HYDRO-02', nx: 0.20, ny: 0.48, capacity: 50, grid: 'A', active: true, route: 'MID' },
        { id: 'G3', label: 'TURBINE-03', nx: 0.20, ny: 0.72, capacity: 45, grid: 'A', active: false, route: 'DIRECT' },
        { id: 'G4', label: 'CORE-04', nx: 0.37, ny: 0.36, capacity: 35, grid: 'A', active: false, route: 'DIRECT' }
      ],
      staticObstacles: [
        { nx: 0.55, ny: 0.36, nw: 0.04, nh: 0.20, label: 'STATIC BARRIER A' },
        { nx: 0.55, ny: 0.67, nw: 0.04, nh: 0.18, label: 'STATIC BARRIER B' }
      ],
      movingHazards: []
    },

    2: {
      id: 2,
      name: 'LEVEL 2: DUAL GRID CHALLENGE',
      shortTitle: 'Dual Grid Challenge',
      durationSeconds: 75,
      dualGrid: true,
      toleranceMW: 15,
      initialStability: 100,
      grids: {
        A: {
          label: 'SECTOR A',
          baseDemand: 85,
          minDemand: 55,
          maxDemand: 130,
          shiftInterval: 7
        },
        B: {
          label: 'SECTOR B',
          baseDemand: 80,
          minDemand: 50,
          maxDemand: 125,
          shiftInterval: 6
        }
      },
      generators: [
        { id: 'G1', label: 'A-SOLAR', nx: 0.18, ny: 0.30, capacity: 45, grid: 'A', active: true },
        { id: 'G2', label: 'A-TURBINE', nx: 0.18, ny: 0.48, capacity: 40, grid: 'A', active: true },
        { id: 'G3', label: 'A-RESERVE', nx: 0.36, ny: 0.39, capacity: 45, grid: 'A', active: false },
        { id: 'G4', label: 'B-HYDRO', nx: 0.18, ny: 0.66, capacity: 40, grid: 'B', active: true },
        { id: 'G5', label: 'B-FUSION', nx: 0.18, ny: 0.84, capacity: 40, grid: 'B', active: true },
        { id: 'G6', label: 'B-RESERVE', nx: 0.36, ny: 0.75, capacity: 45, grid: 'B', active: false }
      ],
      staticObstacles: [
        { nx: 0.52, ny: 0.52, nw: 0.035, nh: 0.14, label: 'CORE DIVIDER' }
      ],
      movingHazards: [
        { nx: 0.46, ny: 0.32, radius: 22, vx: 0, vy: 130, minY: 0.24, maxY: 0.86, label: 'SURGE DRONE 1' },
        { nx: 0.64, ny: 0.78, radius: 24, vx: 0, vy: -155, minY: 0.24, maxY: 0.86, label: 'SURGE DRONE 2' }
      ]
    }
  };

  function getLevelConfig(levelId) {
    return LEVELS[levelId] || LEVELS[1];
  }

  PowerPlant.LEVELS = LEVELS;
  PowerPlant.getLevelConfig = getLevelConfig;
})(window);
