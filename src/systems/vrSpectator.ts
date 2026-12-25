import * as THREE from 'three';
import { VrSpectatorVantage } from '../types';
import { ytPlayables } from '../ytPlayables';

export interface VrSpectatorCallbacks {
  onXrSupportChange?: (supported: boolean) => void;
  onXrPresentingChange?: (presenting: boolean) => void;
  onGyroChange?: (supported: boolean, enabled: boolean) => void;
}

interface VantageSpec {
  offset: THREE.Vector3;
  defaultYaw: number;
  defaultPitch: number;
  defaultFov: number;
}

const VANTAGE_SPECS: Record<VrSpectatorVantage, VantageSpec> = {
  balcony: {
    offset: new THREE.Vector3(2.85, 1.35, 3.05),
    defaultYaw: 0.44,
    defaultPitch: -0.06,
    defaultFov: 68,
  },
  side: {
    offset: new THREE.Vector3(4.15, 0.72, -0.35),
    defaultYaw: 1.48,
    defaultPitch: 0.02,
    defaultFov: 64,
  },
  shoulder: {
    offset: new THREE.Vector3(0.68, 0.85, 0.92),
    defaultYaw: 0.14,
    defaultPitch: 0.04,
    defaultFov: 74,
  },
  drone: {
    offset: new THREE.Vector3(-4.6, 3.35, 5.1),
    defaultYaw: -0.58,
    defaultPitch: -0.24,
    defaultFov: 72,
  },
};

interface DeviceOrientationEventWithPermission {
  requestPermission?: () => Promise<'granted' | 'denied'>;
}

export class VrSpectatorSystem {
  private readonly vrRig = new THREE.Group();
  private active = false;
  private enteredFromTitle = false;
  private autoBalance = true;
  private vantage: VrSpectatorVantage = 'balcony';

  // WebXR state
  private xrSupported = false;
  private xrSession: XRSession | null = null;
  private xrPresenting = false;

  // 360° Free-Look state (radians, YXZ Euler order)
  private yaw = VANTAGE_SPECS.balcony.defaultYaw;
  private targetYaw = VANTAGE_SPECS.balcony.defaultYaw;
  private pitch = VANTAGE_SPECS.balcony.defaultPitch;
  private targetPitch = VANTAGE_SPECS.balcony.defaultPitch;
  private fov = VANTAGE_SPECS.balcony.defaultFov;
  private targetFov = VANTAGE_SPECS.balcony.defaultFov;

  // Pointer & pinch tracking on the VR drag layer
  private readonly pointers = new Map<number, { x: number; y: number }>();
  private pinchStartDist = 0;
  private pinchBaseFov = 68;

  // Optional DeviceOrientation (gyroscope) look
  private gyroSupported = false;
  private gyroEnabled = false;
  private gyroBaseAlpha: number | null = null;
  private gyroBaseBeta: number | null = null;
  private gyroDeltaYaw = 0;
  private gyroDeltaPitch = 0;

  private readonly rigTargetPos = new THREE.Vector3();
  private readonly euler = new THREE.Euler(0, 0, 0, 'YXZ');

  private readonly onDeviceOrientation: (e: DeviceOrientationEvent) => void;

  constructor(
    private readonly scene: THREE.Scene,
    private readonly renderer: THREE.WebGLRenderer,
    private readonly camera: THREE.PerspectiveCamera,
    private readonly dragLayer: HTMLElement,
    private readonly cb: VrSpectatorCallbacks = {}
  ) {
    this.vrRig.name = 'VrSpectatorRig';
    this.scene.add(this.vrRig);

    this.gyroSupported = typeof window !== 'undefined' && 'DeviceOrientationEvent' in window;

    this.onDeviceOrientation = (e: DeviceOrientationEvent) => {
      if (!this.active || !this.gyroEnabled || this.xrPresenting) return;
      if (e.alpha === null || e.beta === null) return;
      if (this.gyroBaseAlpha === null || this.gyroBaseBeta === null) {
        this.gyroBaseAlpha = e.alpha;
        this.gyroBaseBeta = e.beta;
      }
      // Shortest-arc angular delta for compass alpha
      let dAlpha = e.alpha - this.gyroBaseAlpha;
      if (dAlpha > 180) dAlpha -= 360;
      if (dAlpha < -180) dAlpha += 360;
      const dBeta = e.beta - this.gyroBaseBeta;

      this.gyroDeltaYaw = THREE.MathUtils.degToRad(dAlpha);
      this.gyroDeltaPitch = THREE.MathUtils.clamp(THREE.MathUtils.degToRad(dBeta) * 0.85, -1.1, 1.1);
    };

    this.bindDragEvents();
    void this.detectWebXrSupport();
  }

  private isXrFeatureAllowed(): boolean {
    if (ytPlayables.isInPlayablesEnv() || ytPlayables.isSdkPresent()) {
      return false;
    }
    try {
      const docWithPolicy = document as Document & {
        permissionsPolicy?: { allowsFeature?: (f: string) => boolean };
        featurePolicy?: { allowsFeature?: (f: string) => boolean };
      };
      if (docWithPolicy.permissionsPolicy?.allowsFeature) {
        return docWithPolicy.permissionsPolicy.allowsFeature('xr-spatial-tracking');
      }
      if (docWithPolicy.featurePolicy?.allowsFeature) {
        return docWithPolicy.featurePolicy.allowsFeature('xr-spatial-tracking');
      }
    } catch {
      return false;
    }
    return true;
  }

  private async detectWebXrSupport(): Promise<void> {
    try {
      if (!this.isXrFeatureAllowed()) {
        this.xrSupported = false;
        this.cb.onXrSupportChange?.(false);
        return;
      }
      const xr = navigator.xr;
      if (xr && typeof xr.isSessionSupported === 'function') {
        this.xrSupported = await xr.isSessionSupported('immersive-vr');
      } else {
        this.xrSupported = false;
      }
    } catch {
      this.xrSupported = false;
    }
    this.cb.onXrSupportChange?.(this.xrSupported);
  }

  private bindDragEvents(): void {
    this.dragLayer.addEventListener('contextmenu', (e) => e.preventDefault());

    this.dragLayer.addEventListener('pointerdown', (e) => {
      if (!this.active || this.xrPresenting) return;
      try {
        this.dragLayer.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture errors
      }
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.pointers.size === 2) {
        const pts = Array.from(this.pointers.values());
        this.pinchStartDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        this.pinchBaseFov = this.targetFov;
      }
    });

    this.dragLayer.addEventListener('pointermove', (e) => {
      if (!this.active || this.xrPresenting) return;
      const prev = this.pointers.get(e.pointerId);
      if (!prev) return;
      const dx = e.clientX - prev.x;
      const dy = e.clientY - prev.y;
      prev.x = e.clientX;
      prev.y = e.clientY;

      if (this.pointers.size === 2) {
        const pts = Array.from(this.pointers.values());
        const curDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        if (this.pinchStartDist > 10) {
          const scale = this.pinchStartDist / Math.max(10, curDist);
          this.targetFov = THREE.MathUtils.clamp(this.pinchBaseFov * scale, 42, 88);
        }
        return;
      }

      // 360° unlimited horizontal look + generous vertical look up at fireworks & down at city
      this.targetYaw -= dx * 0.0068;
      this.targetPitch = THREE.MathUtils.clamp(this.targetPitch - dy * 0.0056, -1.32, 1.32);
    });

    const endPointer = (e: PointerEvent) => {
      this.pointers.delete(e.pointerId);
      if (this.pointers.size < 2) {
        this.pinchStartDist = 0;
      }
    };
    this.dragLayer.addEventListener('pointerup', endPointer);
    this.dragLayer.addEventListener('pointercancel', endPointer);

    this.dragLayer.addEventListener(
      'wheel',
      (e) => {
        if (!this.active || this.xrPresenting) return;
        e.preventDefault();
        this.targetFov = THREE.MathUtils.clamp(this.targetFov + e.deltaY * 0.025, 42, 88);
      },
      { passive: false }
    );
  }

  public isActive(): boolean {
    return this.active;
  }

  public wasEnteredFromTitle(): boolean {
    return this.enteredFromTitle;
  }

  public isXrSupported(): boolean {
    return this.xrSupported;
  }

  public isXrPresenting(): boolean {
    return this.xrPresenting;
  }

  public isAutoBalanceEnabled(): boolean {
    return this.autoBalance;
  }

  public isGyroSupported(): boolean {
    return this.gyroSupported;
  }

  public isGyroEnabled(): boolean {
    return this.gyroEnabled;
  }

  public getVantage(): VrSpectatorVantage {
    return this.vantage;
  }

  public getYaw(): number {
    return this.yaw;
  }

  public getPitch(): number {
    return this.pitch;
  }

  public setAutoBalance(enabled: boolean): void {
    this.autoBalance = enabled;
  }

  public setVantage(vantage: VrSpectatorVantage, snap = false): void {
    this.vantage = vantage;
    const spec = VANTAGE_SPECS[vantage];
    this.targetYaw = spec.defaultYaw;
    this.targetPitch = spec.defaultPitch;
    this.targetFov = spec.defaultFov;
    this.gyroBaseAlpha = null;
    this.gyroBaseBeta = null;
    this.gyroDeltaYaw = 0;
    this.gyroDeltaPitch = 0;
    if (snap) {
      this.yaw = spec.defaultYaw;
      this.pitch = spec.defaultPitch;
      this.fov = spec.defaultFov;
    }
  }

  public setLookAngles(yaw: number, pitch: number): void {
    this.targetYaw = yaw;
    this.yaw = yaw;
    const clampedPitch = THREE.MathUtils.clamp(pitch, -1.32, 1.32);
    this.targetPitch = clampedPitch;
    this.pitch = clampedPitch;
  }

  public recenterLook(): void {
    const spec = VANTAGE_SPECS[this.vantage];
    this.targetYaw = spec.defaultYaw;
    this.targetPitch = spec.defaultPitch;
    this.targetFov = spec.defaultFov;
    this.gyroBaseAlpha = null;
    this.gyroBaseBeta = null;
    this.gyroDeltaYaw = 0;
    this.gyroDeltaPitch = 0;
  }

  public enter(fromTitle: boolean, chefFocus: THREE.Vector3): void {
    if (this.active) return;
    this.active = true;
    this.enteredFromTitle = fromTitle;
    this.autoBalance = true;
    this.pointers.clear();

    const spec = VANTAGE_SPECS[this.vantage];
    this.yaw = spec.defaultYaw;
    this.targetYaw = spec.defaultYaw;
    this.pitch = spec.defaultPitch;
    this.targetPitch = spec.defaultPitch;
    this.fov = spec.defaultFov;
    this.targetFov = spec.defaultFov;

    // Position rig immediately at vantage around the chef and parent camera inside rig
    this.vrRig.position.copy(chefFocus).add(spec.offset);
    this.vrRig.rotation.set(0, 0, 0);
    if (this.camera.parent !== this.vrRig) {
      this.vrRig.add(this.camera);
    }
    this.camera.position.set(0, 0, 0);
    this.camera.up.set(0, 1, 0);
    this.euler.set(this.pitch, this.yaw, 0, 'YXZ');
    this.camera.quaternion.setFromEuler(this.euler);
    this.camera.fov = this.fov;
    this.camera.aspect = window.innerWidth / Math.max(1, window.innerHeight);
    this.camera.updateProjectionMatrix();
  }

  public exit(): void {
    if (!this.active) return;
    this.active = false;
    this.pointers.clear();
    this.disableGyro();
    if (this.xrSession) {
      void this.endWebXrSession();
    }

    // Detach camera from VR rig and restore world transform cleanly
    const worldPos = new THREE.Vector3();
    this.camera.getWorldPosition(worldPos);
    if (this.camera.parent === this.vrRig) {
      this.vrRig.remove(this.camera);
    }
    this.camera.position.copy(worldPos);
    this.camera.up.set(0, 1, 0);
    this.camera.rotation.set(0, 0, 0);
    this.camera.aspect = window.innerWidth / Math.max(1, window.innerHeight);
    this.camera.updateProjectionMatrix();
  }

  public async requestWebXrSession(): Promise<boolean> {
    if (!this.xrSupported || this.xrSession || !this.isXrFeatureAllowed()) return false;
    const xr = navigator.xr;
    if (!xr) return false;
    try {
      const session = await xr.requestSession('immersive-vr', {
        optionalFeatures: ['local-floor', 'bounded-floor'],
      });
      this.xrSession = session;
      this.renderer.xr.enabled = true;
      this.renderer.xr.setReferenceSpaceType('local-floor');
      await this.renderer.xr.setSession(session);
      this.xrPresenting = true;
      // Rotate rig horizontally to face default vantage direction in VR
      const spec = VANTAGE_SPECS[this.vantage];
      this.vrRig.rotation.set(0, spec.defaultYaw, 0);
      this.cb.onXrPresentingChange?.(true);

      session.addEventListener('end', () => {
        this.xrSession = null;
        this.xrPresenting = false;
        this.renderer.xr.enabled = false;
        this.vrRig.rotation.set(0, 0, 0);
        this.cb.onXrPresentingChange?.(false);
      });
      return true;
    } catch {
      this.xrSession = null;
      this.xrPresenting = false;
      this.renderer.xr.enabled = false;
      this.cb.onXrPresentingChange?.(false);
      return false;
    }
  }

  public async endWebXrSession(): Promise<void> {
    if (!this.xrSession) return;
    const s = this.xrSession;
    this.xrSession = null;
    try {
      await s.end();
    } catch {
      // Ignore already-ended XR session
    }
    this.xrPresenting = false;
    this.renderer.xr.enabled = false;
    this.cb.onXrPresentingChange?.(false);
  }

  public async toggleGyro(): Promise<boolean> {
    if (!this.gyroSupported) return false;
    if (this.gyroEnabled) {
      this.disableGyro();
      return false;
    }
    try {
      const ctor = window.DeviceOrientationEvent as unknown as DeviceOrientationEventWithPermission | undefined;
      if (ctor && typeof ctor.requestPermission === 'function') {
        const perm = await ctor.requestPermission();
        if (perm !== 'granted') {
          this.cb.onGyroChange?.(this.gyroSupported, false);
          return false;
        }
      }
      this.gyroEnabled = true;
      this.gyroBaseAlpha = null;
      this.gyroBaseBeta = null;
      this.gyroDeltaYaw = 0;
      this.gyroDeltaPitch = 0;
      window.addEventListener('deviceorientation', this.onDeviceOrientation);
      this.cb.onGyroChange?.(this.gyroSupported, true);
      return true;
    } catch {
      this.gyroEnabled = false;
      this.cb.onGyroChange?.(this.gyroSupported, false);
      return false;
    }
  }

  private disableGyro(): void {
    if (!this.gyroEnabled) return;
    this.gyroEnabled = false;
    this.gyroBaseAlpha = null;
    this.gyroBaseBeta = null;
    this.gyroDeltaYaw = 0;
    this.gyroDeltaPitch = 0;
    window.removeEventListener('deviceorientation', this.onDeviceOrientation);
    this.cb.onGyroChange?.(this.gyroSupported, false);
  }

  public update(dt: number, time: number, chefFocus: THREE.Vector3): void {
    if (!this.active) return;

    const spec = VANTAGE_SPECS[this.vantage];
    // Gentle vertical hover outside headset; completely steady inside VR headset for comfort
    const hoverY = this.xrPresenting ? 0 : Math.sin(time * 1.15) * 0.08;
    const hoverX = this.xrPresenting ? 0 : Math.cos(time * 0.72) * 0.06;

    this.rigTargetPos.set(
      chefFocus.x + spec.offset.x + hoverX,
      chefFocus.y + spec.offset.y + hoverY,
      chefFocus.z + spec.offset.z
    );

    const followK = Math.min(1, dt * 5.2);
    this.vrRig.position.lerp(this.rigTargetPos, followK);

    if (this.xrPresenting) {
      // Headset controls camera local pose; rig provides steady world vantage
      return;
    }

    const lookK = Math.min(1, dt * 11.5);
    const desiredYaw = this.targetYaw + (this.gyroEnabled ? this.gyroDeltaYaw : 0);
    const desiredPitch = THREE.MathUtils.clamp(
      this.targetPitch + (this.gyroEnabled ? this.gyroDeltaPitch : 0),
      -1.32,
      1.32
    );

    this.yaw += (desiredYaw - this.yaw) * lookK;
    this.pitch += (desiredPitch - this.pitch) * lookK;
    this.fov += (this.targetFov - this.fov) * lookK;

    this.camera.position.set(0, 0, 0);
    this.euler.set(this.pitch, this.yaw, 0, 'YXZ');
    this.camera.quaternion.setFromEuler(this.euler);

    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    if (Math.abs(this.camera.aspect - aspect) > 0.002 || Math.abs(this.camera.fov - this.fov) > 0.02) {
      this.camera.aspect = aspect;
      this.camera.fov = this.fov;
      this.camera.updateProjectionMatrix();
    }
  }
}
