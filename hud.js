/**
 * hud.js
 * Controls the in-game Heads-Up Display (Score, Timer, Power vs Demand, Stability, Alerts).
 */
(function (global) {
  'use strict';

  const PowerPlant = (global.PowerPlant = global.PowerPlant || {});

  class HUDController {
    constructor() {
      this.overlay = document.getElementById('hudOverlay');
      this.levelNameEl = document.getElementById('hudLevelName');
      this.scoreEl = document.getElementById('hudScore');
      this.timerEl = document.getElementById('hudTimer');

      this.gridALabelEl = document.getElementById('hudGridALabel');
      this.gridAValuesEl = document.getElementById('hudGridAValues');
      this.gridABarEl = document.getElementById('hudGridABar');

      this.gridBContainer = document.getElementById('hudGridBContainer');
      this.gridBValuesEl = document.getElementById('hudGridBValues');
      this.gridBBarEl = document.getElementById('hudGridBBar');

      this.stabilityValueEl = document.getElementById('hudStabilityValue');
      this.stabilityBarEl = document.getElementById('hudStabilityBar');

      this.holdContainer = document.getElementById('hudHoldContainer');
      this.holdValueEl = document.getElementById('hudHoldValue');
      this.holdBarEl = document.getElementById('hudHoldBar');

      this.alertBanner = document.getElementById('hudAlertBanner');
      this.alertText = document.getElementById('hudAlertText');
    }

    show(levelConfig) {
      this.overlay.classList.remove('hidden');
      this.levelNameEl.textContent = levelConfig.name;

      if (levelConfig.dualGrid) {
        this.gridALabelEl.textContent = 'SECTOR A / DEMAND';
        this.gridBContainer.classList.remove('hidden');
        this.holdContainer.classList.add('hidden');
      } else {
        this.gridALabelEl.textContent = 'POWER / DEMAND';
        this.gridBContainer.classList.add('hidden');
        this.holdContainer.classList.remove('hidden');
      }

      this.setAlert(null);
    }

    hide() {
      this.overlay.classList.add('hidden');
      this.setAlert(null);
    }

    update(state) {
      this.scoreEl.textContent = String(Math.floor(state.score)).padStart(4, '0');
      this.timerEl.textContent = formatTime(state.timeRemaining);

      // Update Grid A meter with clear balance delta
      const genA = Math.round(state.powerA);
      const demA = Math.round(state.demandA);
      if (state.dualGrid) {
        this.gridAValuesEl.textContent = `${genA} / ${demA} MW`;
      } else {
        const diffA = genA - demA;
        const deltaTag = Math.abs(diffA) <= state.toleranceMW ? 'BALANCED' : diffA > 0 ? `+${diffA} MW` : `${diffA} MW`;
        this.gridAValuesEl.textContent = `${genA} / ${demA} MW (${deltaTag})`;
      }
      this.updateMeterBar(this.gridABarEl, this.gridAValuesEl, genA, demA, state.toleranceMW);

      // Update Grid B meter if dual grid is active
      if (state.dualGrid) {
        const genB = Math.round(state.powerB);
        const demB = Math.round(state.demandB);
        this.gridBValuesEl.textContent = `${genB} / ${demB} MW`;
        this.updateMeterBar(this.gridBBarEl, this.gridBValuesEl, genB, demB, state.toleranceMW);
      } else if (state.requiredHoldSeconds > 0) {
        const hold = Math.min(state.requiredHoldSeconds, state.holdProgress || 0);
        const pct = Math.min(100, (hold / state.requiredHoldSeconds) * 100);
        this.holdValueEl.textContent = `${hold.toFixed(1)} / ${state.requiredHoldSeconds}s`;
        this.holdBarEl.style.width = `${pct}%`;
        this.holdBarEl.className = pct >= 100 ? 'progress-fill fill-green' : 'progress-fill fill-cyan';
      }

      // Update Grid Stability
      const stability = Math.max(0, Math.min(100, Math.round(state.stability)));
      this.stabilityValueEl.textContent = `${stability}%`;
      this.stabilityBarEl.style.width = `${stability}%`;

      this.stabilityBarEl.className = 'progress-fill';
      this.stabilityValueEl.className = 'stat-value';
      if (stability >= 65) {
        this.stabilityBarEl.classList.add('fill-green');
        this.stabilityValueEl.classList.add('neon-green');
      } else if (stability >= 35) {
        this.stabilityBarEl.classList.add('fill-amber');
        this.stabilityValueEl.classList.add('neon-amber');
      } else {
        this.stabilityBarEl.classList.add('fill-red');
        this.stabilityValueEl.classList.add('neon-red');
      }

      this.setAlert(state.alertMessage, state.alertType);
    }

    updateMeterBar(barEl, textEl, generation, demand, tolerance) {
      const ratio = demand > 0 ? Math.min(130, (generation / demand) * 100) : 0;
      barEl.style.width = `${Math.min(100, ratio)}%`;

      const diff = Math.abs(generation - demand);
      barEl.className = 'progress-fill';
      textEl.className = 'stat-value';

      if (diff <= tolerance) {
        barEl.classList.add('fill-green');
        textEl.classList.add('neon-green');
      } else if (diff <= tolerance * 2) {
        barEl.classList.add('fill-amber');
        textEl.classList.add('neon-amber');
      } else {
        barEl.classList.add('fill-red');
        textEl.classList.add('neon-red');
      }
    }

    setAlert(message, type) {
      if (!message) {
        this.alertBanner.classList.add('hidden');
        return;
      }
      this.alertText.textContent = message;
      this.alertBanner.className = 'hud-alert';
      if (type === 'ok') {
        this.alertBanner.classList.add('alert-ok');
      } else if (type === 'warn') {
        this.alertBanner.classList.add('alert-warn');
      }
    }
  }

  function formatTime(seconds) {
    const safe = Math.max(0, Math.ceil(seconds));
    const mins = Math.floor(safe / 60);
    const secs = safe % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  PowerPlant.HUDController = HUDController;
})(window);
