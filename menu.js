/**
 * menu.js
 * Handles all menu overlays, level selection, pause/resume, victory/game-over screens,
 * and keyboard shortcuts.
 */
(function (global) {
  'use strict';

  const PowerPlant = (global.PowerPlant = global.PowerPlant || {});

  class MenuController {
    constructor(engine) {
      this.engine = engine;

      // Screen Overlays
      this.homeScreen = document.getElementById('homeScreen');
      this.levelSelectScreen = document.getElementById('levelSelectScreen');
      this.howToPlayModal = document.getElementById('howToPlayModal');
      this.pauseScreen = document.getElementById('pauseScreen');
      this.endScreen = document.getElementById('endScreen');

      // End Screen Dynamic Fields
      this.endBadge = document.getElementById('endBadge');
      this.endTitle = document.getElementById('endTitle');
      this.endMessage = document.getElementById('endMessage');
      this.endScoreValue = document.getElementById('endScoreValue');
      this.endStabilityValue = document.getElementById('endStabilityValue');
      this.btnNextLevel = document.getElementById('btnNextLevel');

      this.bindEvents();
    }

    bindEvents() {
      // Home Screen Buttons
      document.getElementById('btnStartGame').addEventListener('click', () => {
        this.startLevel(1);
      });

      document.getElementById('btnSelectLevel').addEventListener('click', () => {
        this.showScreen('levelSelect');
      });

      document.getElementById('btnHowToPlay').addEventListener('click', () => {
        this.howToPlayModal.classList.remove('hidden');
      });

      // Modal & Level Select Navigation
      document.getElementById('btnCloseHowToPlay').addEventListener('click', () => {
        this.howToPlayModal.classList.add('hidden');
      });

      document.getElementById('btnBackFromLevels').addEventListener('click', () => {
        this.showScreen('home');
      });

      document.getElementById('btnPlayLevel1').addEventListener('click', () => {
        this.startLevel(1);
      });

      document.getElementById('btnPlayLevel2').addEventListener('click', () => {
        this.startLevel(2);
      });

      // HUD Action Buttons
      document.getElementById('btnPause').addEventListener('click', () => {
        this.engine.pause();
      });

      document.getElementById('btnQuickRestart').addEventListener('click', () => {
        this.engine.restart();
      });

      // Pause Screen Buttons
      document.getElementById('btnResume').addEventListener('click', () => {
        this.engine.resume();
      });

      document.getElementById('btnRestartFromPause').addEventListener('click', () => {
        this.engine.restart();
      });

      document.getElementById('btnMainMenuFromPause').addEventListener('click', () => {
        this.engine.returnToMenu();
      });

      // End Screen Buttons
      this.btnNextLevel.addEventListener('click', () => {
        const nextId = this.engine.currentLevelId + 1;
        this.startLevel(nextId <= 2 ? nextId : 1);
      });

      document.getElementById('btnRetryLevel').addEventListener('click', () => {
        this.engine.restart();
      });

      document.getElementById('btnMainMenuFromEnd').addEventListener('click', () => {
        this.engine.returnToMenu();
      });

      // Keyboard Shortcuts (P or Esc to toggle pause / close modal)
      global.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' || event.key.toLowerCase() === 'p') {
          if (!this.howToPlayModal.classList.contains('hidden')) {
            this.howToPlayModal.classList.add('hidden');
            return;
          }
          if (this.engine.state === 'PLAYING') {
            this.engine.pause();
          } else if (this.engine.state === 'PAUSED') {
            this.engine.resume();
          }
        }
      });
    }

    startLevel(levelId) {
      this.hideAllScreens();
      this.engine.startLevel(levelId);
    }

    hideAllScreens() {
      this.homeScreen.classList.add('hidden');
      this.levelSelectScreen.classList.add('hidden');
      this.howToPlayModal.classList.add('hidden');
      this.pauseScreen.classList.add('hidden');
      this.endScreen.classList.add('hidden');
    }

    showScreen(screenName) {
      this.hideAllScreens();
      if (screenName === 'home') {
        this.homeScreen.classList.remove('hidden');
      } else if (screenName === 'levelSelect') {
        this.levelSelectScreen.classList.remove('hidden');
      } else if (screenName === 'pause') {
        this.pauseScreen.classList.remove('hidden');
      } else if (screenName === 'end') {
        this.endScreen.classList.remove('hidden');
      }
    }

    showEndScreen({ victory, score, stability, levelId, title, message }) {
      if (victory) {
        this.endBadge.textContent = 'MISSION COMPLETE';
        this.endTitle.textContent = title || 'GRID STABILIZED';
        this.endMessage.textContent =
          message ||
          (levelId === 1
            ? 'Sector stabilized! You are ready for the Dual Grid Challenge.'
            : 'Outstanding engineering! Both city power sectors remained balanced.');
        this.btnNextLevel.classList.toggle('hidden', levelId >= 2);
      } else {
        this.endBadge.textContent = 'CRITICAL FAILURE';
        this.endTitle.textContent = title || 'GRID BLACKOUT';
        this.endMessage.textContent =
          message ||
          'Grid stability dropped to 0%. Adjust generator output more carefully to match demand.';
        this.btnNextLevel.classList.add('hidden');
      }

      this.endScoreValue.textContent = String(Math.floor(score));
      this.endStabilityValue.textContent = `${Math.max(0, Math.round(stability))}%`;
      this.showScreen('end');
    }
  }

  PowerPlant.MenuController = MenuController;
})(window);
