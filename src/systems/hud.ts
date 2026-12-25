import {
  AVATAR_VARIANTS,
  AvatarVariantId,
  CHEF_HATS,
  ChefHatId,
  CustomPlateConfig,
  DEFAULT_CUSTOM_PLATE,
  DEFAULT_UNLOCKED_PLATE_PATTERNS,
  DailyChallengeConfig,
  DailyLeaderboardEntry,
  GameScreen,
  GhostModeId,
  LeaderboardEntry,
  MilestoneType,
  PLATE_COLOR_SWATCHES,
  PLATE_FINISHES,
  PLATE_PATTERNS,
  PLATE_PRESETS,
  PlatePatternId,
  PhotoAnglePreset,
  ProgressionPhase,
  SkyTheme,
  TRAY_DESIGNS,
  TrayDesignId,
  UnlockNotification,
  VrSpectatorVantage,
} from '../types';
import { renderPlatePatternCanvas } from './plateDesigner';
import { formatLocaleInt, getUiStrings } from './i18n';

export interface HudCallbacks {
  onStart: () => void;
  onRetry: () => void;
  onReturnTitle: () => void;
  onReviveWithAd: () => void;
  onDoubleScoreWithAd: () => void;
  onSelectVariant: (id: AvatarVariantId) => void;
  onSelectHat: (id: ChefHatId) => void;
  onSelectTray: (id: TrayDesignId) => void;
  onUpdateCustomPlate: (config: CustomPlateConfig) => void;
  onPlateDesignerToggle?: (open: boolean) => void;
  onToggleStorm: () => void;
  onToggleUnicycle: () => void;
  onToggleNight: () => void;
  onToggleCoop: () => void;
  onToggleDaily: () => void;
  onCycleGhostMode: () => void;
  onOpenDailyLeaderboard: () => void;
  onToggleMute: () => void;
  onJumpPress: () => void;
  onSpinPress: () => void;
  onPedalPress: () => void;
  onPedalHoldEnd: () => void;
  onOneFootHoldStart: () => void;
  onOneFootHoldEnd: () => void;
  onContinueCheckpoint: () => void;
  onOpenPauseMenu: () => void;
  onResumeFromPause: () => void;
  onPauseOpenPlateDesigner: () => void;
  onEnterPhotoMode: () => void;
  onExitPhotoMode: () => void;
  onSnapPhoto: () => void;
  onSelectPhotoPreset: (preset: PhotoAnglePreset) => void;
  onPhotoHeightChange: (height: number) => void;
  onPhotoZoomChange: (distance: number) => void;
  onEnterVrSpectator: () => void;
  onExitVrSpectator: () => void;
  onSelectVrVantage: (vantage: VrSpectatorVantage) => void;
  onToggleVrAutoBalance: () => void;
  onToggleVrGyro: () => void;
  onRequestWebXr: () => void;
  onRecenterVrLook: () => void;
  onTriggerVrShow: () => void;
}

type CustomizerTab = 'outfit' | 'hat' | 'tray';

const PHASE_LABELS: Record<ProgressionPhase, string> = {
  sunset: 'Golden Sunset',
  crosswind: 'Crosswind Avenue',
  rain: 'Slippery Rain',
  storm: 'Stormy Gale',
  unicycle: 'Unicycle Acrobatics',
};

export class HudSystem {
  private readonly hudBar = document.getElementById('hud-bar')!;
  private readonly titleScreen = document.getElementById('title-screen')!;
  private readonly gameoverScreen = document.getElementById('gameover-screen')!;
  private readonly bottomHud = document.getElementById('bottom-hud')!;
  private readonly hintLeft = document.getElementById('hint-left')!;
  private readonly hintRight = document.getElementById('hint-right')!;
  private readonly jumpBtn = document.getElementById('jump-btn')!;
  private readonly spinBtn = document.getElementById('spin-btn')!;
  private readonly pedalBtn = document.getElementById('pedal-btn')!;
  private readonly unicyclePedalPrompt = document.getElementById('unicycle-pedal-prompt')!;
  private readonly unicyclePedalText = document.getElementById('unicycle-pedal-text')!;
  private readonly pedalMeterFill = document.getElementById('pedal-meter-fill')!;
  private readonly onefootBtn = document.getElementById('onefoot-btn')!;
  private readonly scorePopups = document.getElementById('score-popups')!;
  private readonly lightningOverlay = document.getElementById('lightning-overlay')!;
  private readonly slowMoOverlay = document.getElementById('slowmo-overlay')!;
  private readonly ghostIndicator = document.getElementById('ghost-indicator')!;
  private readonly ghostIndicatorLabel = document.getElementById('ghost-indicator-label')!;
  private readonly ghostToggleBtn = document.getElementById('toggle-ghost-btn')!;

  private readonly trickComboIndicator = document.getElementById('trick-combo-indicator')!;
  private readonly trickComboLabel = document.getElementById('trick-combo-label')!;
  private readonly trickComboBarFill = document.getElementById('trick-combo-bar-fill')!;

  private readonly coopSplitOverlay = document.getElementById('coop-split-overlay')!;
  private readonly coopP1Arrow = document.getElementById('coop-p1-arrow')!;
  private readonly coopP2Arrow = document.getElementById('coop-p2-arrow')!;
  private readonly coopP1Keys = document.getElementById('coop-p1-keys')!;
  private readonly coopP2Keys = document.getElementById('coop-p2-keys')!;

  private readonly dailyCard = document.getElementById('daily-card')!;
  private readonly dailyDatePill = document.getElementById('daily-date-pill')!;
  private readonly dailyCardName = document.getElementById('daily-card-name')!;
  private readonly dailyModsRow = document.getElementById('daily-mods-row')!;
  private readonly dailyLbOpenBtn = document.getElementById('daily-lb-open-btn')!;
  private readonly dailyHudStrip = document.getElementById('daily-hud-strip')!;
  private readonly dailyLbModal = document.getElementById('daily-lb-modal')!;
  private readonly dailyLbTitle = document.getElementById('daily-lb-title')!;
  private readonly dailyLbSubtitle = document.getElementById('daily-lb-subtitle')!;
  private readonly dailyLbList = document.getElementById('daily-lb-list')!;
  private readonly dailyLbCloseBtn = document.getElementById('daily-lb-close-btn')!;

  // Pause Menu elements
  private readonly pauseBtn = document.getElementById('pause-btn')!;
  private readonly pauseMenuModal = document.getElementById('pause-menu-modal')!;
  private readonly pauseMenuSub = document.getElementById('pause-menu-sub')!;
  private readonly pauseResumeBtn = document.getElementById('pause-resume-btn')!;
  private readonly pausePlateDesignerBtn = document.getElementById('pause-plate-designer-btn')!;
  private readonly pausePlateSwatch = document.getElementById('pause-plate-swatch')!;
  private readonly pausePhotoBtn = document.getElementById('pause-photo-btn')!;
  private readonly pauseRestartBtn = document.getElementById('pause-restart-btn')!;
  private readonly pauseTitleBtn = document.getElementById('pause-title-btn')!;

  // Custom Plate Designer Modal elements
  private readonly openPlateDesignerBtn = document.getElementById('open-plate-designer-btn')!;
  private readonly titlePlateCta = document.getElementById('title-plate-cta');
  private readonly titlePlateCtaSwatch = document.getElementById('title-plate-cta-swatch');
  private readonly hudPlateDesignerBtn = document.getElementById('hud-plate-designer-btn');
  private readonly gameoverPlateDesignerBtn = document.getElementById('gameover-plate-designer-btn');
  private readonly plateDesignerSwatch = document.getElementById('plate-designer-swatch')!;
  private readonly plateDesignerModal = document.getElementById('plate-designer-modal')!;
  private readonly plateDesignerCloseBtn = document.getElementById('plate-designer-close-btn')!;
  private readonly plateDesignerDoneBtn = document.getElementById('plate-designer-done-btn')!;
  private readonly plateDesignerRandomBtn = document.getElementById('plate-designer-random-btn')!;
  private readonly platePreviewCanvas = document.getElementById('plate-preview-canvas') as HTMLCanvasElement;
  private readonly platePresetsGrid = document.getElementById('plate-presets-grid')!;
  private readonly plateFinishRow = document.getElementById('plate-finish-row')!;
  private readonly platePatternGrid = document.getElementById('plate-pattern-grid')!;
  private readonly platePrimarySwatches = document.getElementById('plate-primary-swatches')!;
  private readonly plateAccentSwatches = document.getElementById('plate-accent-swatches')!;
  private readonly platePrimaryInput = document.getElementById('plate-primary-input') as HTMLInputElement;
  private readonly plateAccentInput = document.getElementById('plate-accent-input') as HTMLInputElement;

  private readonly windEdgeLeft = document.getElementById('wind-edge-left')!;
  private readonly windEdgeRight = document.getElementById('wind-edge-right')!;
  private readonly windEdgeLeftTag = document.getElementById('wind-edge-left-tag')!;
  private readonly windEdgeRightTag = document.getElementById('wind-edge-right-tag')!;

  private readonly goldenIndicator = document.getElementById('golden-indicator')!;
  private readonly goldenLabel = document.getElementById('golden-label')!;
  private readonly goldenBarFill = document.getElementById('golden-bar-fill')!;

  private readonly photoBtn = document.getElementById('photo-btn')!;
  private readonly photoDragLayer = document.getElementById('photo-drag-layer')!;
  private readonly photoOverlay = document.getElementById('photo-mode-overlay')!;
  private readonly photoHint = document.getElementById('photo-hint')!;
  private readonly photoSnapBtn = document.getElementById('photo-snap-btn')!;
  private readonly photoResumeBtn = document.getElementById('photo-resume-btn')!;
  private readonly photoHeightSlider = document.getElementById('photo-height-slider') as HTMLInputElement;
  private readonly photoZoomSlider = document.getElementById('photo-zoom-slider') as HTMLInputElement;
  private readonly photoFlash = document.getElementById('photo-flash')!;
  private readonly photoPresetBtns = Array.from(
    document.querySelectorAll<HTMLButtonElement>('[data-photo-preset]')
  );

  // VR Spectator Mode UI elements
  private readonly titleVrBtn = document.getElementById('title-vr-btn')!;
  private readonly vrBtn = document.getElementById('vr-btn')!;
  private readonly vrDragLayer = document.getElementById('vr-drag-layer')!;
  private readonly vrOverlay = document.getElementById('vr-spectator-overlay')!;
  private readonly vrModeBadge = document.getElementById('vr-mode-badge')!;
  private readonly vrHint = document.getElementById('vr-hint')!;
  private readonly vrStatsPill = document.getElementById('vr-stats-pill')!;
  private readonly vrAutoBalanceBtn = document.getElementById('vr-autobalance-btn')!;
  private readonly vrGyroBtn = document.getElementById('vr-gyro-btn')!;
  private readonly vrXrBtn = document.getElementById('vr-xr-btn')!;
  private readonly vrFireworksBtn = document.getElementById('vr-fireworks-btn')!;
  private readonly vrRecenterBtn = document.getElementById('vr-recenter-btn')!;
  private readonly vrExitBtn = document.getElementById('vr-exit-btn')!;
  private readonly vrVantageBtns = Array.from(
    document.querySelectorAll<HTMLButtonElement>('[data-vr-vantage]')
  );

  private readonly hudLevel = document.getElementById('hud-level')!;
  private readonly hudDistance = document.getElementById('hud-distance')!;
  private readonly hudPhase = document.getElementById('hud-phase')!;
  private readonly levelProgressFill = document.getElementById('level-progress-fill')!;
  private readonly hudPlates = document.getElementById('hud-plates')!;
  private readonly hudScore = document.getElementById('hud-score')!;
  private readonly balanceNeedle = document.getElementById('balance-needle')!;
  private readonly windIndicator = document.getElementById('wind-indicator')!;
  private readonly windArrow = document.getElementById('wind-arrow')!;
  private readonly windLabel = document.getElementById('wind-label')!;
  private readonly railIndicator = document.getElementById('rail-indicator')!;
  private readonly calloutBanner = document.getElementById('callout-banner')!;
  private readonly muteBtn = document.getElementById('mute-btn')!;

  private readonly avatarPickerWrap = document.getElementById('avatar-picker-wrap')!;
  private readonly avatarPicker = document.getElementById('avatar-picker')!;
  private readonly tabOutfitBtn = document.getElementById('tab-outfit-btn')!;
  private readonly tabHatBtn = document.getElementById('tab-hat-btn')!;
  private readonly tabTrayBtn = document.getElementById('tab-tray-btn')!;

  private readonly unlockToast = document.getElementById('unlock-toast')!;
  private readonly unlockToastSwatch = document.getElementById('unlock-toast-swatch')!;
  private readonly unlockToastKicker = document.getElementById('unlock-toast-kicker')!;
  private readonly unlockToastName = document.getElementById('unlock-toast-name')!;
  private readonly unlockToastSub = document.getElementById('unlock-toast-sub')!;

  private readonly checkpointBanner = document.getElementById('checkpoint-banner')!;
  private readonly cpSub = document.getElementById('cp-sub')!;
  private readonly cpTimerFill = document.getElementById('cp-timer-fill')!;
  private readonly cpContinueBtn = document.getElementById('cp-continue-btn')!;

  private readonly stormToggleBtn = document.getElementById('toggle-storm-btn')!;
  private readonly unicycleToggleBtn = document.getElementById('toggle-unicycle-btn')!;
  private readonly nightToggleBtn = document.getElementById('toggle-night-btn')!;
  private readonly coopToggleBtn = document.getElementById('toggle-coop-btn')!;
  private readonly dailyToggleBtn = document.getElementById('toggle-daily-btn')!;
  private readonly startBtn = document.getElementById('start-btn')!;
  private readonly retryBtn = document.getElementById('retry-btn')!;
  private readonly titleBtn = document.getElementById('title-btn')!;
  private readonly reviveAdBtn = document.getElementById('revive-ad-btn') as HTMLButtonElement;
  private readonly doubleScoreAdBtn = document.getElementById('double-score-ad-btn') as HTMLButtonElement;
  private readonly goAdStatus = document.getElementById('go-ad-status')!;
  private readonly goScorePill = document.getElementById('go-score-pill')!;
  private readonly pauseMenuTitleEl = document.querySelector('.pause-menu-title') as HTMLElement | null;
  private readonly controlsCaption = document.querySelector('.controls-caption') as HTMLElement | null;

  private readonly gameoverTitle = document.getElementById('gameover-title')!;
  private readonly goLbHeading = document.getElementById('go-lb-heading')!;
  private readonly goLevel = document.getElementById('go-level')!;
  private readonly goDistance = document.getElementById('go-distance')!;
  private readonly goPlates = document.getElementById('go-plates')!;
  private readonly goSaves = document.getElementById('go-saves')!;
  private readonly goBestLabel = document.getElementById('go-best-label')!;
  private readonly goUnlocks = document.getElementById('go-unlocks')!;
  private readonly goUnlocksList = document.getElementById('go-unlocks-list')!;
  private readonly lbList = document.getElementById('lb-list')!;

  private calloutTimeout: number | null = null;
  private toastTimeout: number | null = null;
  private activeTab: CustomizerTab = 'outfit';
  private selectedVariant: AvatarVariantId = 'classic';
  private selectedHat: ChefHatId = 'classic_toque';
  private selectedTray: TrayDesignId = 'porcelain_classic';
  private customPlate: CustomPlateConfig = { ...DEFAULT_CUSTOM_PLATE };
  private unlockedVariants = new Set<AvatarVariantId>(['classic', 'bistro']);
  private unlockedHats = new Set<ChefHatId>(['classic_toque']);
  private unlockedTrays = new Set<TrayDesignId>(['porcelain_classic']);
  private unlockedPlatePatterns = new Set<PlatePatternId>(DEFAULT_UNLOCKED_PLATE_PATTERNS);
  private progressStats = {
    bestMeters: 0,
    bestScore: 0,
    bestFlipCombo: 0,
    bestTrickStreak: 0,
    totalTrickGatesCleared: 0,
    dailyChallengesCompleted: 0,
  };
  private lastAirborne = false;
  private isTouch = false;

  constructor(private readonly cb: HudCallbacks) {
    this.isTouch = Boolean(window.matchMedia?.('(pointer: coarse)').matches);
    this.applyDeviceCopy();
    this.renderCustomizerPicker();
    this.initPlateDesignerUi();

    this.tabOutfitBtn.addEventListener('click', () => this.setCustomizerTab('outfit'));
    this.tabHatBtn.addEventListener('click', () => this.setCustomizerTab('hat'));
    this.tabTrayBtn.addEventListener('click', () => this.setCustomizerTab('tray'));

    const openPlateDesigner = (e: Event) => {
      e.stopPropagation();
      this.setPlateDesignerVisible(true);
    };
    this.openPlateDesignerBtn.addEventListener('click', openPlateDesigner);
    this.titlePlateCta?.addEventListener('click', openPlateDesigner);
    this.hudPlateDesignerBtn?.addEventListener('click', openPlateDesigner);
    this.gameoverPlateDesignerBtn?.addEventListener('click', openPlateDesigner);
    this.plateDesignerCloseBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.setPlateDesignerVisible(false);
    });
    this.plateDesignerDoneBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.setPlateDesignerVisible(false);
    });
    this.plateDesignerModal.addEventListener('click', (e) => {
      if (e.target === this.plateDesignerModal) {
        this.setPlateDesignerVisible(false);
      }
    });
    this.plateDesignerRandomBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const availablePatterns = PLATE_PATTERNS.filter((p) => this.unlockedPlatePatterns.has(p.id));
      const pool = availablePatterns.length > 0 ? availablePatterns : PLATE_PATTERNS;
      const pat = pool[Math.floor(Math.random() * pool.length)].id;
      const fin = PLATE_FINISHES[Math.floor(Math.random() * PLATE_FINISHES.length)].id;
      const c1 = PLATE_COLOR_SWATCHES[Math.floor(Math.random() * PLATE_COLOR_SWATCHES.length)].hex;
      let c2 = PLATE_COLOR_SWATCHES[Math.floor(Math.random() * PLATE_COLOR_SWATCHES.length)].hex;
      if (c2 === c1) c2 = '#ffd166';
      this.applyPlateConfigFromUi({ pattern: pat, finish: fin, primaryColor: c1, accentColor: c2 });
    });

    this.startBtn.addEventListener('click', () => this.cb.onStart());
    this.retryBtn.addEventListener('click', () => this.cb.onRetry());
    this.titleBtn.addEventListener('click', () => this.cb.onReturnTitle());
    this.reviveAdBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.cb.onReviveWithAd();
    });
    this.doubleScoreAdBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.cb.onDoubleScoreWithAd();
    });
    this.stormToggleBtn.addEventListener('click', () => this.cb.onToggleStorm());
    this.unicycleToggleBtn.addEventListener('click', () => this.cb.onToggleUnicycle());
    this.nightToggleBtn.addEventListener('click', () => this.cb.onToggleNight());
    this.coopToggleBtn.addEventListener('click', () => this.cb.onToggleCoop());
    this.dailyToggleBtn.addEventListener('click', () => this.cb.onToggleDaily());
    this.ghostToggleBtn.addEventListener('click', () => this.cb.onCycleGhostMode());
    this.dailyLbOpenBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.cb.onOpenDailyLeaderboard();
    });
    this.dailyLbCloseBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.setDailyLeaderboardVisible(false);
    });
    this.dailyLbModal.addEventListener('click', (e) => {
      if (e.target === this.dailyLbModal) {
        this.setDailyLeaderboardVisible(false);
      }
    });
    this.muteBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.cb.onToggleMute();
    });
    this.photoBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.cb.onEnterPhotoMode();
    });
    this.photoResumeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.cb.onExitPhotoMode();
    });
    this.photoSnapBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.cb.onSnapPhoto();
    });
    for (const btn of this.photoPresetBtns) {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const preset = btn.dataset.photoPreset as PhotoAnglePreset | undefined;
        if (preset) {
          this.setActivePhotoPreset(preset);
          this.cb.onSelectPhotoPreset(preset);
        }
      });
    }
    this.photoHeightSlider.addEventListener('input', () => {
      this.cb.onPhotoHeightChange(parseFloat(this.photoHeightSlider.value));
    });
    this.photoZoomSlider.addEventListener('input', () => {
      this.cb.onPhotoZoomChange(parseFloat(this.photoZoomSlider.value));
    });

    // VR Spectator Mode listeners
    this.titleVrBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.cb.onEnterVrSpectator();
    });
    this.vrBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.cb.onEnterVrSpectator();
    });
    this.vrExitBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.cb.onExitVrSpectator();
    });
    this.vrAutoBalanceBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.cb.onToggleVrAutoBalance();
    });
    this.vrGyroBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.cb.onToggleVrGyro();
    });
    this.vrXrBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.cb.onRequestWebXr();
    });
    this.vrRecenterBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.cb.onRecenterVrLook();
    });
    this.vrFireworksBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.cb.onTriggerVrShow();
    });
    for (const btn of this.vrVantageBtns) {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const vantage = btn.dataset.vrVantage as VrSpectatorVantage | undefined;
        if (vantage) {
          this.setVrVantage(vantage);
          this.cb.onSelectVrVantage(vantage);
        }
      });
    }

    this.jumpBtn.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      e.preventDefault();
      this.cb.onJumpPress();
    });

    this.spinBtn.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      e.preventDefault();
      this.cb.onSpinPress();
    });

    const endPedal = (e: PointerEvent) => {
      e.stopPropagation();
      this.pedalBtn.classList.remove('pumping');
      this.cb.onPedalHoldEnd();
    };
    this.pedalBtn.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      e.preventDefault();
      try {
        this.pedalBtn.setPointerCapture(e.pointerId);
      } catch {
        // Ignore
      }
      this.pedalBtn.classList.add('pumping');
      this.cb.onPedalPress();
    });
    this.pedalBtn.addEventListener('pointerup', endPedal);
    this.pedalBtn.addEventListener('pointercancel', endPedal);
    this.pedalBtn.addEventListener('lostpointercapture', () => {
      this.pedalBtn.classList.remove('pumping');
      this.cb.onPedalHoldEnd();
    });

    this.pauseBtn.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      e.preventDefault();
      this.cb.onOpenPauseMenu();
    });
    this.pauseBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (e.detail === 0) {
        this.cb.onOpenPauseMenu();
      }
    });
    this.pauseResumeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.cb.onResumeFromPause();
    });
    this.pausePlateDesignerBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.cb.onPauseOpenPlateDesigner();
    });
    this.pausePhotoBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.setPauseMenuVisible(false);
      this.cb.onEnterPhotoMode();
    });
    this.pauseRestartBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.setPauseMenuVisible(false);
      this.cb.onRetry();
    });
    this.pauseTitleBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.setPauseMenuVisible(false);
      this.cb.onReturnTitle();
    });
    this.pauseMenuModal.addEventListener('click', (e) => {
      if (e.target === this.pauseMenuModal) {
        this.cb.onResumeFromPause();
      }
    });

    const endOneFoot = (e: PointerEvent) => {
      e.stopPropagation();
      this.cb.onOneFootHoldEnd();
    };
    this.onefootBtn.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      e.preventDefault();
      try {
        this.onefootBtn.setPointerCapture(e.pointerId);
      } catch {
        // Ignore
      }
      this.cb.onOneFootHoldStart();
    });
    this.onefootBtn.addEventListener('pointerup', endOneFoot);
    this.onefootBtn.addEventListener('pointercancel', endOneFoot);
    this.onefootBtn.addEventListener('lostpointercapture', () => this.cb.onOneFootHoldEnd());
    this.cpContinueBtn.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      e.preventDefault();
      this.cb.onContinueCheckpoint();
    });
  }

  private applyDeviceCopy(): void {
    if (this.isTouch) {
      this.hintLeft.textContent = '◀ HOLD LEFT';
      this.hintRight.textContent = 'HOLD RIGHT ▶';
      this.coopP1Keys.textContent = 'LEFT HALF';
      this.coopP2Keys.textContent = 'RIGHT HALF';
      if (this.controlsCaption) {
        this.controlsCaption.textContent = 'Hold Left / Right to Balance • Tap JUMP to Flip • Hold 1-FOOT for Combos!';
      }
      this.photoHint.textContent = 'Drag to Orbit • Pinch to Zoom';
      this.vrHint.textContent = 'Drag to Look 360° • Pinch to Zoom';
    }
  }

  private setCustomizerTab(tab: CustomizerTab): void {
    this.activeTab = tab;
    this.tabOutfitBtn.classList.toggle('active', tab === 'outfit');
    this.tabHatBtn.classList.toggle('active', tab === 'hat');
    this.tabTrayBtn.classList.toggle('active', tab === 'tray');
    this.renderCustomizerPicker();
  }

  public setCustomizationState(params: {
    variant: AvatarVariantId;
    hat: ChefHatId;
    tray: TrayDesignId;
    unlockedVariants: AvatarVariantId[];
    unlockedHats: ChefHatId[];
    unlockedTrays: TrayDesignId[];
    unlockedPlatePatterns?: PlatePatternId[];
    bestMeters?: number;
    bestScore?: number;
    bestFlipCombo?: number;
    bestTrickStreak?: number;
    totalTrickGatesCleared?: number;
    dailyChallengesCompleted?: number;
  }): void {
    this.selectedVariant = params.variant;
    this.selectedHat = params.hat;
    this.selectedTray = params.tray;
    this.unlockedVariants = new Set(params.unlockedVariants);
    this.unlockedHats = new Set(params.unlockedHats);
    this.unlockedTrays = new Set(params.unlockedTrays);
    if (params.unlockedPlatePatterns) {
      this.unlockedPlatePatterns = new Set(params.unlockedPlatePatterns);
    }
    if (params.bestMeters !== undefined) this.progressStats.bestMeters = params.bestMeters;
    if (params.bestScore !== undefined) this.progressStats.bestScore = params.bestScore;
    if (params.bestFlipCombo !== undefined) this.progressStats.bestFlipCombo = params.bestFlipCombo;
    if (params.bestTrickStreak !== undefined) this.progressStats.bestTrickStreak = params.bestTrickStreak;
    if (params.totalTrickGatesCleared !== undefined) {
      this.progressStats.totalTrickGatesCleared = params.totalTrickGatesCleared;
    }
    if (params.dailyChallengesCompleted !== undefined) {
      this.progressStats.dailyChallengesCompleted = params.dailyChallengesCompleted;
    }

    this.tabOutfitBtn.textContent = `👕 Costumes (${this.unlockedVariants.size}/${AVATAR_VARIANTS.length})`;
    this.tabHatBtn.textContent = `🎩 Hats (${this.unlockedHats.size}/${CHEF_HATS.length})`;
    this.tabTrayBtn.textContent = `🍽 Trays (${this.unlockedTrays.size}/${TRAY_DESIGNS.length})`;
    this.renderCustomizerPicker();
    this.syncPlateDesignerUi();
  }

  private formatProgressText(type: MilestoneType, target: number, fallback: string): string {
    if (type === 'distance') {
      return `${Math.min(target, Math.floor(this.progressStats.bestMeters))}/${target}m`;
    }
    if (type === 'score') {
      return `${Math.min(target, Math.floor(this.progressStats.bestScore))}/${target} pts`;
    }
    if (type === 'flip_combo') {
      return `${Math.min(target, this.progressStats.bestFlipCombo)}/${target}x Flip`;
    }
    if (type === 'trick_streak') {
      return `${Math.min(target, this.progressStats.bestTrickStreak)}/${target}x Streak`;
    }
    if (type === 'daily_complete') {
      return `Daily (${Math.min(target, this.progressStats.dailyChallengesCompleted)}/${target})`;
    }
    return fallback;
  }

  public setSelectedVariant(id: AvatarVariantId): void {
    this.selectedVariant = id;
    if (this.activeTab === 'outfit') {
      this.renderCustomizerPicker();
    }
  }

  private renderCustomizerPicker(): void {
    this.avatarPicker.innerHTML = '';

    if (this.activeTab === 'outfit') {
      for (const v of AVATAR_VARIANTS) {
        const unlocked = this.unlockedVariants.has(v.id);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `variant-btn${v.id === this.selectedVariant ? ' selected' : ''}${unlocked ? '' : ' locked'}`;
        btn.dataset.variant = v.id;
        const progress = this.formatProgressText(v.milestoneType, v.milestoneValue, v.unlockLabel);
        btn.innerHTML = unlocked
          ? `<span class="swatch-dot" style="background:${v.swatchHex}"></span><span>${v.name}</span>`
          : `<span class="swatch-dot" style="background:${v.swatchHex}"></span><span>${v.name}</span><span class="lock-badge">🔒 ${progress}</span>`;
        btn.addEventListener('click', () => {
          if (unlocked) {
            this.cb.onSelectVariant(v.id);
          } else {
            this.showToast({
              kicker: 'LOCKED CHEF COSTUME',
              name: v.name,
              sub: `Goal: ${v.unlockLabel} (${progress})`,
              swatchHex: v.swatchHex,
              durationMs: 2400,
            });
          }
        });
        this.avatarPicker.appendChild(btn);
      }
      return;
    }

    if (this.activeTab === 'hat') {
      for (const h of CHEF_HATS) {
        const unlocked = this.unlockedHats.has(h.id);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `variant-btn${h.id === this.selectedHat ? ' selected' : ''}${unlocked ? '' : ' locked'}`;
        btn.dataset.hat = h.id;
        const progress = this.formatProgressText(h.milestoneType, h.milestoneValue, h.unlockLabel);
        btn.innerHTML = unlocked
          ? `<span class="swatch-dot" style="background:${h.swatchHex}"></span><span>${h.name}</span>`
          : `<span class="swatch-dot" style="background:${h.swatchHex}"></span><span>${h.name}</span><span class="lock-badge">🔒 ${progress}</span>`;
        btn.addEventListener('click', () => {
          if (unlocked) {
            this.cb.onSelectHat(h.id);
          } else {
            this.showToast({
              kicker: 'LOCKED FUNNY HAT',
              name: h.name,
              sub: `Goal: ${h.unlockLabel} (${progress})`,
              swatchHex: h.swatchHex,
              durationMs: 2400,
            });
          }
        });
        this.avatarPicker.appendChild(btn);
      }
      return;
    }

    for (const t of TRAY_DESIGNS) {
      const unlocked = this.unlockedTrays.has(t.id);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `variant-btn${t.id === this.selectedTray ? ' selected' : ''}${unlocked ? '' : ' locked'}`;
      btn.dataset.tray = t.id;
      const progress = this.formatProgressText(t.milestoneType, t.milestoneValue, t.unlockLabel);
      btn.innerHTML = unlocked
        ? `<span class="swatch-dot" style="background:${t.swatchHex}"></span><span>${t.name}</span>`
        : `<span class="swatch-dot" style="background:${t.swatchHex}"></span><span>${t.name}</span><span class="lock-badge">🔒 ${progress}</span>`;
      btn.addEventListener('click', () => {
        if (unlocked) {
          this.cb.onSelectTray(t.id);
        } else {
          this.showToast({
            kicker: 'LOCKED TRAY DESIGN',
            name: t.name,
            sub: `Goal: ${t.unlockLabel} (${progress})`,
            swatchHex: t.swatchHex,
            durationMs: 2400,
          });
        }
      });
      this.avatarPicker.appendChild(btn);
    }
  }

  public showUnlockToast(unlock: UnlockNotification): void {
    const kicker =
      unlock.category === 'outfit'
        ? 'NEW CHEF COSTUME UNLOCKED!'
        : unlock.category === 'hat'
          ? 'NEW FUNNY HAT UNLOCKED!'
          : unlock.category === 'plate_pattern'
            ? 'NEW PLATE PATTERN UNLOCKED!'
            : 'NEW TRAY DESIGN UNLOCKED!';
    const locationHint =
      unlock.category === 'plate_pattern'
        ? 'Open Custom Plate Designer'
        : 'Equip on Title Screen';
    this.showToast({
      kicker,
      name: unlock.name,
      sub: `Earned via ${unlock.reason} • ${locationHint}`,
      swatchHex: unlock.swatchHex,
      durationMs: 3600,
    });
  }

  public setGhostModeToggle(mode: GhostModeId, hasPersonalBest: boolean, pbMeters = 0): void {
    const active = mode !== 'off';
    this.ghostToggleBtn.classList.toggle('active', active);
    this.ghostToggleBtn.setAttribute('aria-pressed', String(active));
    const pill = this.ghostToggleBtn.querySelector('.mode-pill-state');
    if (pill) {
      if (mode === 'off') {
        pill.textContent = 'OFF';
      } else if (mode === 'personal_best') {
        pill.textContent = hasPersonalBest ? `PB ${pbMeters.toFixed(0)}m` : 'YOUR BEST';
      } else if (mode === 'chef_marco') {
        pill.textContent = 'MARCO 250m';
      } else if (mode === 'skyline_pro') {
        pill.textContent = 'PRO 500m';
      } else {
        pill.textContent = 'DAILY ACE';
      }
    }
  }

  public setSlowMoOverlay(strength: number, kind: 'clutch' | 'combo'): void {
    const clamped = Math.max(0, Math.min(1, strength));
    this.slowMoOverlay.style.opacity = (clamped * 0.94).toFixed(3);
    this.slowMoOverlay.classList.toggle('combo-tint', kind === 'combo');
  }

  private showToast(params: {
    kicker: string;
    name: string;
    sub: string;
    swatchHex: string;
    durationMs: number;
  }): void {
    this.unlockToastSwatch.style.background = params.swatchHex;
    this.unlockToastKicker.textContent = params.kicker;
    this.unlockToastName.textContent = params.name;
    this.unlockToastSub.textContent = params.sub;
    this.unlockToast.classList.add('show');
    if (this.toastTimeout !== null) {
      window.clearTimeout(this.toastTimeout);
    }
    this.toastTimeout = window.setTimeout(() => {
      this.unlockToast.classList.remove('show');
    }, params.durationMs);
  }

  public setCheckpointBanner(
    visible: boolean,
    restRatio = 1,
    checkpointIndex = 1,
    bankedScore = 0,
    checkpointBonus = 0
  ): void {
    this.checkpointBanner.classList.toggle('hidden', !visible);
    this.checkpointBanner.classList.toggle('show', visible);
    if (visible) {
      this.calloutBanner.classList.remove('show');
      this.cpTimerFill.style.width = `${Math.max(0, Math.min(100, restRatio * 100)).toFixed(1)}%`;
      const bankStr = bankedScore > 0 ? ` • Banked ${Math.floor(bankedScore).toLocaleString()}` : '';
      const bonusStr = checkpointBonus > 0 ? ` (+${checkpointBonus})` : '';
      this.cpSub.textContent = this.isTouch
        ? `Rooftop #${checkpointIndex}${bankStr}${bonusStr} • Stack Stabilized! Tap CONTINUE.`
        : `Rooftop #${checkpointIndex}${bankStr}${bonusStr} • Stack Stabilized! Press SPACE or CONTINUE.`;
    }
  }

  public setModeToggles(
    stormMode: boolean,
    unicycleStart: boolean,
    skyTheme: SkyTheme,
    coopMode = false,
    dailyMode = false,
    dailyConfig: DailyChallengeConfig | null = null
  ): void {
    this.stormToggleBtn.classList.toggle('active', stormMode);
    this.stormToggleBtn.setAttribute('aria-pressed', String(stormMode));
    const stormState = this.stormToggleBtn.querySelector('.mode-pill-state');
    if (stormState) stormState.textContent = stormMode ? 'ON • +25%' : 'OFF';

    this.unicycleToggleBtn.classList.toggle('active', unicycleStart);
    this.unicycleToggleBtn.setAttribute('aria-pressed', String(unicycleStart));
    const uniState = this.unicycleToggleBtn.querySelector('.mode-pill-state');
    if (uniState) uniState.textContent = unicycleStart ? 'ON • +25%' : 'OFF';

    const isNight = skyTheme === 'night';
    this.nightToggleBtn.classList.toggle('active', isNight);
    this.nightToggleBtn.setAttribute('aria-pressed', String(isNight));
    const nightState = this.nightToggleBtn.querySelector('.mode-pill-state');
    if (nightState) nightState.textContent = isNight ? 'NEON' : 'SUNSET';

    this.coopToggleBtn.classList.toggle('active', coopMode);
    this.coopToggleBtn.setAttribute('aria-pressed', String(coopMode));
    const coopState = this.coopToggleBtn.querySelector('.mode-pill-state');
    if (coopState) coopState.textContent = coopMode ? '2P SPLIT' : 'OFF';

    this.dailyToggleBtn.classList.toggle('active', dailyMode);
    this.dailyToggleBtn.setAttribute('aria-pressed', String(dailyMode));
    const dailyState = this.dailyToggleBtn.querySelector('.mode-pill-state');
    if (dailyState) dailyState.textContent = dailyMode ? 'ACTIVE' : 'OFF';

    // Show Daily Challenge briefing card (and tuck customizer away while Daily Card is active so vertical layout stays crisp)
    const showDailyCard = dailyMode && dailyConfig !== null;
    this.dailyCard.classList.toggle('hidden', !showDailyCard);
    this.avatarPickerWrap.classList.toggle('hidden', showDailyCard);

    if (showDailyCard && dailyConfig) {
      this.dailyDatePill.textContent = `DAILY • ${dailyConfig.dateKey}`;
      this.dailyCardName.textContent = dailyConfig.title;
      this.dailyModsRow.innerHTML = '';
      for (const mod of dailyConfig.modifiers) {
        const chip = document.createElement('span');
        chip.className = 'daily-mod-chip';
        chip.title = mod.shortDesc;
        chip.textContent = `${mod.icon} ${mod.name}`;
        this.dailyModsRow.appendChild(chip);
      }
      const windChip = document.createElement('span');
      windChip.className = 'daily-mod-chip wind-chip';
      windChip.textContent = `💨 ${dailyConfig.windPatternName}`;
      this.dailyModsRow.appendChild(windChip);
    }

    if (coopMode) {
      this.startBtn.textContent = 'WALK TOGETHER (2P)';
      if (this.controlsCaption) {
        this.controlsCaption.textContent = this.isTouch
          ? 'P1: Left Half (◀/▶ + Swipe Up) • P2: Right Half (◀/▶ + Swipe Up)'
          : 'P1: A / D Balance + W Jump • P2: ◀ / ▶ Balance + ⬆ Jump • 2 Gamepads';
      }
    } else if (dailyMode) {
      this.startBtn.textContent = 'START DAILY RUN';
      if (this.controlsCaption) {
        this.controlsCaption.textContent = this.isTouch
          ? 'Hold Left / Right to Balance • Tap JUMP to Flip • Hold 1-FOOT for Combos!'
          : 'A / D or ◀ / ▶ Balance • Space / W Jump & Flip • Shift One-Foot • V: VR Spectator';
      }
    } else {
      this.startBtn.textContent = unicycleStart ? 'RIDE THE ROPE' : 'WALK THE ROPE';
      if (this.controlsCaption) {
        if (unicycleStart) {
          this.controlsCaption.textContent = this.isTouch
            ? 'Tap PEDAL to Ride • Hold Left / Right to Balance • Tap JUMP to Flip!'
            : 'W / ⬆ Tap to Pedal • A / D or ◀ / ▶ Balance • Space Jump & Flip • Shift One-Foot';
        } else {
          this.controlsCaption.textContent = this.isTouch
            ? 'Hold Left / Right to Balance • Tap JUMP to Flip • Hold 1-FOOT for Combos!'
            : 'A / D or ◀ / ▶ Balance • Space / W Jump & Flip • Shift One-Foot • V: VR Spectator';
        }
      }
    }
  }

  public isPauseMenuOpen(): boolean {
    return !this.pauseMenuModal.classList.contains('hidden');
  }

  public setPauseMenuVisible(visible: boolean, summaryText?: string): void {
    this.pauseMenuModal.classList.toggle('hidden', !visible);
    if (visible) {
      this.setDailyLeaderboardVisible(false);
      if (summaryText) {
        this.pauseMenuSub.textContent = summaryText;
      }
    }
  }

  public isDailyLeaderboardOpen(): boolean {
    return !this.dailyLbModal.classList.contains('hidden');
  }

  public setDailyLeaderboardVisible(visible: boolean): void {
    this.dailyLbModal.classList.toggle('hidden', !visible);
  }

  public isPlateDesignerOpen(): boolean {
    return !this.plateDesignerModal.classList.contains('hidden');
  }

  public setPlateDesignerVisible(visible: boolean): void {
    const wasOpen = this.isPlateDesignerOpen();
    this.plateDesignerModal.classList.toggle('hidden', !visible);
    if (visible) {
      this.setDailyLeaderboardVisible(false);
      this.syncPlateDesignerUi();
    }
    if (wasOpen !== visible) {
      this.cb.onPlateDesignerToggle?.(visible);
    }
  }

  public setCustomPlateConfig(config: CustomPlateConfig): void {
    this.customPlate = { ...config };
    this.syncPlateDesignerUi();
  }

  private applyPlateConfigFromUi(next: CustomPlateConfig): void {
    this.customPlate = { ...next };
    this.syncPlateDesignerUi();
    this.cb.onUpdateCustomPlate({ ...this.customPlate });
  }

  private initPlateDesignerUi(): void {
    // Presets
    this.platePresetsGrid.innerHTML = '';
    for (const preset of PLATE_PRESETS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'plate-chip-btn';
      btn.textContent = preset.name;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.applyPlateConfigFromUi({ ...preset.config });
      });
      this.platePresetsGrid.appendChild(btn);
    }

    // Material Finishes
    this.plateFinishRow.innerHTML = '';
    for (const fin of PLATE_FINISHES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'plate-chip-btn plate-finish-btn';
      btn.dataset.plateFinish = fin.id;
      btn.innerHTML = `<span>${fin.name}</span><span class="plate-finish-sub">${fin.badge}</span>`;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.applyPlateConfigFromUi({ ...this.customPlate, finish: fin.id });
      });
      this.plateFinishRow.appendChild(btn);
    }

    // Patterns (rendered dynamically in syncPlateDesignerUi so trick-gate unlocks refresh live)
    this.renderPlatePatternGrid();

    // Primary & Accent color swatches (insert before the custom <input type="color">)
    for (const sw of PLATE_COLOR_SWATCHES) {
      const pBtn = document.createElement('button');
      pBtn.type = 'button';
      pBtn.className = 'plate-swatch-btn';
      pBtn.style.background = sw.hex;
      pBtn.title = sw.name;
      pBtn.dataset.primarySwatch = sw.hex.toLowerCase();
      pBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.applyPlateConfigFromUi({ ...this.customPlate, primaryColor: sw.hex.toLowerCase() });
      });
      this.platePrimarySwatches.insertBefore(pBtn, this.platePrimaryInput);

      const aBtn = document.createElement('button');
      aBtn.type = 'button';
      aBtn.className = 'plate-swatch-btn';
      aBtn.style.background = sw.hex;
      aBtn.title = sw.name;
      aBtn.dataset.accentSwatch = sw.hex.toLowerCase();
      aBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.applyPlateConfigFromUi({ ...this.customPlate, accentColor: sw.hex.toLowerCase() });
      });
      this.plateAccentSwatches.insertBefore(aBtn, this.plateAccentInput);
    }

    this.platePrimaryInput.addEventListener('input', () => {
      this.applyPlateConfigFromUi({
        ...this.customPlate,
        primaryColor: this.platePrimaryInput.value.toLowerCase(),
      });
    });
    this.plateAccentInput.addEventListener('input', () => {
      this.applyPlateConfigFromUi({
        ...this.customPlate,
        accentColor: this.plateAccentInput.value.toLowerCase(),
      });
    });

    this.syncPlateDesignerUi();
  }

  private renderPlatePatternGrid(): void {
    this.platePatternGrid.innerHTML = '';
    for (const pat of PLATE_PATTERNS) {
      const unlocked = pat.unlockGates === 0 || this.unlockedPlatePatterns.has(pat.id);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `plate-chip-btn${pat.id === this.customPlate.pattern ? ' active' : ''}${unlocked ? '' : ' locked'}`;
      btn.dataset.platePattern = pat.id;
      if (unlocked) {
        btn.textContent = pat.name;
      } else {
        const cur = Math.min(pat.unlockGates, this.progressStats.totalTrickGatesCleared);
        btn.innerHTML = `<span>${pat.name}</span><span class="plate-lock-sub">🔒 ${cur}/${pat.unlockGates} Gates</span>`;
      }
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (unlocked) {
          this.applyPlateConfigFromUi({ ...this.customPlate, pattern: pat.id });
        } else {
          const cur = Math.min(pat.unlockGates, this.progressStats.totalTrickGatesCleared);
          this.showToast({
            kicker: 'LOCKED PLATE PATTERN',
            name: pat.name,
            sub: `Fly or flip through ${pat.unlockLabel} (${cur}/${pat.unlockGates})`,
            swatchHex: pat.swatchHex,
            durationMs: 2600,
          });
        }
      });
      this.platePatternGrid.appendChild(btn);
    }
  }

  private syncPlateDesignerUi(): void {
    renderPlatePatternCanvas(this.platePreviewCanvas, this.customPlate, true);
    const swatchBg = `linear-gradient(135deg, ${this.customPlate.primaryColor} 50%, ${this.customPlate.accentColor} 50%)`;
    this.plateDesignerSwatch.style.background = swatchBg;
    if (this.titlePlateCtaSwatch) {
      this.titlePlateCtaSwatch.style.background = swatchBg;
    }
    this.pausePlateSwatch.style.background = swatchBg;

    this.plateFinishRow.querySelectorAll<HTMLButtonElement>('[data-plate-finish]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.plateFinish === this.customPlate.finish);
    });
    this.renderPlatePatternGrid();
    this.platePrimarySwatches.querySelectorAll<HTMLButtonElement>('[data-primary-swatch]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.primarySwatch === this.customPlate.primaryColor.toLowerCase());
    });
    this.plateAccentSwatches.querySelectorAll<HTMLButtonElement>('[data-accent-swatch]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.accentSwatch === this.customPlate.accentColor.toLowerCase());
    });
    this.platePrimaryInput.value = this.customPlate.primaryColor;
    this.plateAccentInput.value = this.customPlate.accentColor;
  }

  public showDailyLeaderboardModal(
    config: DailyChallengeConfig,
    entries: DailyLeaderboardEntry[]
  ): void {
    this.dailyLbTitle.textContent = `🏆 Daily • ${config.dateKey}`;
    this.dailyLbSubtitle.innerHTML = '';
    for (const mod of config.modifiers) {
      const chip = document.createElement('span');
      chip.className = 'daily-mod-chip';
      chip.textContent = `${mod.icon} ${mod.name}`;
      this.dailyLbSubtitle.appendChild(chip);
    }
    const windChip = document.createElement('span');
    windChip.className = 'daily-mod-chip wind-chip';
    windChip.textContent = `💨 ${config.windPatternName}`;
    this.dailyLbSubtitle.appendChild(windChip);

    this.dailyLbList.innerHTML = '';
    for (const entry of entries) {
      const li = document.createElement('li');
      li.className = `lb-row${entry.isPlayer ? ' highlight' : ''}`;
      li.innerHTML = `<span>#${entry.rank} &nbsp; ${entry.handle}</span><span>${entry.meters.toFixed(1)}m &bull; ${entry.plates} 🍽 &bull; ${entry.score}</span>`;
      this.dailyLbList.appendChild(li);
    }
    this.setDailyLeaderboardVisible(true);
  }

  public setDailyHudModifiers(config: DailyChallengeConfig | null): void {
    this.dailyHudStrip.innerHTML = '';
    if (!config) {
      this.dailyHudStrip.classList.remove('active');
      return;
    }
    this.dailyHudStrip.classList.add('active');
    const datePill = document.createElement('span');
    datePill.className = 'daily-hud-pill';
    datePill.textContent = `📅 ${config.dateKey}`;
    this.dailyHudStrip.appendChild(datePill);
    for (const mod of config.modifiers) {
      const pill = document.createElement('span');
      pill.className = 'daily-hud-pill';
      pill.textContent = `${mod.icon} ${mod.name}`;
      this.dailyHudStrip.appendChild(pill);
    }
  }

  public setMuted(muted: boolean): void {
    this.muteBtn.textContent = muted ? '🔇' : '🔊';
  }

  public setLightningFlash(flash: number): void {
    const opacity = Math.max(0, Math.min(0.42, flash * 0.42));
    this.lightningOverlay.style.opacity = opacity.toFixed(3);
  }

  public setScreen(screen: GameScreen): void {
    this.titleScreen.classList.toggle('hidden', screen !== 'title');
    this.hudBar.classList.toggle('hidden', screen !== 'playing');
    this.bottomHud.classList.toggle('hidden', screen !== 'playing');
    this.gameoverScreen.classList.toggle('hidden', screen !== 'gameover');

    if (screen !== 'title') {
      this.setDailyLeaderboardVisible(false);
      this.setPlateDesignerVisible(false);
    }

    if (screen !== 'playing') {
      this.setCheckpointBanner(false);
      this.setPhotoMode(false);
      this.setVrSpectatorMode(false);
      this.setPauseMenuVisible(false);
      this.coopSplitOverlay.classList.add('hidden');
      this.dailyHudStrip.classList.remove('active');
      this.windEdgeLeft.style.opacity = '0';
      this.windEdgeRight.style.opacity = '0';
      this.goldenIndicator.classList.remove('active');
      this.trickComboIndicator.classList.remove('active', 'one-foot-glow');
      this.ghostIndicator.classList.remove('active', 'ahead', 'behind');
      this.slowMoOverlay.style.opacity = '0';
      this.onefootBtn.classList.remove('active');
      this.pedalBtn.classList.remove('active', 'pumping');
      this.unicyclePedalPrompt.classList.remove('active', 'low-momentum');
    }

    if (screen === 'playing') {
      this.hintLeft.classList.remove('faded');
      this.hintRight.classList.remove('faded');
      this.scorePopups.innerHTML = '';
      this.lastAirborne = false;
      this.jumpBtn.classList.remove('airborne');
      this.jumpBtn.textContent = '⬆ JUMP';
      this.spinBtn.classList.remove('airborne');
      this.onefootBtn.classList.remove('active');
      this.pedalBtn.classList.remove('pumping');
    }
  }

  public getPhotoDragLayer(): HTMLElement {
    return this.photoDragLayer;
  }

  public getVrDragLayer(): HTMLElement {
    return this.vrDragLayer;
  }

  public setVrSpectatorMode(active: boolean): void {
    this.vrOverlay.classList.toggle('hidden', !active);
    this.vrDragLayer.classList.toggle('hidden', !active);
    if (active) {
      this.titleScreen.classList.add('hidden');
      this.hudBar.classList.add('hidden');
      this.bottomHud.classList.add('hidden');
      this.coopSplitOverlay.classList.add('hidden');
      this.checkpointBanner.classList.add('hidden');
      this.windEdgeLeft.style.opacity = '0';
      this.windEdgeRight.style.opacity = '0';
    } else if (
      this.titleScreen.classList.contains('hidden') &&
      this.gameoverScreen.classList.contains('hidden') &&
      this.photoOverlay.classList.contains('hidden')
    ) {
      this.hudBar.classList.remove('hidden');
      this.bottomHud.classList.remove('hidden');
    }
  }

  public setVrVantage(vantage: VrSpectatorVantage): void {
    for (const btn of this.vrVantageBtns) {
      btn.classList.toggle('active', btn.dataset.vrVantage === vantage);
    }
  }

  public setVrAutoBalance(enabled: boolean): void {
    this.vrAutoBalanceBtn.classList.toggle('active', enabled);
    this.vrAutoBalanceBtn.setAttribute('aria-pressed', String(enabled));
    this.vrAutoBalanceBtn.textContent = enabled ? '⚖ Auto-Balance: ON' : '🎮 Auto-Balance: MANUAL';
  }

  public setVrGyroState(supported: boolean, enabled: boolean): void {
    this.vrGyroBtn.classList.toggle('hidden', !supported);
    this.vrGyroBtn.classList.toggle('active', enabled);
    this.vrGyroBtn.setAttribute('aria-pressed', String(enabled));
    this.vrGyroBtn.textContent = enabled ? '🧭 Gyro: ON' : '🧭 Gyro: OFF';
  }

  public setVrXrState(supported: boolean, presenting: boolean): void {
    this.vrXrBtn.classList.toggle('hidden', !supported);
    if (presenting) {
      this.vrXrBtn.textContent = '🥽 EXIT VR HEADSET';
      this.vrModeBadge.textContent = '🥽 IMMERSIVE VR HEADSET';
    } else if (supported) {
      this.vrXrBtn.textContent = '🥽 ENTER VR HEADSET';
      this.vrModeBadge.textContent = '🥽 VR SPECTATOR • WEBXR READY';
    } else {
      this.vrModeBadge.textContent = '🥽 VR SPECTATOR • 360° FREE-LOOK';
    }
  }

  public updateVrStats(meters: number, plates: number, score: number): void {
    this.vrStatsPill.textContent = `${meters.toFixed(1)} m • 🍽 ${plates} • SCORE ${Math.floor(score)}`;
  }

  public setPhotoMode(active: boolean): void {
    this.photoOverlay.classList.toggle('hidden', !active);
    this.photoDragLayer.classList.toggle('hidden', !active);
    if (active) {
      this.hudBar.classList.add('hidden');
      this.bottomHud.classList.add('hidden');
      this.coopSplitOverlay.classList.add('hidden');
      this.calloutBanner.classList.remove('show');
      this.scorePopups.innerHTML = '';
      this.checkpointBanner.classList.add('hidden');
      this.windEdgeLeft.style.opacity = '0';
      this.windEdgeRight.style.opacity = '0';
    } else if (
      this.titleScreen.classList.contains('hidden') &&
      this.gameoverScreen.classList.contains('hidden') &&
      this.vrOverlay.classList.contains('hidden')
    ) {
      this.hudBar.classList.remove('hidden');
      this.bottomHud.classList.remove('hidden');
    }
  }

  public setActivePhotoPreset(preset: PhotoAnglePreset): void {
    for (const btn of this.photoPresetBtns) {
      btn.classList.toggle('active', btn.dataset.photoPreset === preset);
    }
  }

  public syncPhotoSliders(height: number, zoom: number): void {
    this.photoHeightSlider.value = height.toFixed(2);
    this.photoZoomSlider.value = zoom.toFixed(1);
  }

  public triggerPhotoFlash(): void {
    this.photoFlash.classList.add('flash');
    void this.photoFlash.offsetWidth;
    window.setTimeout(() => {
      this.photoFlash.classList.remove('flash');
    }, 55);
  }

  public spawnScorePopup(text: string, color = '#7ef9ff'): void {
    const el = document.createElement('div');
    el.className = 'score-popup';
    el.textContent = text;
    el.style.color = color;
    this.scorePopups.appendChild(el);
    window.setTimeout(() => {
      el.remove();
    }, 1080);
  }

  public updateGameplay(params: {
    meters: number;
    plates: number;
    score: number;
    level: number;
    levelName: string;
    levelProgress: number;
    phase: ProgressionPhase;
    stormMode: boolean;
    nightBlend: number;
    unicycleMode: boolean;
    pedalMomentum?: number;
    pedalPulse?: number;
    coopMode?: boolean;
    p1Lean?: number;
    p2Lean?: number;
    dailyMode?: boolean;
    onNarrowRail: boolean;
    isAirborne: boolean;
    oneFootActive?: boolean;
    trickComboCount?: number;
    trickComboMultiplier?: number;
    trickComboBank?: number;
    trickComboRatio?: number;
    trickComboLastName?: string;
    checkpointResting: boolean;
    checkpointRestRatio: number;
    checkpointIndex: number;
    bankedScore?: number;
    lastCheckpointBonus?: number;
    tiltAngle: number;
    maxTiltAngle: number;
    windForce: number;
    windTelegraph: number;
    windTelegraphSquall: boolean;
    windTelegraphHeavy?: boolean;
    heavyStormGustActive?: boolean;
    swoopTelegraph?: number;
    goldenMultiplier: number;
    goldenBoostRatio: number;
    ghostActive?: boolean;
    ghostName?: string;
    ghostDeltaMeters?: number;
    runTime: number;
  }): void {
    this.hudLevel.textContent = `LV ${params.level}`;
    this.hudDistance.textContent = `${params.meters.toFixed(1)} m`;
    this.levelProgressFill.style.width = `${Math.round(params.levelProgress * 100)}%`;

    if (params.coopMode) {
      this.hudPhase.textContent = `${params.levelName} • 2P Co-op`;
    } else if (params.dailyMode) {
      this.hudPhase.textContent = `${params.levelName} • Daily`;
    } else if (params.stormMode) {
      this.hudPhase.textContent = `${params.levelName} • Storm`;
    } else if (params.unicycleMode) {
      this.hudPhase.textContent = `${params.levelName} • Unicycle`;
    } else {
      this.hudPhase.textContent = params.levelName || PHASE_LABELS[params.phase];
    }

    // Live Unicycle Pedal button & control prompt
    const showPedalHud = params.unicycleMode && !params.coopMode;
    this.pedalBtn.classList.toggle('active', showPedalHud);
    this.unicyclePedalPrompt.classList.toggle('active', showPedalHud && !params.checkpointResting);
    if (showPedalHud) {
      const mom = Math.max(0, Math.min(1, params.pedalMomentum ?? 0));
      const pulse = params.pedalPulse ?? 0;
      this.pedalMeterFill.style.width = `${Math.max(6, Math.round(mom * 100))}%`;
      const isLow = mom < 0.26 && !params.isAirborne;
      this.unicyclePedalPrompt.classList.toggle('low-momentum', isLow);
      this.pedalBtn.classList.toggle('pumping', pulse > 0.35);
      if (params.isAirborne) {
        this.unicyclePedalText.textContent = this.isTouch
          ? '🌀 TAP FLIP OR 💫 SPIN IN MID-AIR!'
          : '🌀 SPACE / W: FLIP • Q / E: 360° SPIN!';
      } else if (isLow) {
        this.unicyclePedalText.textContent = this.isTouch
          ? '🚴 TAP PEDAL TO KEEP MOVING!'
          : '🚴 PUMP W / ⬆ TO PEDAL!';
      } else {
        this.unicyclePedalText.textContent = this.isTouch
          ? '🚴 TAP PEDAL • JUMP FOR FLIP & SPIN'
          : '🚴 W / ⬆ PEDAL • SPACE JUMP • Q / E SPIN';
      }
    }

    // Live Ghost Race delta pill
    const showGhost = Boolean(params.ghostActive) && !params.coopMode;
    this.ghostIndicator.classList.toggle('active', showGhost);
    if (showGhost) {
      const delta = params.ghostDeltaMeters ?? 0;
      const sign = delta >= 0 ? '+' : '-';
      this.ghostIndicatorLabel.textContent = `👻 ${(params.ghostName || 'GHOST').toUpperCase()} ${sign}${Math.abs(delta).toFixed(1)}m`;
      this.ghostIndicator.classList.toggle('ahead', delta >= 0);
      this.ghostIndicator.classList.toggle('behind', delta < 0);
    }

    // Split-screen overlay & live P1/P2 lean arrows
    const vrActive = !this.vrOverlay.classList.contains('hidden');
    const showCoop = Boolean(params.coopMode) && this.photoOverlay.classList.contains('hidden') && !vrActive;
    this.coopSplitOverlay.classList.toggle('hidden', !showCoop);
    if (showCoop) {
      const p1 = params.p1Lean ?? 0;
      const p2 = params.p2Lean ?? 0;
      this.coopP1Arrow.textContent = p1 < -0.15 ? '◀' : p1 > 0.15 ? '▶' : '•';
      this.coopP2Arrow.textContent = p2 < -0.15 ? '◀' : p2 > 0.15 ? '▶' : '•';
    }

    this.hudPlates.textContent = `🍽 ${params.plates}`;
    this.hudScore.textContent = `SCORE ${Math.floor(params.score)}`;

    // Balance needle mapped to 8%..92%
    const ratio = Math.max(-1, Math.min(1, params.tiltAngle / params.maxTiltAngle));
    const pct = 50 + ratio * 43;
    this.balanceNeedle.style.left = `${pct.toFixed(1)}%`;
    this.balanceNeedle.classList.toggle('danger', Math.abs(ratio) > 0.66);

    // Narrow rail warning badge
    this.railIndicator.classList.toggle('active', params.onNarrowRail);

    // Live Trick Combo & One-Footed Balance pill
    const comboCount = params.trickComboCount ?? 0;
    const oneFootActive = Boolean(params.oneFootActive);
    const showCombo = comboCount > 0 || oneFootActive;
    this.trickComboIndicator.classList.toggle('active', showCombo);
    this.trickComboIndicator.classList.toggle('one-foot-glow', oneFootActive);
    if (showCombo) {
      const mult = (params.trickComboMultiplier ?? 1).toFixed(1).replace(/\.0$/, '');
      const bank = Math.floor(params.trickComboBank ?? 0);
      if (comboCount > 0) {
        const tag = oneFootActive ? '🦩 1-FOOT' : params.trickComboLastName || 'COMBO';
        this.trickComboLabel.textContent = `🔥 ${mult}x ${tag} • +${bank}`;
      } else {
        this.trickComboLabel.textContent = '🦩 1-FOOT BALANCE!';
      }
      const barPct = oneFootActive ? 100 : Math.max(0, Math.min(100, (params.trickComboRatio ?? 0) * 100));
      this.trickComboBarFill.style.width = `${barPct.toFixed(1)}%`;
    }

    // One-Foot action button highlight
    this.onefootBtn.classList.toggle('active', oneFootActive);

    // Golden Plate multiplier pill
    const goldenActive = params.goldenMultiplier > 1 && params.goldenBoostRatio > 0;
    this.goldenIndicator.classList.toggle('active', goldenActive);
    if (goldenActive) {
      this.goldenLabel.textContent = `✨ ${params.goldenMultiplier}x GOLD`;
      this.goldenBarFill.style.width = `${Math.max(0, Math.min(100, params.goldenBoostRatio * 100)).toFixed(1)}%`;
    }

    // Rooftop checkpoint rest banner (tuck away during VR Spectator Mode)
    this.setCheckpointBanner(
      params.checkpointResting && !vrActive,
      params.checkpointRestRatio,
      params.checkpointIndex,
      params.bankedScore ?? 0,
      params.lastCheckpointBonus ?? 0
    );

    // Jump / Flip & Mid-Air Spin dynamic action buttons
    if (params.isAirborne !== this.lastAirborne) {
      this.lastAirborne = params.isAirborne;
      this.jumpBtn.classList.toggle('airborne', params.isAirborne);
      this.jumpBtn.textContent = params.isAirborne ? '🌀 FLIP!' : '⬆ JUMP';
      this.spinBtn.classList.toggle('airborne', params.isAirborne);
    }

    // Wind telegraph, swooping bird warning & gust indicator (top pill + screen-edge visual swirl indicators)
    const absWind = Math.abs(params.windForce);
    const absTele = Math.abs(params.windTelegraph);
    const swoopTele = params.swoopTelegraph ?? 0;
    const absSwoop = Math.abs(swoopTele);
    const isNight = params.nightBlend > 0.5;
    const isHeavyWarn = Boolean(params.windTelegraphHeavy);
    const isHeavyActive = Boolean(params.heavyStormGustActive);
    this.windEdgeLeft.classList.toggle('night-mode', isNight);
    this.windEdgeRight.classList.toggle('night-mode', isNight);
    this.windEdgeLeft.classList.toggle('squall-mode', params.windTelegraphSquall);
    this.windEdgeRight.classList.toggle('squall-mode', params.windTelegraphSquall);
    this.windEdgeLeft.classList.toggle('heavy-gale', isHeavyWarn || isHeavyActive);
    this.windEdgeRight.classList.toggle('heavy-gale', isHeavyWarn || isHeavyActive);

    if (vrActive) {
      this.windEdgeLeft.style.opacity = '0';
      this.windEdgeRight.style.opacity = '0';
      this.windIndicator.classList.remove('active', 'telegraph', 'storm-impact', 'swoop-warn');
    } else if (absSwoop > 0.12) {
      const edgeOpacity = Math.min(1, 0.36 + absSwoop * 0.64);
      const isRightPush = swoopTele > 0; // Bird diving from LEFT -> RIGHT pushing gust RIGHT
      this.windEdgeLeft.style.opacity = isRightPush ? edgeOpacity.toFixed(2) : '0';
      this.windEdgeRight.style.opacity = isRightPush ? '0' : edgeOpacity.toFixed(2);
      if (isRightPush) {
        this.windEdgeLeftTag.textContent = '🦅 SWOOP ➔';
      } else {
        this.windEdgeRightTag.textContent = '⬅ SWOOP 🦅';
      }
      this.windIndicator.classList.add('active', 'swoop-warn');
      this.windIndicator.classList.remove('telegraph', 'storm-impact');
      this.windArrow.textContent = isRightPush ? '🦅 ➔' : '⬅ 🦅';
      this.windLabel.textContent = isRightPush ? 'BIRD SWOOP RIGHT' : 'BIRD SWOOP LEFT';
    } else if (absTele > 0.08) {
      const edgeOpacity = Math.min(1, 0.38 + absTele * 0.62);
      const isRightPush = params.windTelegraph > 0; // wind blowing from LEFT edge -> RIGHT
      this.windEdgeLeft.style.opacity = isRightPush ? edgeOpacity.toFixed(2) : '0';
      this.windEdgeRight.style.opacity = isRightPush ? '0' : edgeOpacity.toFixed(2);
      const edgeText = isHeavyWarn
        ? isRightPush
          ? '⚡ SUPER GALE ➔'
          : '⬅ SUPER GALE ⚡'
        : params.windTelegraphSquall
          ? isRightPush
            ? 'SQUALL ➔'
            : '⬅ SQUALL'
          : params.stormMode
            ? isRightPush
              ? 'GALE ➔'
              : '⬅ GALE'
            : isRightPush
              ? 'GUST ➔'
              : '⬅ GUST';
      if (isRightPush) {
        this.windEdgeLeftTag.textContent = edgeText;
      } else {
        this.windEdgeRightTag.textContent = edgeText;
      }

      this.windIndicator.classList.add('active', 'telegraph');
      this.windIndicator.classList.toggle('storm-impact', isHeavyWarn);
      this.windIndicator.classList.remove('swoop-warn');
      if (isRightPush) {
        this.windArrow.textContent = isHeavyWarn ? '⚡ ➔' : '⚠ ➔';
        this.windLabel.textContent = isHeavyWarn
          ? 'SUPER GALE INCOMING!'
          : params.windTelegraphSquall
            ? 'SQUALL SHIFT'
            : params.stormMode
              ? 'GALE INCOMING'
              : 'GUST INCOMING';
      } else {
        this.windArrow.textContent = isHeavyWarn ? '⬅ ⚡' : '⬅ ⚠';
        this.windLabel.textContent = isHeavyWarn
          ? 'SUPER GALE INCOMING!'
          : params.windTelegraphSquall
            ? 'SQUALL SHIFT'
            : params.stormMode
              ? 'GALE INCOMING'
              : 'GUST INCOMING';
      }
    } else if (absWind > 0.25) {
      // Subtle residual edge glow while active gust blows across the rope (brighter during SUPER GALE)
      const residual = Math.min(isHeavyActive ? 0.72 : 0.42, (absWind - 0.2) * (isHeavyActive ? 0.34 : 0.22));
      this.windEdgeLeft.style.opacity = params.windForce > 0 ? residual.toFixed(2) : '0';
      this.windEdgeRight.style.opacity = params.windForce < 0 ? residual.toFixed(2) : '0';
      if (isHeavyActive) {
        if (params.windForce > 0) this.windEdgeLeftTag.textContent = '⚡ SUPER GALE ➔';
        else this.windEdgeRightTag.textContent = '⬅ SUPER GALE ⚡';
      }

      this.windIndicator.classList.add('active');
      this.windIndicator.classList.remove('telegraph', 'swoop-warn');
      this.windIndicator.classList.toggle('storm-impact', isHeavyActive || absWind > 1.35);
      if (params.windForce > 0) {
        this.windArrow.textContent = isHeavyActive ? '⚡💨 ➔' : '💨 ➔';
        this.windLabel.textContent = isHeavyActive
          ? 'SUPER GALE RIGHT!'
          : absWind > 1.35
            ? 'STORM GALE RIGHT'
            : absWind > 1.0
              ? 'STRONG GUST RIGHT'
              : 'GUST RIGHT';
      } else {
        this.windArrow.textContent = isHeavyActive ? '⬅ 💨⚡' : '⬅ 💨';
        this.windLabel.textContent = isHeavyActive
          ? 'SUPER GALE LEFT!'
          : absWind > 1.35
            ? 'STORM GALE LEFT'
            : absWind > 1.0
              ? 'STRONG GUST LEFT'
              : 'GUST LEFT';
      }
    } else {
      this.windEdgeLeft.style.opacity = '0';
      this.windEdgeRight.style.opacity = '0';
      this.windIndicator.classList.remove('active', 'telegraph', 'storm-impact', 'swoop-warn');
    }

    // Fade side hints gently after first 4.5 seconds (keep Jump/Flip button visible!)
    if (params.runTime > 4.5 && !this.hintLeft.classList.contains('faded')) {
      this.hintLeft.classList.add('faded');
      this.hintRight.classList.add('faded');
    }
  }

  public showCallout(text: string, color = '#ffe28a', durationMs = 1500): void {
    this.calloutBanner.textContent = text;
    this.calloutBanner.style.color = color;
    this.calloutBanner.classList.add('show');
    if (this.calloutTimeout !== null) {
      window.clearTimeout(this.calloutTimeout);
    }
    this.calloutTimeout = window.setTimeout(() => {
      this.calloutBanner.classList.remove('show');
    }, durationMs);
  }

  public applyLocalization(): void {
    const t = getUiStrings();
    this.startBtn.textContent = t.walkTheRope;
    if (this.titlePlateCta) {
      const span = this.titlePlateCta.querySelector('span:last-child');
      if (span) span.textContent = t.paintPlates;
    }
    if (this.pauseMenuTitleEl) {
      this.pauseMenuTitleEl.textContent = t.pausedTitle;
    }
    this.pauseResumeBtn.textContent = t.resumeRun;
    const pausePlateLabel = this.pausePlateDesignerBtn.querySelector('span:last-child');
    if (pausePlateLabel) pausePlateLabel.textContent = t.plateDesigner;
    this.pausePhotoBtn.textContent = t.photoMode;
    this.pauseRestartBtn.textContent = t.restartRun;
    this.pauseTitleBtn.textContent = t.titleScreen;
    this.retryBtn.textContent = t.tryAgain;
    this.titleBtn.textContent = t.customizeChef;
    this.reviveAdBtn.textContent = t.reviveAd;
    this.doubleScoreAdBtn.textContent = t.doubleScoreAd;
  }

  public setAdButtonsBusy(busy: boolean): void {
    const t = getUiStrings();
    this.reviveAdBtn.disabled = busy;
    this.doubleScoreAdBtn.disabled = busy;
    if (busy) {
      this.reviveAdBtn.textContent = t.adLoading;
      this.doubleScoreAdBtn.textContent = t.adLoading;
    } else {
      this.reviveAdBtn.textContent = t.reviveAd;
      this.doubleScoreAdBtn.textContent = t.doubleScoreAd;
    }
  }

  public updateGameOverScoreDisplay(score: number, bestScore: number, bestLevel: number, bestMeters: number): void {
    const t = getUiStrings();
    this.goScorePill.textContent = `SCORE: ${formatLocaleInt(score)}`;
    this.goBestLabel.textContent = `${t.bestLabel}: ${formatLocaleInt(bestScore)} pts • LV ${bestLevel} • ${bestMeters.toFixed(1)}m`;
  }

  public hideDoubleScoreAdButton(): void {
    this.doubleScoreAdBtn.classList.add('hidden');
  }

  public showGameOverAdStatus(message: string): void {
    if (!message) {
      this.goAdStatus.textContent = '';
      this.goAdStatus.classList.add('hidden');
      return;
    }
    this.goAdStatus.textContent = message;
    this.goAdStatus.classList.remove('hidden');
  }

  public showGameOver(params: {
    level: number;
    meters: number;
    plates: number;
    score: number;
    clutchSaves: number;
    bestMeters: number;
    bestScore: number;
    bestLevel: number;
    leaderboard: LeaderboardEntry[];
    currentEntry: LeaderboardEntry;
    runUnlocks?: UnlockNotification[];
    coopMode?: boolean;
    dailyConfig?: DailyChallengeConfig | null;
    dailyLeaderboard?: DailyLeaderboardEntry[];
    canReviveWithAd?: boolean;
    canDoubleScoreWithAd?: boolean;
  }): void {
    if (params.coopMode) {
      this.gameoverTitle.textContent = '2P PLATTER SHATTERED!';
    } else if (params.dailyConfig) {
      this.gameoverTitle.textContent = 'DAILY RUN COMPLETE!';
    } else {
      this.gameoverTitle.textContent = 'PLATTER SHATTERED!';
    }

    const t = getUiStrings();
    this.goLevel.textContent = `LV ${params.level}`;
    this.goDistance.textContent = `${params.meters.toFixed(1)}m`;
    this.goPlates.textContent = `${params.plates}`;
    this.goSaves.textContent = `${params.clutchSaves}`;
    this.goScorePill.textContent = `SCORE: ${formatLocaleInt(params.score)}`;
    this.goBestLabel.textContent = `${t.bestLabel}: ${formatLocaleInt(params.bestScore)} pts • LV ${params.bestLevel} • ${params.bestMeters.toFixed(1)}m`;

    this.setAdButtonsBusy(false);
    this.showGameOverAdStatus('');
    this.reviveAdBtn.classList.toggle('hidden', !params.canReviveWithAd);
    this.doubleScoreAdBtn.classList.toggle('hidden', !params.canDoubleScoreWithAd);

    const unlocks = params.runUnlocks ?? [];
    if (unlocks.length > 0) {
      this.goUnlocks.classList.remove('hidden');
      this.goUnlocksList.innerHTML = '';
      for (const u of unlocks) {
        const chip = document.createElement('span');
        chip.className = 'go-unlock-chip';
        const catLabel =
          u.category === 'outfit'
            ? 'Costume'
            : u.category === 'hat'
              ? 'Hat'
              : u.category === 'plate_pattern'
                ? 'Plate Pattern'
                : 'Tray';
        chip.innerHTML = `<span class="swatch-dot" style="background:${u.swatchHex}"></span><span>${u.name} (${catLabel})</span>`;
        this.goUnlocksList.appendChild(chip);
      }
    } else {
      this.goUnlocks.classList.add('hidden');
    }

    this.lbList.innerHTML = '';
    if (params.dailyConfig && params.dailyLeaderboard && params.dailyLeaderboard.length > 0) {
      this.goLbHeading.textContent = `Daily Board • ${params.dailyConfig.dateKey}`;
      for (const entry of params.dailyLeaderboard) {
        const li = document.createElement('li');
        li.className = `lb-row${entry.isPlayer ? ' highlight' : ''}`;
        li.innerHTML = `<span>#${entry.rank} &nbsp; ${entry.handle}</span><span>${entry.meters.toFixed(1)}m &bull; ${entry.plates} 🍽 &bull; ${entry.score}</span>`;
        this.lbList.appendChild(li);
      }
    } else {
      this.goLbHeading.textContent = 'Skyline Leaderboard';
      let highlightedOnce = false;
      params.leaderboard.forEach((entry, idx) => {
        const li = document.createElement('li');
        const isCurrent =
          !highlightedOnce &&
          Math.abs(entry.meters - params.currentEntry.meters) < 0.05 &&
          entry.score === params.currentEntry.score;
        if (isCurrent) highlightedOnce = true;

        li.className = `lb-row${isCurrent ? ' highlight' : ''}`;
        li.innerHTML = `<span>#${idx + 1} &nbsp; LV ${entry.level} &bull; ${entry.meters.toFixed(1)}m</span><span>${entry.plates} 🍽 &bull; ${entry.score}</span>`;
        this.lbList.appendChild(li);
      });
    }

    this.setScreen('gameover');
  }
}
