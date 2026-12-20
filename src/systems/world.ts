import * as THREE from 'three';
import {
  CheckpointPlatformState,
  LanternObstacleState,
  MusicalChimeState,
  NarrowRailSectionState,
  TrickGateChallengeType,
  TrickGateState,
} from '../types';
import {
  createBraidedCablePbr,
  createBuildingFacadePbr,
  createMicroDetailPbr,
} from './pbrTextures';

interface BuildingInstance {
  group: THREE.Group;
  baseZ: number;
  bldgMat: THREE.MeshStandardMaterial;
  sunsetEmissive: THREE.Color;
  nightEmissive: THREE.Color;
  sunsetColor: THREE.Color;
  nightColor: THREE.Color;
  baseEmissiveIntensity: number;
  neonStrips: THREE.Mesh[];
  beacon?: THREE.Mesh;
  beaconPhase: number;
}

interface WindStreak {
  mesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  speed: number;
  length: number;
  phase: number;
}

interface RainDrop {
  x: number;
  y: number;
  z: number;
  speed: number;
  length: number;
}

interface RopeSplash {
  mesh: THREE.Mesh;
  velY: number;
  velX: number;
  life: number;
  maxLife: number;
}

interface ShootingStar {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  cooldown: number;
}

interface FireworkBurst {
  points: THREE.Points;
  velocities: Float32Array;
  basePositions: Float32Array;
  life: number;
  maxLife: number;
  color: THREE.Color;
  celebratory: boolean;
}

interface CelebrationLaser {
  pivot: THREE.Group;
  coreMat: THREE.MeshBasicMaterial;
  glowMat: THREE.MeshBasicMaterial;
  side: number;
  baseAngleZ: number;
  baseAngleX: number;
  sweepSpeed: number;
  phase: number;
  colorIndex: number;
}

interface LanternVisual {
  root: THREE.Group;
  pivot: THREE.Group;
  coreMat: THREE.MeshStandardMaterial;
  haloMat: THREE.MeshBasicMaterial;
  arcMat: THREE.MeshBasicMaterial;
}

interface NarrowRailVisual {
  root: THREE.Group;
  edgeMat: THREE.MeshBasicMaterial;
}

interface CheckpointVisual {
  root: THREE.Group;
  accentMat: THREE.MeshStandardMaterial;
  padGlowMat: THREE.MeshBasicMaterial;
  lampMat: THREE.MeshStandardMaterial;
}

interface ChimeVisual {
  root: THREE.Group;
  swingPivot: THREE.Group;
  bodyMat: THREE.MeshPhysicalMaterial;
  glowMat: THREE.MeshBasicMaterial;
  pulseRing: THREE.Mesh;
  pulseRingMat: THREE.MeshBasicMaterial;
}

interface TrickGateVisual {
  root: THREE.Group;
  ringGroup: THREE.Group;
  outerSpinGroup: THREE.Group;
  torusMat: THREE.MeshPhysicalMaterial;
  shimmerMat: THREE.MeshBasicMaterial;
  portalMat: THREE.MeshBasicMaterial;
  burstRing: THREE.Mesh;
  burstRingMat: THREE.MeshBasicMaterial;
  labelSprite: THREE.Sprite;
  labelMat: THREE.SpriteMaterial;
  baseColorHex: number;
}

interface ConfettiRibbon {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  vrx: number;
  vry: number;
  vrz: number;
  flutterPhase: number;
  flutterFreq: number;
  scaleX: number;
  scaleY: number;
  life: number;
  maxLife: number;
}

interface MusicNoteParticle {
  sprite: THREE.Sprite;
  velX: number;
  velY: number;
  swayPhase: number;
  life: number;
  maxLife: number;
  baseScale: number;
}

export class SkylineWorld {
  public readonly root = new THREE.Group();
  private readonly buildings: BuildingInstance[] = [];
  private readonly pylons: THREE.Group[] = [];
  private readonly windStreaks: WindStreak[] = [];
  private readonly maxAnisotropy: number;

  private sunsetEnvTexture: THREE.Texture | null = null;
  private nightEnvTexture: THREE.Texture | null = null;
  private activeEnvNight = false;

  private skyMaterial!: THREE.ShaderMaterial;
  private ropeMesh!: THREE.Mesh;
  private ropeMaterial!: THREE.MeshPhysicalMaterial;
  private ropeTexture!: THREE.Texture;
  private ropeNormalTexture!: THREE.Texture;
  private ropeRoughTexture!: THREE.Texture;

  // 3D Instanced slanted rain streaks + rope splash droplets
  private rainInstanced!: THREE.InstancedMesh;
  private readonly rainDrops: RainDrop[] = [];
  private rainMaterial!: THREE.MeshBasicMaterial;
  private readonly rainDummy = new THREE.Object3D();
  private readonly ropeSplashes: RopeSplash[] = [];
  private readonly splashGeo = new THREE.SphereGeometry(0.032, 6, 6);
  private splashTimer = 0;

  // 3D Instanced Celebratory Confetti Explosions (zero runtime allocations / single draw call)
  private confettiInstanced!: THREE.InstancedMesh;
  private readonly confettiPool: ConfettiRibbon[] = [];
  private readonly confettiDummy = new THREE.Object3D();
  private readonly confettiColor = new THREE.Color();
  private confettiCursor = 0;
  private confettiActiveCount = 0;

  // Night mode & Celebratory Skyline elements: city lights far below, shooting stars, fireworks & neon laser beams
  private cityLightsPoints!: THREE.Points;
  private cityLightsMat!: THREE.PointsMaterial;
  private readonly shootingStars: ShootingStar[] = [];
  private readonly fireworks: FireworkBurst[] = [];
  private readonly celebrationLasers: CelebrationLaser[] = [];
  private fireworkTimer = 1.4;
  private celebrationTimer = 0;
  private celebrationMaxDuration = 1;
  private celebrationVolleyTimer = 0;
  private celebrationIntensity = 1;
  private onFireworkBurst?: (celebratory?: boolean) => void;

  // Stunt obstacle, musical chime & checkpoint visuals
  private lanternVisuals = new Map<number, LanternVisual>();
  private narrowRailVisuals = new Map<number, NarrowRailVisual>();
  private checkpointVisuals = new Map<number, CheckpointVisual>();
  private chimeVisuals = new Map<number, ChimeVisual>();
  private trickGateVisuals = new Map<number, TrickGateVisual>();
  private trickGateLabelTextures = new Map<string, THREE.CanvasTexture>();
  private readonly noteParticles: MusicNoteParticle[] = [];
  private noteTextures: THREE.CanvasTexture[] = [];
  private sharedRoofMat: THREE.MeshStandardMaterial | null = null;
  private sharedTowerMat: THREE.MeshStandardMaterial | null = null;
  private readonly steelMat = new THREE.MeshStandardMaterial({
    color: 0x3b3c4f,
    roughness: 0.24,
    metalness: 0.88,
    envMapIntensity: 1.6,
  });
  private readonly railSteelMat = new THREE.MeshPhysicalMaterial({
    color: 0xd8e8ff,
    roughness: 0.14,
    metalness: 0.96,
    clearcoat: 0.72,
    clearcoatRoughness: 0.08,
    envMapIntensity: 2.0,
  });

  private dustPoints!: THREE.Points;
  private dustBaseY!: Float32Array;
  private dustPhases!: Float32Array;
  private ropeGlintPoints!: THREE.Points;
  private ropeGlintMat!: THREE.PointsMaterial;
  private ropeGlintZ!: Float32Array;
  private hazePlanes: THREE.Mesh[] = [];
  private hazeMaterials: THREE.ShaderMaterial[] = [];
  private sunLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private rimLight!: THREE.DirectionalLight;
  private stackRimLight!: THREE.DirectionalLight;
  private bounceLight!: THREE.DirectionalLight;
  private lightningLight!: THREE.DirectionalLight;
  private lightningBoltLine!: THREE.LineSegments;
  private lightningBoltMat!: THREE.LineBasicMaterial;
  private lightningBoltTimer = 0;
  private lightningBoltMaxDur = 0.34;
  private readonly shadowMapRes: number;

  // Palette interpolation colors
  private readonly fogColorSunset = new THREE.Color(0x6b3256);
  private readonly fogColorRain = new THREE.Color(0x162033);
  private readonly fogColorNight = new THREE.Color(0x0c0a28);

  private readonly sunColorSunset = new THREE.Color(0xffbe78);
  private readonly sunColorRain = new THREE.Color(0x7fa4d6);
  private readonly sunColorNight = new THREE.Color(0x88b4ff);

  private readonly hemiSkySunset = new THREE.Color(0xffc694);
  private readonly hemiSkyRain = new THREE.Color(0x5d7ca8);
  private readonly hemiSkyNight = new THREE.Color(0x6e85ff);

  private readonly hemiGroundSunset = new THREE.Color(0x452652);
  private readonly hemiGroundNight = new THREE.Color(0x2e0f3d);

  private readonly rimColorSunset = new THREE.Color(0x9ed2ff);
  private readonly rimColorRain = new THREE.Color(0x63d2ff);
  private readonly rimColorNight = new THREE.Color(0xff3ed8);

  private readonly stackRimColorSunset = new THREE.Color(0xffd07d);
  private readonly stackRimColorNight = new THREE.Color(0x40f5ff);

  private readonly bounceColorSunset = new THREE.Color(0xff8e53);
  private readonly bounceColorNight = new THREE.Color(0x00e5ff);

  private readonly tmpColorA = new THREE.Color();

  private readonly corridorLength = 260;
  private readonly pylonSpacing = 52;

  constructor(
    private readonly scene: THREE.Scene,
    renderer: THREE.WebGLRenderer,
    options?: { onFireworkBurst?: (celebratory?: boolean) => void }
  ) {
    this.onFireworkBurst = options?.onFireworkBurst;
    this.maxAnisotropy = Math.min(16, renderer.capabilities.getMaxAnisotropy());
    const isCoarsePointer = window.matchMedia?.('(pointer: coarse)').matches ?? false;
    this.shadowMapRes =
      !isCoarsePointer && renderer.capabilities.maxTextureSize >= 4096 ? 4096 : 2048;
    this.scene.add(this.root);
    this.setupEnvironmentMap(renderer);
    this.setupLighting();
    this.setupSkyDome();
    this.setupLightningBolt();
    this.setupAtmosphericHaze();
    this.setupRope();
    this.setupRopeGlints();
    this.setupCitySkyline();
    this.setupCityLightsBelow();
    this.setupPylons();
    this.setupWindStreaks();
    this.setupRainAndDust();
    this.setupShootingStars();
    this.setupCelebrationLasers();
  }

  private buildEnvMapTexture(pmrem: THREE.PMREMGenerator, isNight: boolean): THREE.Texture {
    const envScene = new THREE.Scene();
    const envGeo = new THREE.SphereGeometry(20, 32, 20);
    const envMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: isNight
        ? `
        varying vec3 vDir;
        void main() {
          float h = clamp(vDir.y * 0.5 + 0.5, 0.0, 1.0);
          vec3 ground = vec3(0.06, 0.02, 0.14);
          vec3 low = vec3(0.18, 0.06, 0.38);
          vec3 mid = vec3(0.05, 0.05, 0.20);
          vec3 top = vec3(0.015, 0.02, 0.07);
          vec3 col = mix(ground, low, smoothstep(0.32, 0.50, h));
          col = mix(col, mid, smoothstep(0.49, 0.68, h));
          col = mix(col, top, smoothstep(0.66, 0.94, h));
          float band = exp(-abs(vDir.y - 0.02) * 14.0);
          col += mix(vec3(0.0, 1.4, 1.8), vec3(1.6, 0.18, 1.15), 0.5 + 0.5 * sin(vDir.x * 4.0)) * band * 0.65;
          vec3 moonDir = normalize(vec3(0.28, 0.36, -0.89));
          float m = max(dot(normalize(vDir), moonDir), 0.0);
          col += vec3(0.75, 0.92, 1.0) * pow(m, 18.0) * 2.2;
          gl_FragColor = vec4(col, 1.0);
        }
      `
        : `
        varying vec3 vDir;
        void main() {
          float h = clamp(vDir.y * 0.5 + 0.5, 0.0, 1.0);
          vec3 ground = vec3(0.20, 0.09, 0.19);
          vec3 low = vec3(1.15, 0.50, 0.24);
          vec3 mid = vec3(0.48, 0.20, 0.52);
          vec3 top = vec3(0.08, 0.10, 0.34);
          vec3 col = mix(ground, low, smoothstep(0.34, 0.50, h));
          col = mix(col, mid, smoothstep(0.48, 0.67, h));
          col = mix(col, top, smoothstep(0.64, 0.92, h));
          vec3 sunDir = normalize(vec3(-0.34, 0.23, -0.91));
          float s = max(dot(normalize(vDir), sunDir), 0.0);
          col += vec3(1.4, 0.96, 0.55) * pow(s, 14.0) * 2.4;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    envScene.add(new THREE.Mesh(envGeo, envMat));

    const panelDefs = isNight
      ? [
          { pos: [7, 5, -9], color: 0x5cf2ff, scale: [9, 3.2] },
          { pos: [-8, 6, 8], color: 0xff4fd8, scale: [8, 3.2] },
          { pos: [8, 2, 7], color: 0x9b6bff, scale: [7, 3.0] },
          { pos: [0, 11, -3], color: 0xd6eeff, scale: [10, 4.0] },
        ]
      : [
          { pos: [6, 5, -10], color: 0xffd58f, scale: [9, 3.8] },
          { pos: [-8, 6, 8], color: 0x8fd6ff, scale: [8, 3.5] },
          { pos: [8, 2, 6], color: 0xff9b6b, scale: [7, 3.2] },
          { pos: [0, 11, -2], color: 0xfff0d8, scale: [10, 4.0] },
        ];

    const panelGeo = new THREE.PlaneGeometry(1, 1);
    const panelMats: THREE.Material[] = [];
    for (const p of panelDefs) {
      const mat = new THREE.MeshBasicMaterial({ color: p.color, side: THREE.DoubleSide });
      panelMats.push(mat);
      const mesh = new THREE.Mesh(panelGeo, mat);
      mesh.scale.set(p.scale[0], p.scale[1], 1);
      mesh.position.set(p.pos[0], p.pos[1], p.pos[2]);
      mesh.lookAt(0, 0, 0);
      envScene.add(mesh);
    }

    const envRT = pmrem.fromScene(envScene, 0.025);
    envGeo.dispose();
    envMat.dispose();
    panelGeo.dispose();
    for (const m of panelMats) m.dispose();
    return envRT.texture;
  }

  private setupEnvironmentMap(renderer: THREE.WebGLRenderer): void {
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    this.sunsetEnvTexture = this.buildEnvMapTexture(pmrem, false);
    this.nightEnvTexture = this.buildEnvMapTexture(pmrem, true);
    this.scene.environment = this.sunsetEnvTexture;
    this.scene.environmentIntensity = 1.15;
    pmrem.dispose();
  }

  private setupLighting(): void {
    this.scene.fog = new THREE.FogExp2(this.fogColorSunset.getHex(), 0.0052);

    this.hemiLight = new THREE.HemisphereLight(0xffc694, 0x452652, 1.48);
    this.scene.add(this.hemiLight);

    // Ultra-crisp 4096x4096 (or 2048x2048 on mobile) PCF shadow-casting key light with tight frustum around chef & plates
    this.sunLight = new THREE.DirectionalLight(0xffbe78, 3.25);
    this.sunLight.position.set(14, 21, -34);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(this.shadowMapRes, this.shadowMapRes);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 62;
    const d = 7.2;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.00018;
    this.sunLight.shadow.normalBias = 0.011;
    this.sunLight.shadow.radius = 1.65;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Sculpting left-rear rim light (crisp twilight sky edge in Sunset, electric neon magenta in Night)
    this.rimLight = new THREE.DirectionalLight(0x9ed2ff, 2.35);
    this.rimLight.position.set(-13, 10.5, 13);
    this.scene.add(this.rimLight);

    // Sculpting right-rear golden rim light so chef lapels, face, tray & porcelain plates pop crisply against skyline
    this.stackRimLight = new THREE.DirectionalLight(0xffd07d, 2.05);
    this.stackRimLight.position.set(11.5, 8.2, 10.5);
    this.scene.add(this.stackRimLight);

    // Upward city bounce light (warm amber in Sunset, electric cyan in Night)
    this.bounceLight = new THREE.DirectionalLight(0xff8e53, 0.92);
    this.bounceLight.position.set(4, -12, 8);
    this.scene.add(this.bounceLight);

    // Storm lightning flash light
    this.lightningLight = new THREE.DirectionalLight(0xd8eeff, 0);
    this.lightningLight.position.set(-22, 32, -18);
    this.scene.add(this.lightningLight);
  }

  private setupSkyDome(): void {
    const geo = new THREE.SphereGeometry(280, 48, 32);
    this.skyMaterial = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uRain: { value: 0.0 },
        uNight: { value: 0.0 },
        uTime: { value: 0.0 },
        uLightning: { value: 0.0 },
        uSunDir: { value: new THREE.Vector3(-0.34, 0.23, -0.91).normalize() },
        uMoonDir: { value: new THREE.Vector3(0.28, 0.36, -0.89).normalize() },
      },
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uRain;
        uniform float uNight;
        uniform float uTime;
        uniform float uLightning;
        uniform vec3 uSunDir;
        uniform vec3 uMoonDir;
        varying vec3 vWorldDir;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }

        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
            mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }

        float fbm(vec2 p) {
          float v = 0.0;
          float a = 0.5;
          for (int i = 0; i < 4; i++) {
            v += a * noise(p);
            p = p * 2.05 + vec2(1.7, 9.2);
            a *= 0.5;
          }
          return v;
        }

        void main() {
          vec3 dir = normalize(vWorldDir);
          float h = clamp(dir.y * 0.5 + 0.5, 0.0, 1.0);

          // 1) Rich Golden-Hour Sunset gradient (amber horizon -> rose-violet mid -> deep indigo zenith)
          vec3 sunsetLow  = vec3(1.0, 0.44, 0.20);
          vec3 sunsetMid  = vec3(0.58, 0.18, 0.46);
          vec3 sunsetTop  = vec3(0.07, 0.06, 0.23);
          vec3 sunsetCol  = mix(sunsetLow, sunsetMid, smoothstep(0.47, 0.65, h));
          sunsetCol       = mix(sunsetCol, sunsetTop, smoothstep(0.60, 0.90, h));

          // 2) Neon Cyberpunk Night gradient
          vec3 nightLow   = vec3(0.12, 0.035, 0.25);
          vec3 nightMid   = vec3(0.03, 0.025, 0.13);
          vec3 nightTop   = vec3(0.01, 0.01, 0.045);
          vec3 nightCol   = mix(nightLow, nightMid, smoothstep(0.47, 0.66, h));
          nightCol        = mix(nightCol, nightTop, smoothstep(0.62, 0.92, h));

          vec3 baseSky = mix(sunsetCol, nightCol, uNight);

          // 3) Moody storm gradient
          vec3 rainLow    = mix(vec3(0.14, 0.20, 0.31), vec3(0.07, 0.08, 0.18), uNight);
          vec3 rainMid    = vec3(0.06, 0.09, 0.18);
          vec3 rainTop    = vec3(0.02, 0.03, 0.08);
          vec3 rainCol    = mix(rainLow, rainMid, smoothstep(0.46, 0.68, h));
          rainCol         = mix(rainCol, rainTop, smoothstep(0.64, 0.94, h));

          vec3 col = mix(baseSky, rainCol, uRain * 0.88);

          // Sunset sun disc + multi-layered volumetric Mie halo + subtle crepuscular rays + anamorphic lens streak
          float sunVis = (1.0 - uNight) * (1.0 - uRain * 0.85);
          float sunDot = max(dot(dir, uSunDir), 0.0);
          col += vec3(1.0, 0.56, 0.22) * pow(sunDot, 3.2) * 0.34 * sunVis;
          col += vec3(1.0, 0.76, 0.38) * pow(sunDot, 16.0) * 0.68 * sunVis;
          col += vec3(1.0, 0.92, 0.72) * pow(sunDot, 96.0) * 0.95 * sunVis;
          col += vec3(1.0, 0.98, 0.88) * smoothstep(0.9964, 0.9988, sunDot) * 2.1 * sunVis;

          // Subtle radial crepuscular light shafts + horizontal anamorphic lens flare around sun
          vec3 sunRight = normalize(cross(vec3(0.0, 1.0, 0.0), uSunDir));
          vec3 sunUp = cross(uSunDir, sunRight);
          vec2 sunPlane = vec2(dot(dir, sunRight), dot(dir, sunUp));
          float sunAng = atan(sunPlane.y, sunPlane.x);
          float rays = pow(0.5 + 0.5 * sin(sunAng * 12.0 + uTime * 0.18), 3.0) * 0.65
                     + pow(0.5 + 0.5 * sin(sunAng * 7.0 - uTime * 0.11), 2.0) * 0.35;
          col += vec3(1.0, 0.74, 0.40) * rays * pow(sunDot, 7.0) * 0.24 * sunVis;
          float anamorphic = exp(-abs(sunPlane.y) * 28.0) * exp(-abs(sunPlane.x) * 2.4) * smoothstep(0.55, 0.98, sunDot);
          col += vec3(1.0, 0.80, 0.52) * anamorphic * 0.42 * sunVis;

          // Cyberpunk glowing moon + atmospheric cyan/violet corona + subtle lunar lens streak
          float moonVis = uNight * (1.0 - uRain * 0.65);
          float moonDot = max(dot(dir, uMoonDir), 0.0);
          col += vec3(0.32, 0.72, 1.0) * pow(moonDot, 5.5) * 0.24 * moonVis;
          col += vec3(0.65, 0.88, 1.0) * pow(moonDot, 32.0) * 0.52 * moonVis;
          col += vec3(0.95, 0.98, 1.0) * smoothstep(0.9974, 0.9990, moonDot) * 1.75 * moonVis;

          // Procedural twinkling starfield in Night Mode
          if (uNight > 0.05 && dir.y > 0.03) {
            vec2 starUv = dir.xz / (dir.y + 0.35) * 44.0;
            vec2 cell = floor(starUv);
            vec2 frac = fract(starUv) - 0.5;
            float rnd = hash(cell);
            if (rnd > 0.85) {
              float d = length(frac);
              float twinkle = 0.55 + 0.45 * sin(uTime * (2.2 + rnd * 5.0) + rnd * 40.0);
              float star = smoothstep(0.14, 0.015, d) * twinkle * smoothstep(0.03, 0.22, dir.y);
              vec3 starTint = mix(vec3(0.75, 0.92, 1.0), vec3(1.0, 0.82, 0.98), fract(rnd * 13.7));
              col += starTint * star * uNight * (1.0 - uRain * 0.85) * 1.4;
            }
          }

          // Volumetric-style drifting backlit clouds with golden silver-lining
          if (dir.y > 0.01) {
            vec2 cloudUv = dir.xz / (dir.y + 0.22) * 1.35 + vec2(uTime * 0.018, -uTime * 0.012);
            float n = fbm(cloudUv);
            float cloudThresh = mix(0.50, 0.34, uRain);
            float cloudMask = smoothstep(cloudThresh, cloudThresh + 0.26, n) * smoothstep(0.01, 0.16, dir.y) * smoothstep(0.92, 0.35, dir.y);
            float silverLining = smoothstep(cloudThresh, cloudThresh + 0.14, n) * (1.0 - smoothstep(cloudThresh + 0.14, cloudThresh + 0.30, n));

            vec3 sunsetCloudBase = vec3(0.42, 0.16, 0.34);
            vec3 sunsetCloudLit  = vec3(1.0, 0.72, 0.40);
            vec3 sunsetCloudCol  = mix(sunsetCloudBase, sunsetCloudLit, pow(sunDot, 2.6) * 0.85 + (1.0 - n) * 0.35);
            sunsetCloudCol      += vec3(1.0, 0.86, 0.58) * silverLining * pow(sunDot, 3.0) * 0.55;

            vec3 nightCloudBase  = vec3(0.05, 0.04, 0.14);
            vec3 nightCloudLit   = vec3(0.32, 0.12, 0.48);
            vec3 nightCloudCol   = mix(nightCloudBase, nightCloudLit, pow(moonDot, 3.0) * 0.7 + (1.0 - n) * 0.4);

            vec3 clearCloudCol   = mix(sunsetCloudCol, nightCloudCol, uNight);

            vec3 stormCloudBase  = vec3(0.06, 0.09, 0.15);
            vec3 stormCloudLit   = vec3(0.24, 0.32, 0.46);
            vec3 stormCloudCol   = mix(stormCloudBase, stormCloudLit, n * 0.5);
            stormCloudCol       += vec3(0.75, 0.88, 1.0) * uLightning * (0.45 + 0.9 * smoothstep(0.55, 0.85, n));

            vec3 finalCloudCol = mix(clearCloudCol, stormCloudCol, uRain);
            col = mix(col, finalCloudCol, cloudMask * mix(0.64, 0.88, uRain));
          }

          // Layered horizon mist band (warm golden-apricot sunset vs electric neon cyan-magenta mist)
          float band = exp(-abs(dir.y - 0.015) * 13.0) * (0.42 - uRain * 0.16);
          vec3 neonHorizon = mix(vec3(0.10, 0.84, 1.0), vec3(1.0, 0.22, 0.78), 0.5 + 0.5 * sin(dir.x * 3.0 + uTime * 0.3));
          vec3 clearHorizon = mix(vec3(1.0, 0.56, 0.24), neonHorizon, uNight);
          col += mix(clearHorizon, vec3(0.28, 0.42, 0.64), uRain * 0.7) * band;

          // Global sky flash during storm lightning
          col += vec3(0.48, 0.62, 0.90) * uLightning * 0.58;

          // Lower city glow haze
          if (dir.y < 0.0) {
            vec3 sunsetCityGlow = vec3(0.34, 0.14, 0.26);
            vec3 nightCityGlow  = vec3(0.11, 0.045, 0.24);
            vec3 cityGlow = mix(mix(sunsetCityGlow, nightCityGlow, uNight), vec3(0.05, 0.08, 0.15), uRain * 0.65);
            col = mix(col, cityGlow, clamp(-dir.y * 2.1, 0.0, 1.0));
          }

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const dome = new THREE.Mesh(geo, this.skyMaterial);
    dome.renderOrder = -10;
    this.root.add(dome);
  }

  private setupLightningBolt(): void {
    // 28 line segments (56 vertices): main jagged vertical bolt + 3 branching forks in the storm sky
    const positions = new Float32Array(56 * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.lightningBoltMat = new THREE.LineBasicMaterial({
      color: 0xe6f7ff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.lightningBoltLine = new THREE.LineSegments(geo, this.lightningBoltMat);
    this.lightningBoltLine.visible = false;
    this.lightningBoltLine.frustumCulled = false;
    this.lightningBoltLine.renderOrder = -1;
    this.root.add(this.lightningBoltLine);
  }

  public triggerLightningBolt(boltSide = 1, intensity = 1.0): void {
    const side = boltSide < 0 ? -1 : 1;
    const posAttr = this.lightningBoltLine.geometry.getAttribute('position') as THREE.BufferAttribute;
    const arr = posAttr.array as Float32Array;
    arr.fill(0);

    const startX = side * (22 + Math.random() * 24);
    const startY = 64 + Math.random() * 14;
    const endY = -6;
    const zPos = -78 - Math.random() * 44;

    const mainSegs = 16;
    let curX = startX;
    let curY = startY;
    let vIdx = 0;

    const writeSeg = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) => {
      if (vIdx + 6 > arr.length) return;
      arr[vIdx++] = x0;
      arr[vIdx++] = y0;
      arr[vIdx++] = z0;
      arr[vIdx++] = x1;
      arr[vIdx++] = y1;
      arr[vIdx++] = z1;
    };

    const branchOrigins: Array<{ x: number; y: number }> = [];
    for (let i = 1; i <= mainSegs; i++) {
      const t = i / mainSegs;
      const nextY = startY + (endY - startY) * t;
      const jitter = (Math.random() - 0.5) * 6.8;
      const nextX = curX + jitter - side * 0.45;
      writeSeg(curX, curY, zPos, nextX, nextY, zPos);
      if (i === 4 || i === 8 || i === 11) {
        branchOrigins.push({ x: nextX, y: nextY });
      }
      curX = nextX;
      curY = nextY;
    }

    // Add 3 jagged branching forks off the main bolt
    for (let b = 0; b < branchOrigins.length; b++) {
      let bx = branchOrigins[b].x;
      let by = branchOrigins[b].y;
      const bDir = b % 2 === 0 ? -side : side;
      for (let s = 0; s < 4; s++) {
        const nx = bx + bDir * (2.6 + Math.random() * 3.4);
        const ny = by - (3.2 + Math.random() * 3.5);
        writeSeg(bx, by, zPos, nx, ny, zPos);
        bx = nx;
        by = ny;
      }
    }

    posAttr.needsUpdate = true;
    this.lightningBoltMaxDur = 0.28 + Math.min(0.14, intensity * 0.1);
    this.lightningBoltTimer = this.lightningBoltMaxDur;
    this.lightningBoltLine.visible = true;
    this.lightningLight.position.set(side * 28, 34, -22);
  }

  private setupAtmosphericHaze(): void {
    // Layered volumetric-style atmospheric mist veils in the canyon & far skyline for genuine depth separation
    const layerDefs = [
      { z: -68, y: -6, w: 160, h: 48, opacity: 0.16 },
      { z: -135, y: 2, w: 230, h: 72, opacity: 0.22 },
      { z: -200, y: 8, w: 300, h: 96, opacity: 0.28 },
    ];

    for (let i = 0; i < layerDefs.length; i++) {
      const def = layerDefs[i];
      const mat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.NormalBlending,
        uniforms: {
          uColor: { value: new THREE.Color(0xff965e) },
          uOpacity: { value: def.opacity },
          uTime: { value: 0 },
          uSeed: { value: i * 1.7 + 0.5 },
        },
        vertexShader: `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform vec3 uColor;
          uniform float uOpacity;
          uniform float uTime;
          uniform float uSeed;
          varying vec2 vUv;
          void main() {
            // Soft bell-curve vertical mist band + gentle horizontal drift
            float vert = smoothstep(0.0, 0.35, vUv.y) * (1.0 - smoothstep(0.45, 1.0, vUv.y));
            float horiz = smoothstep(0.0, 0.22, vUv.x) * (1.0 - smoothstep(0.78, 1.0, vUv.x));
            float wave = 0.85 + 0.15 * sin(vUv.x * 7.0 + uTime * 0.28 + uSeed);
            float alpha = vert * horiz * wave * uOpacity;
            gl_FragColor = vec4(uColor, alpha);
          }
        `,
      });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(def.w, def.h), mat);
      mesh.position.set(0, def.y, def.z);
      mesh.renderOrder = -2;
      this.root.add(mesh);
      this.hazePlanes.push(mesh);
      this.hazeMaterials.push(mat);
    }
  }

  private setupRope(): void {
    const ropePbr = createBraidedCablePbr(this.maxAnisotropy);
    this.ropeTexture = ropePbr.map;
    this.ropeNormalTexture = ropePbr.normalMap;
    this.ropeRoughTexture = ropePbr.roughnessMap;

    this.ropeMaterial = new THREE.MeshPhysicalMaterial({
      map: this.ropeTexture,
      normalMap: this.ropeNormalTexture,
      normalScale: new THREE.Vector2(1.55, 1.55),
      roughnessMap: this.ropeRoughTexture,
      roughness: 0.4,
      metalness: 0.82,
      clearcoat: 0.32,
      clearcoatRoughness: 0.12,
      envMapIntensity: 1.9,
    });

    const ropeGeo = new THREE.CylinderGeometry(0.068, 0.068, 280, 28, 1, true);
    ropeGeo.rotateX(Math.PI / 2);
    this.ropeMesh = new THREE.Mesh(ropeGeo, this.ropeMaterial);
    this.ropeMesh.position.set(0, -0.068, -110);
    this.ropeMesh.receiveShadow = true;
    this.root.add(this.ropeMesh);
  }

  private setupRopeGlints(): void {
    // Subtle traveling metallic specular sparkles glinting along the braided tightrope cable
    const glintCount = 42;
    const positions = new Float32Array(glintCount * 3);
    this.ropeGlintZ = new Float32Array(glintCount);
    for (let i = 0; i < glintCount; i++) {
      const z = -i * 2.2 - Math.random() * 1.6;
      this.ropeGlintZ[i] = z;
      positions[i * 3] = (Math.random() - 0.5) * 0.09;
      positions[i * 3 + 1] = -0.005 + (Math.random() - 0.5) * 0.025;
      positions[i * 3 + 2] = z;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    this.ropeGlintMat = new THREE.PointsMaterial({
      color: 0xffe4a8,
      map: this.getFireworkSparkTexture(),
      size: 0.16,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.ropeGlintPoints = new THREE.Points(geo, this.ropeGlintMat);
    this.ropeGlintPoints.frustumCulled = false;
    this.root.add(this.ropeGlintPoints);
  }

  private setupCitySkyline(): void {
    const facadePbr = createBuildingFacadePbr(this.maxAnisotropy);
    const microPbr = createMicroDetailPbr(this.maxAnisotropy);

    const roofMat = new THREE.MeshStandardMaterial({
      map: microPbr.roofMap,
      normalMap: microPbr.roofNormal,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: microPbr.roofRoughness,
      color: 0x383148,
      roughness: 0.86,
      metalness: 0.18,
      envMapIntensity: 0.8,
    });
    this.sharedRoofMat = roofMat;

    const cpFacadeMap = facadePbr.map.clone();
    cpFacadeMap.repeat.set(2, 5);
    cpFacadeMap.needsUpdate = true;
    const cpFacadeNormal = facadePbr.normalMap.clone();
    cpFacadeNormal.repeat.set(2, 5);
    cpFacadeNormal.needsUpdate = true;
    const cpFacadeEmissive = facadePbr.emissiveMap.clone();
    cpFacadeEmissive.repeat.set(2, 5);
    cpFacadeEmissive.needsUpdate = true;
    this.sharedTowerMat = new THREE.MeshStandardMaterial({
      map: cpFacadeMap,
      normalMap: cpFacadeNormal,
      normalScale: new THREE.Vector2(1.1, 1.1),
      color: 0x38324c,
      roughness: 0.45,
      metalness: 0.48,
      emissive: new THREE.Color(0xffb35c),
      emissiveMap: cpFacadeEmissive,
      emissiveIntensity: 0.55,
      envMapIntensity: 1.35,
    });
    const trimMetalMat = new THREE.MeshStandardMaterial({
      color: 0x5a6078,
      roughness: 0.3,
      metalness: 0.88,
      envMapIntensity: 1.25,
    });
    const hvacMat = new THREE.MeshStandardMaterial({
      color: 0x52566b,
      roughness: 0.45,
      metalness: 0.65,
      envMapIntensity: 1.25,
    });
    const woodTankMat = new THREE.MeshStandardMaterial({
      color: 0x6b4735,
      roughness: 0.82,
      metalness: 0.08,
    });
    const spireMat = new THREE.MeshStandardMaterial({
      color: 0xb4bccf,
      roughness: 0.22,
      metalness: 0.92,
      envMapIntensity: 1.75,
    });

    const beaconMat = new THREE.MeshStandardMaterial({
      color: 0xff3b3b,
      emissive: new THREE.Color(0xff2a2a),
      emissiveIntensity: 2.2,
      roughness: 0.2,
    });
    const cyberpunkNeonPalette = [0x00f5ff, 0xff2bd6, 0x9b5dff, 0xffb830];
    const sunsetTintPalette = [0xf2e6e0, 0xe4dbe8, 0xd8e2f2, 0xf2e0ce];

    let seed = 4242;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const buildingCount = 52;
    for (let i = 0; i < buildingCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const tier = i % 3;
      const xDist = tier === 0 ? 11.4 + rand() * 7.5 : tier === 1 ? 23 + rand() * 14 : 42 + rand() * 24;
      const x = side * xDist;
      const z = -((i / buildingCount) * this.corridorLength) + 25;

      const width = 6 + rand() * 9;
      const depth = 6 + rand() * 10;
      const height = tier === 0 ? 36 + rand() * 30 : tier === 1 ? 46 + rand() * 44 : 62 + rand() * 58;
      const topY = -4 + (rand() - 0.35) * (tier === 0 ? 18 : 34);

      const group = new THREE.Group();
      group.position.set(x, topY - height * 0.5, z);

      const repX = Math.max(1, Math.round(width / 5.2));
      const repY = Math.max(2, Math.round(height / 7.5));

      const mapClone = facadePbr.map.clone();
      mapClone.repeat.set(repX, repY);
      mapClone.needsUpdate = true;

      const normalClone = facadePbr.normalMap.clone();
      normalClone.repeat.set(repX, repY);
      normalClone.needsUpdate = true;

      const roughClone = facadePbr.roughnessMap.clone();
      roughClone.repeat.set(repX, repY);
      roughClone.needsUpdate = true;

      const metalClone = facadePbr.metalnessMap.clone();
      metalClone.repeat.set(repX, repY);
      metalClone.needsUpdate = true;

      const emissiveClone = facadePbr.emissiveMap.clone();
      emissiveClone.repeat.set(repX, repY);
      emissiveClone.needsUpdate = true;

      const neonHex = cyberpunkNeonPalette[i % cyberpunkNeonPalette.length];
      const sunsetColor = new THREE.Color(tier === 2 ? 0xa996ba : sunsetTintPalette[i % sunsetTintPalette.length]);
      const nightColor = new THREE.Color(tier === 2 ? 0x1a1533 : 0x241d42);
      const sunsetEmissive = new THREE.Color(0xff9f4a);
      const nightEmissive = new THREE.Color(neonHex);
      const baseEmissiveIntensity = tier === 0 ? 0.34 : 0.24;

      const bldgMat = new THREE.MeshStandardMaterial({
        map: mapClone,
        normalMap: normalClone,
        normalScale: new THREE.Vector2(1.22, 1.22),
        roughnessMap: roughClone,
        metalnessMap: metalClone,
        roughness: 1.0,
        metalness: 1.0,
        envMapIntensity: 1.42,
        color: sunsetColor.clone(),
        emissive: sunsetEmissive.clone(),
        emissiveMap: emissiveClone,
        emissiveIntensity: baseEmissiveIntensity,
      });

      const body = new THREE.Mesh(
        new THREE.BoxGeometry(width, height, depth),
        [bldgMat, bldgMat, roofMat, roofMat, bldgMat, bldgMat]
      );
      body.receiveShadow = tier === 0;
      group.add(body);

      const roofY = height * 0.5;
      const parapet = new THREE.Mesh(
        new THREE.BoxGeometry(width + 0.32, 0.44, depth + 0.32),
        roofMat
      );
      parapet.position.y = roofY + 0.16;
      group.add(parapet);

      // Crisp metallic architectural cornice trim along the roofline
      const corniceTrim = new THREE.Mesh(
        new THREE.BoxGeometry(width + 0.42, 0.14, depth + 0.42),
        trimMetalMat
      );
      corniceTrim.position.y = roofY + 0.39;
      group.add(corniceTrim);

      const crownH = 1.6 + rand() * 2.8;
      const crown = new THREE.Mesh(
        new THREE.BoxGeometry(width * 0.58, crownH, depth * 0.58),
        roofMat
      );
      crown.position.y = roofY + crownH * 0.5;
      group.add(crown);

      // Multi-unit rooftop HVAC condenser banks with dark top fan grilles
      if (tier <= 1 && rand() > 0.25) {
        const hvacGroup = new THREE.Group();
        hvacGroup.position.set(width * 0.24, roofY + 0.42, -depth * 0.22);
        const hvacMain = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.88, 1.15), hvacMat);
        hvacMain.position.y = 0.44;
        const fanRing = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.08, 12), trimMetalMat);
        fanRing.position.set(-0.32, 0.9, 0);
        const fanRing2 = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.08, 12), trimMetalMat);
        fanRing2.position.set(0.32, 0.9, 0);
        hvacGroup.add(hvacMain, fanRing, fanRing2);
        if (tier === 0) {
          const duct = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.36, 1.6), trimMetalMat);
          duct.position.set(0, 0.32, 1.15);
          hvacGroup.add(duct);
        }
        group.add(hvacGroup);
      }

      // Secondary rooftop antenna array / communication dish on near & mid buildings
      if (tier <= 1 && rand() > 0.42) {
        const antGroup = new THREE.Group();
        antGroup.position.set(-width * 0.28, roofY + 0.42, -depth * 0.24);
        const mastH = 3.2 + rand() * 3.4;
        const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.08, mastH, 6), spireMat);
        mast.position.y = mastH * 0.5;
        const crossbar = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.05, 0.05), spireMat);
        crossbar.position.y = mastH * 0.72;
        const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.08, 0.22, 12), trimMetalMat);
        dish.rotation.x = Math.PI * 0.38;
        dish.rotation.z = side * 0.4;
        dish.position.set(0, mastH * 0.48, 0.22);
        antGroup.add(mast, crossbar, dish);
        group.add(antGroup);
      }

      if (tier === 0 && rand() > 0.52) {
        const tankGroup = new THREE.Group();
        tankGroup.position.set(-width * 0.24, roofY + 0.3, depth * 0.22);
        const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.72, 1.1, 8), spireMat);
        stand.position.y = 0.55;
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.72, 1.5, 14), woodTankMat);
        barrel.position.y = 1.8;
        const cap = new THREE.Mesh(new THREE.ConeGeometry(0.8, 0.6, 14), roofMat);
        cap.position.y = 2.85;
        tankGroup.add(stand, barrel, cap);
        group.add(tankGroup);
      }

      const neonStrips: THREE.Mesh[] = [];
      const neonMat = new THREE.MeshStandardMaterial({
        color: neonHex,
        emissive: new THREE.Color(neonHex),
        emissiveIntensity: 1.4,
        roughness: 0.2,
        metalness: 0.1,
        transparent: true,
        opacity: 0.75,
      });

      // Rooftop neon accent strip
      if (rand() > 0.3) {
        const strip = new THREE.Mesh(
          new THREE.BoxGeometry(width * 1.03, 0.26, depth * 1.03),
          neonMat
        );
        strip.position.y = roofY - 0.45;
        group.add(strip);
        neonStrips.push(strip);
      }

      // Vertical cyberpunk neon edge trims & holographic rooftop signs facing the tightrope canyon
      if (tier <= 1 && rand() > 0.38) {
        const edgeX = -side * (width * 0.51);
        const vStrip = new THREE.Mesh(
          new THREE.BoxGeometry(0.16, height * 0.68, 0.2),
          neonMat
        );
        vStrip.position.set(edgeX, height * 0.12, depth * 0.42);
        group.add(vStrip);
        neonStrips.push(vStrip);

        if (tier === 0 && rand() > 0.45) {
          const signHex = cyberpunkNeonPalette[(i + 1) % cyberpunkNeonPalette.length];
          const signMat = new THREE.MeshStandardMaterial({
            color: signHex,
            emissive: new THREE.Color(signHex),
            emissiveIntensity: 1.5,
            roughness: 0.18,
            transparent: true,
            opacity: 0.28,
          });
          const sign = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.2, width * 0.55), signMat);
          sign.position.set(edgeX - side * 0.4, roofY + 1.6, 0);
          group.add(sign);
          neonStrips.push(sign);
        }
      }

      let beacon: THREE.Mesh | undefined;
      if (rand() > 0.32) {
        const spireH = 5.5 + rand() * 10.5;
        const spire = new THREE.Mesh(
          new THREE.CylinderGeometry(0.06, 0.22, spireH, 8),
          spireMat
        );
        spire.position.y = roofY + crownH + spireH * 0.5;
        group.add(spire);

        beacon = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 10), beaconMat.clone());
        beacon.position.y = roofY + crownH + spireH;
        group.add(beacon);
      }

      this.root.add(group);
      this.buildings.push({
        group,
        baseZ: z,
        bldgMat,
        sunsetEmissive,
        nightEmissive,
        sunsetColor,
        nightColor,
        baseEmissiveIntensity,
        neonStrips,
        beacon,
        beaconPhase: rand() * Math.PI * 2,
      });
    }
  }

  private setupCityLightsBelow(): void {
    const count = 420;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const palette = [
      new THREE.Color(0x00f5ff),
      new THREE.Color(0xff2bd6),
      new THREE.Color(0xffc94d),
      new THREE.Color(0x9b5dff),
      new THREE.Color(0xffffff),
    ];

    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 95;
      positions[i * 3 + 1] = -24 - Math.random() * 28;
      positions[i * 3 + 2] = -Math.random() * 210 + 18;

      const c = palette[i % palette.length];
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    this.cityLightsMat = new THREE.PointsMaterial({
      size: 0.55,
      vertexColors: true,
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.cityLightsPoints = new THREE.Points(geo, this.cityLightsMat);
    this.root.add(this.cityLightsPoints);
  }

  private setupShootingStars(): void {
    const tex = this.createWindStreakTexture();
    const geo = new THREE.PlaneGeometry(7.5, 0.24);
    for (let i = 0; i < 6; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: tex,
        color: i % 2 === 0 ? 0xdff8ff : 0xffccf9,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      this.root.add(mesh);
      this.shootingStars.push({
        mesh,
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 1,
        cooldown: 0.8 + Math.random() * 4.5,
      });
    }
  }

  private setupCelebrationLasers(): void {
    // Pre-allocated sweeping volumetric neon laser beams anchored along left/right skyline rooftops
    // so celebration shows trigger with zero runtime allocations or shader recompiles.
    const coreGeo = new THREE.CylinderGeometry(0.11, 0.42, 135, 8, 1, true);
    coreGeo.translate(0, 67.5, 0);
    const glowGeo = new THREE.CylinderGeometry(0.32, 1.45, 135, 10, 1, true);
    glowGeo.translate(0, 67.5, 0);

    const laserPalette = [0x00f5ff, 0xff2bd6, 0xffd166, 0x38ff9c, 0x9b5dff];
    const laserCount = 10;

    for (let i = 0; i < laserCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const depthTier = Math.floor(i / 2);
      const x = side * (16 + depthTier * 4.5);
      const y = -8 + (depthTier % 3) * 3.5;
      const z = -42 - depthTier * 22;

      const pivot = new THREE.Group();
      pivot.position.set(x, y, z);
      pivot.visible = false;

      const hex = laserPalette[i % laserPalette.length];
      const coreMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const glowMat = new THREE.MeshBasicMaterial({
        color: hex,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });

      const coreMesh = new THREE.Mesh(coreGeo, coreMat);
      const glowMesh = new THREE.Mesh(glowGeo, glowMat);
      pivot.add(glowMesh, coreMesh);
      this.root.add(pivot);

      this.celebrationLasers.push({
        pivot,
        coreMat,
        glowMat,
        side,
        baseAngleZ: -side * (0.28 + (depthTier % 3) * 0.14),
        baseAngleX: 0.08 + (depthTier % 2) * 0.1,
        sweepSpeed: 0.95 + (i % 4) * 0.32,
        phase: i * 0.85,
        colorIndex: i % laserPalette.length,
      });
    }
  }

  private setupConfettiSystem(): void {
    const maxConfetti = 320;
    const geo = new THREE.PlaneGeometry(0.14, 0.068);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide,
    });
    this.confettiInstanced = new THREE.InstancedMesh(geo, mat, maxConfetti);
    this.confettiInstanced.frustumCulled = false;
    this.confettiInstanced.visible = false;

    const palette = [0xff2bd6, 0x00f5ff, 0xffd166, 0x38ff9c, 0xff5e3a, 0xa855f7, 0xfff3b0];
    this.confettiDummy.scale.set(0, 0, 0);
    this.confettiDummy.updateMatrix();
    for (let i = 0; i < maxConfetti; i++) {
      this.confettiPool.push({
        active: false,
        x: 0,
        y: -100,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        rx: 0,
        ry: 0,
        rz: 0,
        vrx: 0,
        vry: 0,
        vrz: 0,
        flutterPhase: Math.random() * Math.PI * 2,
        flutterFreq: 5.5 + Math.random() * 5.0,
        scaleX: 1,
        scaleY: 1,
        life: 0,
        maxLife: 1,
      });
      this.confettiInstanced.setMatrixAt(i, this.confettiDummy.matrix);
      this.confettiColor.setHex(palette[i % palette.length]);
      this.confettiInstanced.setColorAt(i, this.confettiColor);
    }
    this.confettiInstanced.instanceMatrix.needsUpdate = true;
    if (this.confettiInstanced.instanceColor) {
      this.confettiInstanced.instanceColor.needsUpdate = true;
    }
    this.root.add(this.confettiInstanced);
  }

  public spawnConfettiExplosion(
    originX = 0,
    originY = 2.0,
    originZ = -0.35,
    count = 90,
    intensity = 1.0
  ): void {
    const palette = [0xff2bd6, 0x00f5ff, 0xffd166, 0x38ff9c, 0xff5e3a, 0xa855f7, 0xffffff];
    const poolLen = this.confettiPool.length;
    if (poolLen === 0) return;

    const spawnCount = Math.min(poolLen, Math.max(24, Math.round(count)));
    for (let i = 0; i < spawnCount; i++) {
      const idx = this.confettiCursor;
      this.confettiCursor = (this.confettiCursor + 1) % poolLen;
      const c = this.confettiPool[idx];
      if (!c.active) {
        c.active = true;
        this.confettiActiveCount += 1;
      }

      const ang = Math.random() * Math.PI * 2;
      const elev = 0.25 + Math.random() * 1.15;
      const spd = (2.8 + Math.random() * 5.4) * intensity;

      c.x = originX + (Math.random() - 0.5) * 0.55;
      c.y = originY + (Math.random() - 0.5) * 0.35;
      c.z = originZ + (Math.random() - 0.5) * 0.55;
      c.vx = Math.cos(ang) * Math.cos(elev) * spd;
      c.vy = (3.4 + Math.sin(elev) * spd * 1.12);
      c.vz = Math.sin(ang) * Math.cos(elev) * spd * 0.72 - 0.4;

      c.rx = Math.random() * Math.PI * 2;
      c.ry = Math.random() * Math.PI * 2;
      c.rz = Math.random() * Math.PI * 2;
      c.vrx = (Math.random() - 0.5) * 15;
      c.vry = (Math.random() - 0.5) * 15;
      c.vrz = (Math.random() - 0.5) * 14;
      c.flutterPhase = Math.random() * Math.PI * 2;
      c.flutterFreq = 5.0 + Math.random() * 5.5;
      c.scaleX = 0.8 + Math.random() * 0.95;
      c.scaleY = 0.75 + Math.random() * 0.9;
      c.maxLife = 2.4 + Math.random() * 1.4;
      c.life = c.maxLife;

      this.confettiColor.setHex(palette[(i + Math.floor(Math.random() * 3)) % palette.length]);
      this.confettiInstanced.setColorAt(idx, this.confettiColor);
    }
    if (this.confettiInstanced.instanceColor) {
      this.confettiInstanced.instanceColor.needsUpdate = true;
    }
    this.confettiInstanced.visible = true;
  }

  public triggerConfettiAndFireworks(
    originX = 0,
    originY = 2.05,
    intensity = 1.0,
    duration = 4.2
  ): void {
    this.spawnConfettiExplosion(originX, originY, -0.35, Math.round(96 * intensity), intensity);
    this.spawnFireworkBurst(true, -1);
    this.spawnFireworkBurst(true, 1);
    if (intensity >= 1.1) {
      this.spawnFireworkBurst(true);
    }
    if (duration > 0) {
      this.celebrationTimer = Math.max(this.celebrationTimer, duration);
      this.celebrationMaxDuration = Math.max(this.celebrationMaxDuration, this.celebrationTimer);
      this.celebrationIntensity = Math.max(this.celebrationIntensity, Math.min(1.6, intensity));
      this.celebrationVolleyTimer = Math.min(this.celebrationVolleyTimer, 0.35);
    }
  }

  public triggerCelebrationShow(duration = 7.5, intensity = 1.0, originX = 0, originY = 2.05): void {
    const dur = Math.max(3.5, Math.min(14, duration));
    this.celebrationTimer = Math.max(this.celebrationTimer, dur);
    this.celebrationMaxDuration = Math.max(this.celebrationMaxDuration, this.celebrationTimer);
    this.celebrationIntensity = Math.max(this.celebrationIntensity, Math.min(1.6, intensity));
    this.celebrationVolleyTimer = 0.05;

    // Launch an immediate opening dual-side neon firework salvo + 3D celebratory confetti explosion!
    this.spawnConfettiExplosion(originX, originY, -0.35, Math.round(125 * Math.min(1.4, intensity)), Math.min(1.3, intensity));
    this.spawnFireworkBurst(true, -1);
    this.spawnFireworkBurst(true, 1);
  }

  public isCelebrationActive(): boolean {
    return this.celebrationTimer > 0 || this.confettiActiveCount > 0;
  }

  private fireworkSparkTexture: THREE.Texture | null = null;

  private getFireworkSparkTexture(): THREE.Texture {
    if (this.fireworkSparkTexture) return this.fireworkSparkTexture;
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d')!;
    const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    grad.addColorStop(0.0, 'rgba(255,255,255,1.0)');
    grad.addColorStop(0.3, 'rgba(255,255,255,0.88)');
    grad.addColorStop(0.65, 'rgba(255,255,255,0.28)');
    grad.addColorStop(1.0, 'rgba(255,255,255,0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    this.fireworkSparkTexture = tex;
    return tex;
  }

  private spawnFireworkBurst(celebratory = false, forcedSide?: -1 | 1): void {
    const particleCount = celebratory ? 92 : 46;
    const positions = new Float32Array(particleCount * 3);
    const colors = new Float32Array(particleCount * 3);
    const velocities = new Float32Array(particleCount * 3);
    const basePositions = new Float32Array(particleCount * 3);

    const side = forcedSide ?? (Math.random() < 0.5 ? -1 : 1);
    const cx = celebratory
      ? side * (9.5 + Math.random() * 21)
      : side * (16 + Math.random() * 28);
    const cy = celebratory
      ? 9.5 + Math.random() * 15.5
      : 14 + Math.random() * 19;
    const cz = celebratory
      ? -40 - Math.random() * 48
      : -78 - Math.random() * 68;

    const palettes = celebratory
      ? [0x00f5ff, 0xff2bd6, 0xffd166, 0x38ff9c, 0xa855f7, 0xff5e3a]
      : [0x00f5ff, 0xff2bd6, 0xffd166, 0x9b5dff, 0x38ff9c];
    const outerIdx = Math.floor(Math.random() * palettes.length);
    const innerIdx = (outerIdx + 1 + Math.floor(Math.random() * (palettes.length - 1))) % palettes.length;
    const color = new THREE.Color(palettes[outerIdx]);
    const innerColor = new THREE.Color(palettes[innerIdx]);

    for (let i = 0; i < particleCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      // Celebratory neon fireworks form a dazzling dual-color double-ring chrysanthemum burst!
      const isInner = celebratory && i % 3 === 0;
      const ringMult = isInner ? 0.54 : 1.0;
      const spd = (celebratory ? 9.8 + Math.random() * 8.2 : 7.5 + Math.random() * 6.5) * ringMult;

      positions[i * 3] = cx;
      positions[i * 3 + 1] = cy;
      positions[i * 3 + 2] = cz;
      basePositions[i * 3] = cx;
      basePositions[i * 3 + 1] = cy;
      basePositions[i * 3 + 2] = cz;

      const c = isInner ? innerColor : color;
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;

      velocities[i * 3] = Math.sin(phi) * Math.cos(theta) * spd;
      velocities[i * 3 + 1] = Math.cos(phi) * spd;
      velocities[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * spd * 0.45;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const mat = new THREE.PointsMaterial({
      color: 0xffffff,
      vertexColors: true,
      map: this.getFireworkSparkTexture(),
      size: celebratory ? 2.95 : 1.75,
      transparent: true,
      opacity: 1.0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const points = new THREE.Points(geo, mat);
    this.root.add(points);
    const maxLife = celebratory ? 2.15 + Math.random() * 0.45 : 1.85;
    this.fireworks.push({
      points,
      velocities,
      basePositions,
      life: maxLife,
      maxLife,
      color,
      celebratory,
    });
    this.onFireworkBurst?.(celebratory);
  }

  private setupPylons(): void {
    const lanternMat = new THREE.MeshBasicMaterial({ color: 0xffd27d });
    const glowMat = new THREE.MeshBasicMaterial({
      color: 0xffb347,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });

    for (let i = 0; i < 5; i++) {
      const pylon = new THREE.Group();
      const z = -i * this.pylonSpacing - 12;
      pylon.position.set(0, 0, z);

      const collar = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.26, 0.55), this.steelMat);
      collar.position.set(0, -0.18, 0);
      pylon.add(collar);

      for (const sx of [-1, 1]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.26, 36, 8), this.steelMat);
        leg.position.set(sx * 1.45, -18.1, 0);
        leg.rotation.z = sx * 0.08;
        pylon.add(leg);

        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.3, 8), this.steelMat);
        post.position.set(sx * 1.8, -0.5, 0);
        pylon.add(post);

        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 10), lanternMat);
        bulb.position.set(sx * 1.8, 0.22, 0);
        pylon.add(bulb);

        const halo = new THREE.Mesh(new THREE.SphereGeometry(0.36, 10, 10), glowMat);
        halo.position.set(sx * 1.8, 0.22, 0);
        pylon.add(halo);
      }

      const bar = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.16, 0.18), this.steelMat);
      bar.position.set(0, -1.15, 0);
      pylon.add(bar);

      this.root.add(pylon);
      this.pylons.push(pylon);
    }
  }

  private createWindStreakTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 16;
    const ctx = canvas.getContext('2d')!;
    const grad = ctx.createLinearGradient(0, 0, 128, 0);
    grad.addColorStop(0.0, 'rgba(255,255,255,0)');
    grad.addColorStop(0.35, 'rgba(255,255,255,0.85)');
    grad.addColorStop(0.7, 'rgba(255,255,255,0.95)');
    grad.addColorStop(1.0, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 16);

    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    return tex;
  }

  private setupWindStreaks(): void {
    const streakTex = this.createWindStreakTexture();
    const geo = new THREE.PlaneGeometry(1.0, 0.085);
    for (let i = 0; i < 32; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: streakTex,
        color: 0xffe4b5,
        transparent: true,
        opacity: 0.0,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const mesh = new THREE.Mesh(geo, mat);
      const streak: WindStreak = {
        mesh,
        x: (Math.random() - 0.5) * 16,
        y: 0.3 + Math.random() * 4.8,
        z: -1.5 - Math.random() * 26,
        speed: 10 + Math.random() * 9,
        length: 2.0 + Math.random() * 2.8,
        phase: Math.random() * Math.PI * 2,
      };
      mesh.scale.set(streak.length, 1, 1);
      mesh.position.set(streak.x, streak.y, streak.z);
      this.root.add(mesh);
      this.windStreaks.push(streak);
    }
  }

  private setupRainAndDust(): void {
    const rainCount = 540;
    const dropGeo = new THREE.CylinderGeometry(0.008, 0.008, 1.0, 4, 1, true);
    this.rainMaterial = new THREE.MeshBasicMaterial({
      color: 0xcbe8ff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this.rainInstanced = new THREE.InstancedMesh(dropGeo, this.rainMaterial, rainCount);
    this.rainInstanced.frustumCulled = false;

    for (let i = 0; i < rainCount; i++) {
      const drop: RainDrop = {
        x: (Math.random() - 0.5) * 20,
        y: Math.random() * 14 - 1,
        z: -Math.random() * 28 + 4,
        speed: 19 + Math.random() * 7,
        length: 0.45 + Math.random() * 0.45,
      };
      this.rainDrops.push(drop);
      this.rainDummy.position.set(drop.x, drop.y, drop.z);
      this.rainDummy.scale.set(1, drop.length, 1);
      this.rainDummy.updateMatrix();
      this.rainInstanced.setMatrixAt(i, this.rainDummy.matrix);
    }
    this.rainInstanced.instanceMatrix.needsUpdate = true;
    this.root.add(this.rainInstanced);

    const dustCount = 190;
    const dustPos = new Float32Array(dustCount * 3);
    this.dustBaseY = new Float32Array(dustCount);
    this.dustPhases = new Float32Array(dustCount);
    for (let i = 0; i < dustCount; i++) {
      dustPos[i * 3] = (Math.random() - 0.5) * 19;
      const by = Math.random() * 8.5 - 1.2;
      dustPos[i * 3 + 1] = by;
      dustPos[i * 3 + 2] = -Math.random() * 36 + 3;
      this.dustBaseY[i] = by;
      this.dustPhases[i] = Math.random() * Math.PI * 2;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    const dustMat = new THREE.PointsMaterial({
      color: 0xffd996,
      map: this.getFireworkSparkTexture(),
      size: 0.16,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.dustPoints = new THREE.Points(dustGeo, dustMat);
    this.root.add(this.dustPoints);
  }

  private spawnRopeSplash(): void {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xd4f0ff,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.splashGeo, mat);
    mesh.position.set((Math.random() - 0.5) * 0.14, 0.02, -Math.random() * 14 + 0.5);
    this.root.add(mesh);
    this.ropeSplashes.push({
      mesh,
      velY: 1.4 + Math.random() * 1.4,
      velX: (Math.random() - 0.5) * 1.6,
      life: 0.28 + Math.random() * 0.16,
      maxLife: 0.42,
    });
  }

  private createLanternVisual(l: LanternObstacleState): LanternVisual {
    const root = new THREE.Group();

    // Overhead support gantry beam + side struts so the swinging lantern feels grounded in the skyline
    const beam = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.14, 0.14), this.steelMat);
    beam.position.set(0, l.pivotHeight + 0.06, 0);
    root.add(beam);

    for (const sx of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.07, 7.5, 6), this.steelMat);
      post.position.set(sx * 2.85, l.pivotHeight - 3.6, 0);
      root.add(post);
    }

    // Translucent warning sway-arc ring segment showing the lantern's exact swing path!
    const arcGeo = new THREE.RingGeometry(
      l.cordLength - 0.055,
      l.cordLength + 0.055,
      28,
      1,
      -Math.PI / 2 - l.maxAngle,
      l.maxAngle * 2
    );
    const arcMat = new THREE.MeshBasicMaterial({
      color: 0xffb347,
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const arcMesh = new THREE.Mesh(arcGeo, arcMat);
    arcMesh.position.set(0, l.pivotHeight, 0);
    root.add(arcMesh);

    // Pivoting pendulum cord + ornate glowing lantern
    const pivot = new THREE.Group();
    pivot.position.set(0, l.pivotHeight, 0);
    root.add(pivot);

    const cord = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.018, l.cordLength - 0.34, 6),
      this.steelMat
    );
    cord.position.set(0, -(l.cordLength - 0.34) * 0.5, 0);
    pivot.add(cord);

    const lanternColors = [0xff6b35, 0xff2bd6, 0x00e5ff, 0xffbe0b];
    const baseHex = lanternColors[l.colorIndex % lanternColors.length];

    const coreMat = new THREE.MeshStandardMaterial({
      color: baseHex,
      emissive: new THREE.Color(baseHex),
      emissiveIntensity: 1.65,
      roughness: 0.25,
      metalness: 0.1,
    });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.24, 0.62, 12), coreMat);
    body.position.set(0, -l.cordLength, 0);
    body.castShadow = true;
    pivot.add(body);

    const capTop = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.31, 0.12, 12), this.steelMat);
    capTop.position.set(0, -l.cordLength + 0.35, 0);
    pivot.add(capTop);

    const capBot = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.12, 0.12, 12), this.steelMat);
    capBot.position.set(0, -l.cordLength - 0.35, 0);
    pivot.add(capBot);

    const haloMat = new THREE.MeshBasicMaterial({
      color: baseHex,
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const halo = new THREE.Mesh(new THREE.SphereGeometry(0.54, 12, 10), haloMat);
    halo.position.set(0, -l.cordLength, 0);
    pivot.add(halo);

    this.root.add(root);
    return { root, pivot, coreMat, haloMat, arcMat };
  }

  private createNarrowRailVisual(r: NarrowRailSectionState): NarrowRailVisual {
    const length = Math.max(2, r.endZ - r.startZ);
    const root = new THREE.Group();

    // Sleek narrow polished steel balance rail slightly raised over the thick rope
    const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.048, length), this.railSteelMat);
    topRail.position.set(0, 0.012, -length * 0.5);
    topRail.receiveShadow = true;
    root.add(topRail);

    // Subtle dark steel under-web (I-beam silhouette)
    const web = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.14, length), this.steelMat);
    web.position.set(0, -0.08, -length * 0.5);
    root.add(web);

    // Bright glowing hazard edge strips on both sides so the player reads the narrow rail from afar
    const edgeMat = new THREE.MeshBasicMaterial({
      color: 0xffb703,
      transparent: true,
      opacity: 0.88,
    });
    for (const sx of [-1, 1]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.016, length), edgeMat);
      strip.position.set(sx * 0.036, 0.024, -length * 0.5);
      root.add(strip);
    }

    // Entry & exit clamp collars with glowing guide beacons
    for (const cz of [0, -length]) {
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.24, 10), this.steelMat);
      collar.rotation.x = Math.PI / 2;
      collar.position.set(0, -0.04, cz);
      root.add(collar);

      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.022, 8, 18), edgeMat);
      ring.position.set(0, 0.01, cz);
      root.add(ring);
    }

    this.root.add(root);
    return { root, edgeMat };
  }

  private updateLanternsAndRails(
    lanterns: LanternObstacleState[],
    narrowRails: NarrowRailSectionState[],
    meters: number,
    nightBlend: number,
    time: number
  ): void {
    const seenLanterns = new Set<number>();
    for (const l of lanterns) {
      seenLanterns.add(l.id);
      let vis = this.lanternVisuals.get(l.id);
      if (!vis) {
        vis = this.createLanternVisual(l);
        this.lanternVisuals.set(l.id, vis);
      }
      const relZ = -(l.z - meters);
      vis.root.visible = relZ < 8 && relZ > -92;
      vis.root.position.set(0, 0, relZ);
      vis.pivot.rotation.z = l.currentAngle;

      const pulse = 1.45 + 0.35 * Math.sin(time * 6 + l.id) + nightBlend * 0.65 + l.hitFlash * 2.5;
      vis.coreMat.emissiveIntensity = pulse;
      vis.haloMat.opacity = 0.26 + nightBlend * 0.16 + l.hitFlash * 0.45;
      vis.arcMat.opacity = relZ > -42 && relZ < 2 ? 0.34 + 0.12 * Math.sin(time * 5 + l.id) : 0.14;
    }

    for (const [id, vis] of this.lanternVisuals.entries()) {
      if (!seenLanterns.has(id)) {
        this.root.remove(vis.root);
        this.lanternVisuals.delete(id);
      }
    }

    const seenRails = new Set<number>();
    for (const r of narrowRails) {
      seenRails.add(r.id);
      let vis = this.narrowRailVisuals.get(r.id);
      if (!vis) {
        vis = this.createNarrowRailVisual(r);
        this.narrowRailVisuals.set(r.id, vis);
      }
      const relStartZ = -(r.startZ - meters);
      vis.root.visible = relStartZ > -105 && relStartZ < 45;
      vis.root.position.set(0, 0, relStartZ);
      vis.edgeMat.color.setHex(nightBlend > 0.5 ? 0x00f5ff : 0xffbe0b);
      vis.edgeMat.opacity = 0.72 + 0.24 * Math.sin(time * 7 + r.id);
    }

    for (const [id, vis] of this.narrowRailVisuals.entries()) {
      if (!seenRails.has(id)) {
        this.root.remove(vis.root);
        this.narrowRailVisuals.delete(id);
      }
    }
  }

  private createCheckpointVisual(cp: CheckpointPlatformState): CheckpointVisual {
    const length = Math.max(6, cp.endZ - cp.startZ);
    const width = 6.8;
    const root = new THREE.Group();

    const deckMat =
      this.sharedRoofMat ??
      new THREE.MeshStandardMaterial({
        color: 0x3b344d,
        roughness: 0.82,
        metalness: 0.2,
      });
    const towerMat =
      this.sharedTowerMat ??
      new THREE.MeshStandardMaterial({
        color: 0x2c263e,
        roughness: 0.55,
        metalness: 0.4,
      });

    // Supporting skyscraper tower extending down into the city canyon
    const tower = new THREE.Mesh(new THREE.BoxGeometry(width - 0.35, 36, length - 0.25), towerMat);
    tower.position.set(0, -18.55, -length * 0.5);
    root.add(tower);

    // Rooftop terrace slab (top flush just below y = 0 so chef stands cleanly on the terrace)
    const deck = new THREE.Mesh(new THREE.BoxGeometry(width, 0.72, length), deckMat);
    deck.position.set(0, -0.38, -length * 0.5);
    deck.receiveShadow = true;
    root.add(deck);

    // Metallic cornice & side parapets
    const accentMat = new THREE.MeshStandardMaterial({
      color: 0xffc857,
      emissive: new THREE.Color(0xffb703),
      emissiveIntensity: 1.5,
      roughness: 0.2,
      metalness: 0.4,
    });
    for (const sx of [-1, 1]) {
      const parapet = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.48, length + 0.1), this.steelMat);
      parapet.position.set(sx * (width * 0.5 - 0.12), 0.16, -length * 0.5);
      root.add(parapet);

      const railGlow = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, length), accentMat);
      railGlow.position.set(sx * (width * 0.5 - 0.12), 0.44, -length * 0.5);
      root.add(railGlow);
    }

    // Centered landing pad runner mat + glowing border strips
    const padMat = new THREE.MeshPhysicalMaterial({
      color: 0x231d36,
      roughness: 0.32,
      metalness: 0.55,
      clearcoat: 0.65,
      envMapIntensity: 1.4,
    });
    const pad = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.04, length - 0.4), padMat);
    pad.position.set(0, -0.01, -length * 0.5);
    pad.receiveShadow = true;
    root.add(pad);

    const padGlowMat = new THREE.MeshBasicMaterial({
      color: 0xffd166,
      transparent: true,
      opacity: 0.85,
    });
    for (const sx of [-1, 1]) {
      const edge = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.025, length - 0.6), padGlowMat);
      edge.position.set(sx * 1.24, 0.018, -length * 0.5);
      root.add(edge);
    }
    // Center rest circle ring on the rooftop pad
    const restRing = new THREE.Mesh(new THREE.RingGeometry(0.72, 0.88, 28), padGlowMat);
    restRing.rotation.x = -Math.PI / 2;
    restRing.position.set(0, 0.022, -length * 0.48);
    root.add(restRing);

    // Entry skyline archway framing the checkpoint entrance
    const archW = 3.2;
    const archH = 3.35;
    for (const sx of [-1, 1]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.18, archH, 0.18), this.steelMat);
      pillar.position.set(sx * (archW * 0.5), archH * 0.5 - 0.02, -0.45);
      pillar.castShadow = true;
      root.add(pillar);

      const pillarStrip = new THREE.Mesh(new THREE.BoxGeometry(0.06, archH - 0.3, 0.06), accentMat);
      pillarStrip.position.set(sx * (archW * 0.5 - 0.11), archH * 0.5, -0.45);
      root.add(pillarStrip);
    }
    const header = new THREE.Mesh(new THREE.BoxGeometry(archW + 0.36, 0.24, 0.24), this.steelMat);
    header.position.set(0, archH, -0.45);
    root.add(header);
    const headerGlow = new THREE.Mesh(new THREE.BoxGeometry(archW - 0.2, 0.1, 0.26), accentMat);
    headerGlow.position.set(0, archH - 0.02, -0.45);
    root.add(headerGlow);

    // Skyline Bistro Café tables with glowing tabletop lamps on left & right wings
    const marbleMat = new THREE.MeshPhysicalMaterial({
      color: 0xf4eee6,
      roughness: 0.16,
      metalness: 0.04,
      clearcoat: 0.85,
      envMapIntensity: 1.2,
    });
    const lampMat = new THREE.MeshStandardMaterial({
      color: 0xffe094,
      emissive: new THREE.Color(0xffb84d),
      emissiveIntensity: 1.85,
      roughness: 0.2,
    });

    for (const sx of [-1, 1]) {
      for (const tz of [-length * 0.32, -length * 0.72]) {
        const cafe = new THREE.Group();
        cafe.position.set(sx * 2.25, 0, tz);

        // Wrought-iron table pedestal + round marble tabletop
        const base = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.05, 14), this.steelMat);
        base.position.y = 0.025;
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.74, 10), this.steelMat);
        stem.position.y = 0.4;
        const top = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.06, 18), marbleMat);
        top.position.y = 0.78;
        top.castShadow = true;
        top.receiveShadow = true;

        // Warm glowing bistro table lamp
        const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.08, 10), this.steelMat);
        lampBase.position.y = 0.85;
        const lampShade = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.11, 0.14, 12), lampMat);
        lampShade.position.y = 0.96;

        // Two bistro chairs flanking the table
        for (const cz of [-0.62, 0.62]) {
          const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.04, 12), this.steelMat);
          seat.position.set(0, 0.46, cz);
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.18, 0.45, 8), this.steelMat);
          leg.position.set(0, 0.225, cz);
          const back = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.38, 0.04), this.steelMat);
          back.position.set(0, 0.67, cz + Math.sign(cz) * 0.19);
          cafe.add(seat, leg, back);
        }

        cafe.add(base, stem, top, lampBase, lampShade);
        root.add(cafe);
      }
    }

    this.root.add(root);
    return { root, accentMat, padGlowMat, lampMat };
  }

  private updateCheckpoints(
    checkpoints: CheckpointPlatformState[],
    meters: number,
    nightBlend: number,
    time: number
  ): void {
    const seen = new Set<number>();
    for (const cp of checkpoints) {
      seen.add(cp.id);
      let vis = this.checkpointVisuals.get(cp.id);
      if (!vis) {
        vis = this.createCheckpointVisual(cp);
        this.checkpointVisuals.set(cp.id, vis);
      }
      const relStartZ = -(cp.startZ - meters);
      vis.root.visible = relStartZ > -145 && relStartZ < 32;
      vis.root.position.set(0, 0, relStartZ);

      const pulse = 0.78 + 0.22 * Math.sin(time * 4.5 + cp.id);
      if (cp.reached) {
        vis.accentMat.color.setHex(0x4effa6);
        vis.accentMat.emissive.setHex(0x2ce88a);
        vis.accentMat.emissiveIntensity = 1.65 + pulse * 0.4;
        vis.padGlowMat.color.setHex(0x6effb8);
        vis.padGlowMat.opacity = 0.92;
      } else if (nightBlend > 0.5) {
        vis.accentMat.color.setHex(0x00f5ff);
        vis.accentMat.emissive.setHex(0x00e5ff);
        vis.accentMat.emissiveIntensity = 1.6 + pulse * 0.55;
        vis.padGlowMat.color.setHex(0x5cf2ff);
        vis.padGlowMat.opacity = 0.72 + pulse * 0.22;
      } else {
        vis.accentMat.color.setHex(0xffd166);
        vis.accentMat.emissive.setHex(0xffa62b);
        vis.accentMat.emissiveIntensity = 1.35 + pulse * 0.4;
        vis.padGlowMat.color.setHex(0xffe082);
        vis.padGlowMat.opacity = 0.72 + pulse * 0.2;
      }
      vis.lampMat.emissiveIntensity = 1.55 + nightBlend * 0.75 + 0.2 * Math.sin(time * 6 + cp.id);
    }

    for (const [id, vis] of this.checkpointVisuals.entries()) {
      if (!seen.has(id)) {
        this.root.remove(vis.root);
        this.checkpointVisuals.delete(id);
      }
    }
  }

  private getMusicNoteTexture(variant: number): THREE.CanvasTexture {
    if (this.noteTextures.length === 0) {
      const symbols = ['♪', '♫', '♩'];
      const fills = ['#ffe794', '#7ef9ff', '#ff9ef0'];
      for (let i = 0; i < symbols.length; i++) {
        const c = document.createElement('canvas');
        c.width = 128;
        c.height = 128;
        const ctx = c.getContext('2d');
        if (ctx) {
          ctx.clearRect(0, 0, 128, 128);
          ctx.save();
          ctx.font = 'bold 84px serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.shadowColor = fills[i];
          ctx.shadowBlur = 18;
          ctx.fillStyle = fills[i];
          ctx.fillText(symbols[i], 64, 68);
          ctx.shadowBlur = 0;
          ctx.fillStyle = '#ffffff';
          ctx.globalAlpha = 0.65;
          ctx.fillText(symbols[i], 64, 68);
          ctx.restore();
        }
        const tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace;
        this.noteTextures.push(tex);
      }
    }
    return this.noteTextures[Math.abs(variant) % this.noteTextures.length];
  }

  private createChimeVisual(chime: MusicalChimeState): ChimeVisual {
    const root = new THREE.Group();
    const xPos = chime.side * 0.22;

    // Small gleaming mounting collar clamped onto the tightrope cable
    const collar = new THREE.Mesh(
      new THREE.TorusGeometry(0.088, 0.015, 8, 18),
      this.steelMat
    );
    collar.position.set(0, -0.068, 0);
    root.add(collar);

    // Subtle mounting arm extending slightly beneath/beside the rope
    const swingPivot = new THREE.Group();
    swingPivot.position.set(xPos, -0.095, 0);
    if (chime.side !== 0) {
      const arm = new THREE.Mesh(
        new THREE.CylinderGeometry(0.01, 0.01, Math.abs(xPos), 6),
        this.steelMat
      );
      arm.rotation.z = Math.PI / 2;
      arm.position.set(xPos * 0.5, -0.085, 0);
      root.add(arm);
    }

    const baseHex = chime.kind === 'bell' ? 0xffd166 : 0xffe4a0;
    const bodyMat = new THREE.MeshPhysicalMaterial({
      color: baseHex,
      roughness: 0.16,
      metalness: 0.94,
      clearcoat: 0.85,
      emissive: new THREE.Color(0xffb84d),
      emissiveIntensity: 0.42,
      envMapIntensity: 2.2,
    });

    const glowMat = new THREE.MeshBasicMaterial({
      color: 0xffe08a,
      transparent: true,
      opacity: 0.32,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    if (chime.kind === 'bell') {
      // Sculpted resonant hanging rooftop bell
      const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.09, 6), this.steelMat);
      cord.position.y = -0.045;
      swingPivot.add(cord);

      const bellCrown = new THREE.Mesh(new THREE.SphereGeometry(0.042, 12, 10), bodyMat);
      bellCrown.position.y = -0.095;
      swingPivot.add(bellCrown);

      const bellSkirt = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.088, 0.13, 16, 1, true), bodyMat);
      bellSkirt.position.y = -0.155;
      swingPivot.add(bellSkirt);

      const bellLip = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.012, 8, 18), bodyMat);
      bellLip.rotation.x = Math.PI / 2;
      bellLip.position.y = -0.22;
      swingPivot.add(bellLip);

      const clapper = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), bodyMat);
      clapper.position.y = -0.23;
      swingPivot.add(clapper);
    } else {
      // 3 staggered glowing wind-chime tubes suspended from a delicate brass ring
      const crownRing = new THREE.Mesh(new THREE.TorusGeometry(0.056, 0.009, 8, 18), bodyMat);
      crownRing.rotation.x = Math.PI / 2;
      crownRing.position.y = -0.04;
      swingPivot.add(crownRing);

      const lengths = [0.22, 0.28, 0.19];
      for (let i = 0; i < 3; i++) {
        const ang = (i / 3) * Math.PI * 2;
        const len = lengths[i];
        const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, len, 10), bodyMat);
        tube.position.set(Math.cos(ang) * 0.045, -0.06 - len * 0.5, Math.sin(ang) * 0.045);
        swingPivot.add(tube);
      }
    }

    // Soft ambient glow halo around the chime/bell
    const halo = new THREE.Mesh(new THREE.RingGeometry(0.09, 0.16, 20), glowMat);
    halo.position.set(0, -0.15, 0);
    swingPivot.add(halo);
    root.add(swingPivot);

    // Expanding horizontal sonic glow ring on the tightrope when stepped on / balanced over
    const pulseRingMat = new THREE.MeshBasicMaterial({
      color: 0xffe48f,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const pulseRing = new THREE.Mesh(new THREE.RingGeometry(0.14, 0.23, 28), pulseRingMat);
    pulseRing.rotation.x = -Math.PI / 2;
    pulseRing.position.set(xPos * 0.5, 0.02, 0);
    pulseRing.visible = false;
    root.add(pulseRing);

    this.root.add(root);
    return { root, swingPivot, bodyMat, glowMat, pulseRing, pulseRingMat };
  }

  public spawnChimeNoteBurst(chime: MusicalChimeState, nightMode: boolean, steady = false): void {
    const count = steady ? 3 : 2;
    const baseX = chime.side * 0.22;
    for (let i = 0; i < count; i++) {
      if (this.noteParticles.length >= 28) break;
      const tex = this.getMusicNoteTexture(chime.noteIndex + i + (nightMode ? 1 : 0));
      const mat = new THREE.SpriteMaterial({
        map: tex,
        transparent: true,
        opacity: 0.96,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const sprite = new THREE.Sprite(mat);
      const scale = 0.28 + Math.random() * 0.14;
      sprite.scale.set(scale, scale, 1);
      sprite.position.set(
        baseX + (Math.random() - 0.5) * 0.28,
        0.18 + i * 0.14,
        (Math.random() - 0.5) * 0.2
      );
      this.root.add(sprite);
      const life = 1.15 + Math.random() * 0.45;
      this.noteParticles.push({
        sprite,
        velX: (Math.random() - 0.5) * 0.55 + chime.side * 0.25,
        velY: 1.05 + Math.random() * 0.65,
        swayPhase: Math.random() * Math.PI * 2,
        life,
        maxLife: life,
        baseScale: scale,
      });
    }
  }

  private updateChimes(
    chimes: MusicalChimeState[],
    meters: number,
    nightBlend: number,
    time: number,
    windForce: number,
    speed: number,
    dt: number
  ): void {
    const seen = new Set<number>();
    const idleHex = nightBlend > 0.5 ? 0x62f2ff : 0xffd275;
    const ringHex = nightBlend > 0.5 ? 0xff7ae5 : 0xfff0a8;

    for (const c of chimes) {
      seen.add(c.id);
      let vis = this.chimeVisuals.get(c.id);
      if (!vis) {
        vis = this.createChimeVisual(c);
        this.chimeVisuals.set(c.id, vis);
      }

      const relZ = -(c.z - meters);
      vis.root.visible = relZ > -65 && relZ < 10;
      vis.root.position.set(0, 0, relZ);

      // Gentle breeze sway + lively resonant swing when rung
      const ringSwing = c.ringAnim > 0 ? Math.sin(time * 24 + c.id) * c.ringAnim * 0.55 : 0;
      const windSway = windForce * 0.12 + Math.sin(time * 2.6 + c.swingPhase) * 0.08;
      vis.swingPivot.rotation.z = windSway + ringSwing;
      vis.swingPivot.rotation.x = c.ringAnim > 0 ? Math.cos(time * 20 + c.id) * c.ringAnim * 0.28 : 0;

      const idlePulse = 0.35 + 0.18 * Math.sin(time * 3.8 + c.swingPhase);
      vis.bodyMat.emissive.setHex(c.ringAnim > 0.05 ? ringHex : idleHex);
      vis.bodyMat.emissiveIntensity = idlePulse + nightBlend * 0.35 + c.ringAnim * 2.2;
      vis.glowMat.color.setHex(c.ringAnim > 0.05 ? ringHex : idleHex);
      vis.glowMat.opacity = Math.min(0.92, 0.22 + nightBlend * 0.14 + c.ringAnim * 0.68);

      if (c.ringAnim > 0.01) {
        const expand = 1 - c.ringAnim;
        vis.pulseRing.visible = true;
        const s = 1.0 + expand * 3.6;
        vis.pulseRing.scale.set(s, s, 1);
        vis.pulseRingMat.color.setHex(ringHex);
        vis.pulseRingMat.opacity = c.ringAnim * 0.85;
      } else {
        vis.pulseRing.visible = false;
      }
    }

    for (const [id, vis] of this.chimeVisuals.entries()) {
      if (!seen.has(id)) {
        this.root.remove(vis.root);
        vis.bodyMat.dispose();
        vis.glowMat.dispose();
        vis.pulseRingMat.dispose();
        this.chimeVisuals.delete(id);
      }
    }

    // Update floating musical note sprites
    for (let i = this.noteParticles.length - 1; i >= 0; i--) {
      const np = this.noteParticles[i];
      np.life -= dt;
      if (np.life <= 0) {
        this.root.remove(np.sprite);
        np.sprite.material.dispose();
        this.noteParticles.splice(i, 1);
        continue;
      }
      const ratio = np.life / np.maxLife;
      const sway = Math.sin(time * 5.2 + np.swayPhase) * 0.42;
      np.sprite.position.x += (np.velX + sway) * dt;
      np.sprite.position.y += np.velY * dt;
      np.sprite.position.z += speed * 0.22 * dt;
      const popScale = np.baseScale * (0.85 + Math.sin((1 - ratio) * Math.PI) * 0.35);
      np.sprite.scale.set(popScale, popScale, 1);
      np.sprite.material.opacity = Math.min(1, ratio * 1.45);
    }
  }

  private getTrickGateLabelTexture(key: TrickGateChallengeType | 'cleared'): THREE.CanvasTexture {
    const existing = this.trickGateLabelTextures.get(key);
    if (existing) return existing;

    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 160;
    const ctx = c.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, c.width, c.height);
      const cfg: Record<TrickGateChallengeType | 'cleared', { text: string; bg: string; border: string; glow: string }> = {
        any: { text: '★ ANY TRICK! ★', bg: 'rgba(32, 18, 46, 0.88)', border: '#ffd166', glow: '#ffb84d' },
        flip: { text: '🌀 FLIP! (+2x)', bg: 'rgba(10, 24, 48, 0.88)', border: '#00f5ff', glow: '#00e5ff' },
        spin: { text: '💫 SPIN! (+2x)', bg: 'rgba(42, 12, 52, 0.88)', border: '#ff52e5', glow: '#ff2bd6' },
        cleared: { text: '✓ GATE CLEARED!', bg: 'rgba(12, 42, 34, 0.90)', border: '#5effb8', glow: '#2ce88a' },
      };
      const style = cfg[key];

      // Rounded high-contrast backing pill
      const padX = 24;
      const padY = 26;
      const rw = c.width - padX * 2;
      const rh = c.height - padY * 2;
      const rad = rh * 0.5;
      ctx.save();
      ctx.shadowColor = style.glow;
      ctx.shadowBlur = 22;
      ctx.fillStyle = style.bg;
      ctx.beginPath();
      ctx.roundRect(padX, padY, rw, rh, rad);
      ctx.fill();

      ctx.lineWidth = 6;
      ctx.strokeStyle = style.border;
      ctx.stroke();

      ctx.font = 'bold 46px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = style.glow;
      ctx.shadowBlur = 14;
      ctx.fillText(style.text, c.width * 0.5, c.height * 0.52);
      ctx.restore();
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    this.trickGateLabelTextures.set(key, tex);
    return tex;
  }

  private createTrickGateVisual(gate: TrickGateState): TrickGateVisual {
    const root = new THREE.Group();
    const baseColorHex =
      gate.challenge === 'flip'
        ? 0x00f5ff
        : gate.challenge === 'spin'
          ? 0xff38d8
          : 0xffd166;

    const ringGroup = new THREE.Group();
    ringGroup.position.set(0, gate.centerY, 0);

    // Primary glowing neon/gold torus ring
    const torusMat = new THREE.MeshPhysicalMaterial({
      color: baseColorHex,
      emissive: new THREE.Color(baseColorHex),
      emissiveIntensity: 1.55,
      roughness: 0.14,
      metalness: 0.72,
      clearcoat: 0.9,
      clearcoatRoughness: 0.08,
      envMapIntensity: 2.0,
    });
    const torus = new THREE.Mesh(
      new THREE.TorusGeometry(gate.radius, 0.082, 16, 48),
      torusMat
    );
    ringGroup.add(torus);

    // Subtle dark brushed-steel outer collar ring for crisp silhouette in bright sunset light
    const outerCollar = new THREE.Mesh(
      new THREE.TorusGeometry(gate.radius + 0.095, 0.026, 10, 48),
      this.steelMat
    );
    ringGroup.add(outerCollar);

    // Inner energy shimmer halo ring
    const shimmerMat = new THREE.MeshBasicMaterial({
      color: baseColorHex,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const innerShimmer = new THREE.Mesh(
      new THREE.RingGeometry(gate.radius * 0.78, gate.radius * 0.96, 44),
      shimmerMat
    );
    ringGroup.add(innerShimmer);

    // Ethereal translucent portal energy field inside the ring
    const portalMat = new THREE.MeshBasicMaterial({
      color: baseColorHex,
      transparent: true,
      opacity: 0.11,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const portalDisc = new THREE.Mesh(
      new THREE.CircleGeometry(gate.radius * 0.88, 36),
      portalMat
    );
    ringGroup.add(portalDisc);

    // Rotating kinetic accent fins around the torus perimeter (4 chevron nodes)
    const outerSpinGroup = new THREE.Group();
    const finGeo = new THREE.OctahedronGeometry(0.11, 0);
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2;
      const fin = new THREE.Mesh(finGeo, torusMat);
      fin.position.set(
        Math.cos(ang) * (gate.radius + 0.16),
        Math.sin(ang) * (gate.radius + 0.16),
        0
      );
      fin.rotation.z = ang;
      outerSpinGroup.add(fin);
    }
    ringGroup.add(outerSpinGroup);

    // Celebratory expanding shockwave ring when cleared
    const burstRingMat = new THREE.MeshBasicMaterial({
      color: 0x5effb8,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const burstRing = new THREE.Mesh(
      new THREE.RingGeometry(gate.radius * 0.88, gate.radius * 1.08, 44),
      burstRingMat
    );
    burstRing.visible = false;
    ringGroup.add(burstRing);

    root.add(ringGroup);

    // Floating crisp challenge label sprite perched cleanly above the ring
    const labelMat = new THREE.SpriteMaterial({
      map: this.getTrickGateLabelTexture(gate.challenge),
      transparent: true,
      opacity: 0.96,
      depthWrite: false,
    });
    const labelSprite = new THREE.Sprite(labelMat);
    labelSprite.scale.set(2.35, 0.74, 1);
    labelSprite.position.set(0, gate.centerY + gate.radius + 0.58, 0);
    root.add(labelSprite);

    this.root.add(root);
    return {
      root,
      ringGroup,
      outerSpinGroup,
      torusMat,
      shimmerMat,
      portalMat,
      burstRing,
      burstRingMat,
      labelSprite,
      labelMat,
      baseColorHex,
    };
  }

  public spawnTrickGateBurst(x: number, y: number, intensity = 1.15): void {
    // Immediate celebratory confetti + firework shimmer right at the cleared ring gate!
    this.spawnConfettiExplosion(x, y, Math.round(52 * intensity));
    if (this.fireworks.length < 10) {
      this.spawnFireworkBurst(true);
    }
  }

  private updateTrickGates(
    trickGates: TrickGateState[],
    meters: number,
    nightBlend: number,
    time: number
  ): void {
    const seen = new Set<number>();
    for (const gate of trickGates) {
      seen.add(gate.id);
      let vis = this.trickGateVisuals.get(gate.id);
      if (!vis) {
        vis = this.createTrickGateVisual(gate);
        this.trickGateVisuals.set(gate.id, vis);
      }

      const relZ = -(gate.z - meters);
      vis.root.visible = relZ > -135 && relZ < 18;
      vis.root.position.set(0, 0, relZ);

      // Gentle buoyant hover + rotating perimeter fins
      const bob = Math.sin(time * 2.4 + gate.id) * 0.08;
      vis.ringGroup.position.y = gate.centerY + bob;
      vis.outerSpinGroup.rotation.z = time * (gate.cleared ? 3.8 : 1.35) * (gate.id % 2 === 0 ? 1 : -1);
      vis.labelSprite.position.y = gate.centerY + gate.radius + 0.58 + bob;

      const pulse = 0.8 + 0.2 * Math.sin(time * 5.2 + gate.id);

      if (gate.cleared) {
        vis.torusMat.color.setHex(0x5effb8);
        vis.torusMat.emissive.setHex(0x38ff9c);
        vis.torusMat.emissiveIntensity = 1.9 + gate.clearAnim * 2.2;
        vis.shimmerMat.color.setHex(0x88ffd0);
        vis.shimmerMat.opacity = 0.25 + gate.clearAnim * 0.65;
        vis.portalMat.opacity = gate.clearAnim * 0.42;

        const clearedTex = this.getTrickGateLabelTexture('cleared');
        if (vis.labelMat.map !== clearedTex) {
          vis.labelMat.map = clearedTex;
          vis.labelMat.needsUpdate = true;
        }
        vis.labelMat.opacity = 0.72 + gate.clearAnim * 0.28;

        if (gate.clearAnim > 0.01) {
          const expand = 1 - gate.clearAnim;
          vis.burstRing.visible = true;
          const sc = 1.0 + expand * 1.9;
          vis.burstRing.scale.set(sc, sc, 1);
          vis.burstRingMat.opacity = gate.clearAnim * 0.92;
        } else {
          vis.burstRing.visible = false;
        }
      } else {
        vis.torusMat.color.setHex(vis.baseColorHex);
        vis.torusMat.emissive.setHex(vis.baseColorHex);
        vis.torusMat.emissiveIntensity = (1.35 + nightBlend * 0.65) * pulse;
        vis.shimmerMat.color.setHex(vis.baseColorHex);
        vis.shimmerMat.opacity = (0.34 + nightBlend * 0.16) * pulse;
        vis.portalMat.color.setHex(vis.baseColorHex);
        vis.portalMat.opacity = (0.09 + nightBlend * 0.05) * pulse;
        vis.labelMat.opacity = gate.missed ? 0.35 : 0.96;
        vis.burstRing.visible = false;
      }
    }

    for (const [id, vis] of this.trickGateVisuals.entries()) {
      if (!seen.has(id)) {
        this.root.remove(vis.root);
        vis.torusMat.dispose();
        vis.shimmerMat.dispose();
        vis.portalMat.dispose();
        vis.burstRingMat.dispose();
        vis.labelMat.dispose();
        this.trickGateVisuals.delete(id);
      }
    }
  }

  public update(params: {
    dt: number;
    time: number;
    meters: number;
    speed: number;
    windForce: number;
    windTelegraph?: number;
    heavyStormGustActive?: boolean;
    rainIntensity: number;
    lightningFlash: number;
    lightningBoltSide?: number;
    nightBlend: number;
    narrowRailBlend: number;
    lanterns: LanternObstacleState[];
    narrowRails: NarrowRailSectionState[];
    checkpoints?: CheckpointPlatformState[];
    chimes?: MusicalChimeState[];
    trickGates?: TrickGateState[];
  }): void {
    const {
      dt,
      time,
      meters,
      speed,
      windForce,
      windTelegraph = 0,
      heavyStormGustActive = false,
      rainIntensity,
      lightningFlash,
      lightningBoltSide = 1,
      nightBlend,
      narrowRailBlend,
      lanterns,
      narrowRails,
      checkpoints = [],
      chimes = [],
      trickGates = [],
    } = params;

    // Sky dome uniforms & 3D forked lightning bolt double-flicker envelope
    this.skyMaterial.uniforms.uRain.value = rainIntensity;
    this.skyMaterial.uniforms.uNight.value = nightBlend;
    this.skyMaterial.uniforms.uTime.value = time;
    this.skyMaterial.uniforms.uLightning.value = lightningFlash;

    if (this.lightningBoltTimer > 0) {
      this.lightningBoltTimer = Math.max(0, this.lightningBoltTimer - dt);
      const ratio = this.lightningBoltTimer / Math.max(0.05, this.lightningBoltMaxDur);
      // Realistic double-flicker peak (initial flash + brief restrike)
      const flicker =
        ratio > 0.72
          ? 1.0
          : ratio > 0.54
            ? 0.28
            : ratio > 0.34
              ? 0.92
              : ratio / 0.34;
      this.lightningBoltMat.opacity = Math.max(0, Math.min(1, flicker));
      this.lightningBoltLine.visible = this.lightningBoltTimer > 0;
    } else if (this.lightningBoltLine.visible) {
      this.lightningBoltLine.visible = false;
    }

    // Swap PMREM environment map between Sunset and Night Skyline for crisp theme-matched PBR reflections
    const useNightEnv = nightBlend > 0.5;
    if (useNightEnv !== this.activeEnvNight) {
      this.activeEnvNight = useNightEnv;
      this.scene.environment = useNightEnv ? this.nightEnvTexture : this.sunsetEnvTexture;
    }
    this.scene.environmentIntensity = 1.24 - rainIntensity * 0.24 + nightBlend * 0.16 + lightningFlash * 0.65;

    // Fog blends Sunset -> Night -> Storm Rain (and briefly illuminates during lightning)
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.tmpColorA.lerpColors(this.fogColorSunset, this.fogColorNight, nightBlend);
      this.scene.fog.color.lerpColors(this.tmpColorA, this.fogColorRain, rainIntensity * 0.85);
      if (lightningFlash > 0.02) {
        this.tmpColorA.setHex(0xb8dcff);
        this.scene.fog.color.lerp(this.tmpColorA, Math.min(0.55, lightningFlash * 0.48));
      }
      this.scene.fog.density = 0.0050 + rainIntensity * 0.0036 + nightBlend * 0.0006;
    }

    // Layered atmospheric mist veils: warm golden-apricot sunset haze vs cool cyan-indigo neon mist
    const hazeSunset = 0xe87a58;
    const hazeNight = 0x161c4e;
    const hazeRain = 0x1e2e47;
    for (let i = 0; i < this.hazeMaterials.length; i++) {
      const hm = this.hazeMaterials[i];
      hm.uniforms.uTime.value = time;
      const col = hm.uniforms.uColor.value as THREE.Color;
      col.setHex(hazeSunset);
      this.tmpColorA.setHex(hazeNight);
      col.lerp(this.tmpColorA, nightBlend);
      this.tmpColorA.setHex(hazeRain);
      col.lerp(this.tmpColorA, rainIntensity * 0.8);
      if (lightningFlash > 0.02) {
        this.tmpColorA.setHex(0xd4ecff);
        col.lerp(this.tmpColorA, Math.min(0.65, lightningFlash * 0.58));
      }
      const baseOp = i === 0 ? 0.07 : i === 1 ? 0.11 : 0.15;
      hm.uniforms.uOpacity.value = baseOp * (1.0 - rainIntensity * 0.35) + lightningFlash * 0.08;
    }

    // Dynamic lighting: crisp figure-ground separation with balanced dual sculpting rim lights
    this.tmpColorA.lerpColors(this.sunColorSunset, this.sunColorNight, nightBlend);
    this.sunLight.color.lerpColors(this.tmpColorA, this.sunColorRain, rainIntensity * 0.75);
    this.sunLight.intensity = Math.max(1.05, (3.05 - nightBlend * 1.05) - rainIntensity * 0.8);

    this.tmpColorA.lerpColors(this.hemiSkySunset, this.hemiSkyNight, nightBlend);
    this.hemiLight.color.lerpColors(this.tmpColorA, this.hemiSkyRain, rainIntensity * 0.7);
    this.hemiLight.groundColor.lerpColors(this.hemiGroundSunset, this.hemiGroundNight, nightBlend);
    this.hemiLight.intensity = 1.44 - nightBlend * 0.28 - rainIntensity * 0.14 + lightningFlash * 1.65;

    this.tmpColorA.lerpColors(this.rimColorSunset, this.rimColorNight, nightBlend);
    this.rimLight.color.lerpColors(this.tmpColorA, this.rimColorRain, rainIntensity * 0.6);
    this.rimLight.intensity = 2.05 + nightBlend * 0.55 + rainIntensity * 0.45 + lightningFlash * 2.4;

    this.stackRimLight.color.lerpColors(this.stackRimColorSunset, this.stackRimColorNight, nightBlend);
    this.stackRimLight.intensity = 1.75 + nightBlend * 0.52 + rainIntensity * 0.32 + lightningFlash * 1.9;

    this.bounceLight.color.lerpColors(this.bounceColorSunset, this.bounceColorNight, nightBlend);
    this.bounceLight.intensity = 0.92 + nightBlend * 0.30;
    this.lightningLight.position.x = (lightningBoltSide < 0 ? -1 : 1) * 28;
    this.lightningLight.intensity = lightningFlash * 8.6;

    // Braided metallic cable UV scroll + wet glistening rain sheen + narrow steel rail blend + specular glints
    const ropeOffsetY = -meters * 0.72;
    this.ropeTexture.offset.y = ropeOffsetY;
    this.ropeNormalTexture.offset.y = ropeOffsetY;
    this.ropeRoughTexture.offset.y = ropeOffsetY;
    this.ropeMaterial.roughness = 0.4 - rainIntensity * 0.28;
    this.ropeMaterial.clearcoat = 0.32 + rainIntensity * 0.68;
    this.ropeMaterial.envMapIntensity = 1.9 + rainIntensity * 0.75 + nightBlend * 0.4 + lightningFlash * 1.8;
    this.ropeMaterial.emissive.setHex(0x8cd6ff);
    this.ropeMaterial.emissiveIntensity = lightningFlash * 0.55;
    const ropeScale = 1.0 - narrowRailBlend * 0.25;
    this.ropeMesh.scale.set(ropeScale, ropeScale, 1);

    // Subtle traveling metallic glints shimmering along the braided steel tightrope
    const glintPosAttr = this.ropeGlintPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
    const glintArr = glintPosAttr.array as Float32Array;
    const glintSpan = 92;
    for (let i = 0; i < this.ropeGlintZ.length; i++) {
      let gz = this.ropeGlintZ[i] + meters;
      gz = ((gz - 2) % glintSpan + glintSpan) % glintSpan - glintSpan + 2;
      glintArr[i * 3] = Math.sin(time * 2.8 + i * 1.7) * 0.042 * ropeScale;
      glintArr[i * 3 + 1] = -0.004 + Math.cos(time * 3.4 + i * 2.1) * 0.012;
      glintArr[i * 3 + 2] = gz;
    }
    glintPosAttr.needsUpdate = true;
    this.ropeGlintMat.color.setHex(lightningFlash > 0.2 ? 0xe0f8ff : nightBlend > 0.5 ? 0x7ef9ff : 0xffe4a8);
    this.ropeGlintMat.opacity =
      (0.42 + 0.22 * Math.sin(time * 4.5) + rainIntensity * 0.22 + lightningFlash * 0.35) * (1 - narrowRailBlend * 0.45);

    // Scroll skyline buildings & update architectural glass / HDR neon cyberpunk emissives
    const bldgOffset = meters * 0.65;
    for (const b of this.buildings) {
      let z = b.baseZ + bldgOffset;
      while (z > 32) z -= this.corridorLength;
      while (z < 32 - this.corridorLength) z += this.corridorLength;
      b.group.position.z = z;

      b.bldgMat.color.lerpColors(b.sunsetColor, b.nightColor, nightBlend);
      b.bldgMat.emissive.lerpColors(b.sunsetEmissive, b.nightEmissive, nightBlend);
      const pulse = 1.0 + 0.12 * Math.sin(time * 2.4 + b.beaconPhase) * nightBlend;
      b.bldgMat.emissiveIntensity =
        (b.baseEmissiveIntensity + nightBlend * 1.05) * pulse;

      for (const strip of b.neonStrips) {
        const mat = strip.material as THREE.MeshStandardMaterial;
        mat.opacity = 0.35 + nightBlend * 0.65;
        mat.emissiveIntensity = 0.8 + nightBlend * 1.45;
      }

      if (b.beacon) {
        const blink = 0.5 + 0.5 * Math.sin(time * 3.2 + b.beaconPhase);
        b.beacon.visible = blink > 0.35;
      }
    }

    // Twinkling city lights far below
    this.cityLightsMat.opacity = 0.22 + nightBlend * 0.68 + Math.sin(time * 4.2) * 0.06;
    this.cityLightsPoints.position.z = (meters * 0.35) % 45;

    // Shooting stars streaking across the night sky
    for (const st of this.shootingStars) {
      if (nightBlend < 0.25) {
        st.mesh.visible = false;
        continue;
      }
      if (st.life > 0) {
        st.life -= dt;
        st.mesh.position.addScaledVector(st.vel, dt);
        const progress = 1 - st.life / st.maxLife;
        const alpha = Math.sin(progress * Math.PI) * nightBlend * (1 - rainIntensity * 0.7);
        (st.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, alpha);
        if (st.life <= 0) {
          st.mesh.visible = false;
          st.cooldown = 1.4 + Math.random() * 4.2;
        }
      } else {
        st.cooldown -= dt;
        if (st.cooldown <= 0) {
          st.maxLife = 0.75 + Math.random() * 0.55;
          st.life = st.maxLife;
          const startX = (Math.random() - 0.5) * 140;
          const startY = 32 + Math.random() * 42;
          const startZ = -135 - Math.random() * 65;
          const dirX = startX > 0 ? -1 : 1;
          st.vel.set(dirX * (55 + Math.random() * 35), -(18 + Math.random() * 16), 0);
          st.mesh.position.set(startX, startY, startZ);
          st.mesh.rotation.z = Math.atan2(st.vel.y, st.vel.x);
          st.mesh.visible = true;
        }
      }
    }

    // Celebratory Fireworks & Sweeping Neon Laser Show (vivid in BOTH Sunset and Night Skyline modes!)
    if (this.celebrationTimer > 0) {
      this.celebrationTimer = Math.max(0, this.celebrationTimer - dt);
      this.celebrationVolleyTimer -= dt;
      if (this.celebrationVolleyTimer <= 0 && this.fireworks.length < 10) {
        this.celebrationVolleyTimer = Math.max(0.32, 0.58 / this.celebrationIntensity) + Math.random() * 0.28;
        this.spawnFireworkBurst(true);
        if (Math.random() < 0.45 && this.fireworks.length < 10) {
          this.spawnFireworkBurst(true);
        }
      }
      if (this.celebrationTimer === 0) {
        this.celebrationIntensity = 1;
        this.celebrationMaxDuration = 1;
      }
    }

    // Animate sweeping rooftop neon laser beams during celebration shows
    const showActive = this.celebrationTimer > 0;
    const fadeOut = showActive ? Math.min(1, this.celebrationTimer / 1.2) : 0;
    const fadeIn = showActive
      ? Math.min(1, (this.celebrationMaxDuration - this.celebrationTimer) / 0.45)
      : 0;
    const laserEnv = Math.max(0, Math.min(1, fadeIn * fadeOut));
    const laserCycleColors = [0x00f5ff, 0xff2bd6, 0xffd166, 0x38ff9c, 0x9b5dff];

    for (const laser of this.celebrationLasers) {
      laser.pivot.visible = laserEnv > 0.01;
      if (!laser.pivot.visible) continue;

      const sweep = Math.sin(time * laser.sweepSpeed + laser.phase) * 0.56;
      const pitch = Math.cos(time * (laser.sweepSpeed * 0.72) + laser.phase * 1.3) * 0.24;
      laser.pivot.rotation.z = laser.baseAngleZ + sweep;
      laser.pivot.rotation.x = laser.baseAngleX + pitch;

      // Smoothly pulse and cycle neon hues; keep core crisp so vivid neon color reads in both Sunset and Night
      const pulse = 0.78 + 0.22 * Math.sin(time * 7.5 + laser.phase);
      const sunsetBoost = 1.0 + (1.0 - nightBlend) * 0.16;
      laser.glowMat.opacity = Math.min(0.62, 0.44 * laserEnv * pulse * sunsetBoost);
      laser.coreMat.opacity = Math.min(0.65, 0.40 * laserEnv * pulse);

      const colorIdx = (laser.colorIndex + Math.floor(time * 0.55)) % laserCycleColors.length;
      laser.glowMat.color.setHex(laserCycleColors[colorIdx]);
    }

    // Ambient glowing background fireworks bursts in Night Mode
    if (nightBlend > 0.4 && rainIntensity < 0.75) {
      this.fireworkTimer -= dt;
      if (this.fireworkTimer <= 0 && this.fireworks.length < 4) {
        this.fireworkTimer = 1.6 + Math.random() * 2.2;
        this.spawnFireworkBurst(false);
      }
    }
    for (let i = this.fireworks.length - 1; i >= 0; i--) {
      const fw = this.fireworks[i];
      fw.life -= dt;
      const posAttr = fw.points.geometry.getAttribute('position') as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      for (let p = 0; p < arr.length; p += 3) {
        fw.velocities[p] *= 0.985;
        fw.velocities[p + 1] = fw.velocities[p + 1] * 0.985 - 4.2 * dt;
        fw.velocities[p + 2] *= 0.985;
        arr[p] += fw.velocities[p] * dt;
        arr[p + 1] += fw.velocities[p + 1] * dt;
        arr[p + 2] += fw.velocities[p + 2] * dt;
      }
      posAttr.needsUpdate = true;
      const mat = fw.points.material as THREE.PointsMaterial;
      const lifeRatio = Math.max(0, fw.life / fw.maxLife);
      mat.opacity = fw.celebratory
        ? Math.min(1, lifeRatio * 1.35)
        : lifeRatio * nightBlend;
      if (fw.life <= 0) {
        this.root.remove(fw.points);
        fw.points.geometry.dispose();
        mat.dispose();
        this.fireworks.splice(i, 1);
      }
    }

    // Update 3D tumbling celebratory confetti ribbons
    if (this.confettiActiveCount > 0) {
      let alive = 0;
      for (let i = 0; i < this.confettiPool.length; i++) {
        const c = this.confettiPool[i];
        if (!c.active) continue;

        c.life -= dt;
        if (c.life <= 0) {
          c.active = false;
          this.confettiDummy.position.set(0, -100, 0);
          this.confettiDummy.scale.set(0, 0, 0);
          this.confettiDummy.updateMatrix();
          this.confettiInstanced.setMatrixAt(i, this.confettiDummy.matrix);
          continue;
        }

        alive += 1;
        // Air drag + gentle gravity + fluttering lateral sway + crosswind drift
        const drag = Math.exp(-dt * 1.85);
        c.vx = c.vx * drag + (windForce * 1.4 + Math.sin(time * c.flutterFreq + c.flutterPhase) * 2.1) * dt;
        c.vy = Math.max(-2.6, c.vy * drag - 4.4 * dt);
        c.vz = c.vz * drag + (speed * 0.24 + Math.cos(time * c.flutterFreq * 0.8 + c.flutterPhase) * 1.1) * dt;

        c.x += c.vx * dt;
        c.y += c.vy * dt;
        c.z += c.vz * dt;

        c.rx += c.vrx * dt;
        c.ry += c.vry * dt;
        c.rz += c.vrz * dt;

        const lifeRatio = Math.max(0, c.life / c.maxLife);
        const fadeScale = lifeRatio < 0.22 ? lifeRatio / 0.22 : 1.0;

        this.confettiDummy.position.set(c.x, c.y, c.z);
        this.confettiDummy.rotation.set(c.rx, c.ry, c.rz);
        this.confettiDummy.scale.set(c.scaleX * fadeScale, c.scaleY * fadeScale, 1);
        this.confettiDummy.updateMatrix();
        this.confettiInstanced.setMatrixAt(i, this.confettiDummy.matrix);
      }
      this.confettiActiveCount = alive;
      this.confettiInstanced.instanceMatrix.needsUpdate = true;
      if (alive === 0) {
        this.confettiInstanced.visible = false;
      }
    }

    // Scroll tightrope pylons at exact 1:1 meter pace
    const totalPylonSpan = this.pylons.length * this.pylonSpacing;
    this.pylons.forEach((p, idx) => {
      let z = (-idx * this.pylonSpacing - 12) + meters;
      while (z > 14) z -= totalPylonSpan;
      while (z < 14 - totalPylonSpan) z += totalPylonSpan;
      p.position.z = z;
    });

    // Update swinging lanterns, narrow rail sections, rooftop checkpoints, musical chimes & trick gates
    this.updateLanternsAndRails(lanterns, narrowRails, meters, nightBlend, time);
    this.updateCheckpoints(checkpoints, meters, nightBlend, time);
    this.updateChimes(chimes, meters, nightBlend, time, windForce, speed, dt);
    this.updateTrickGates(trickGates, meters, nightBlend, time);

    // Wind gust atmospheric ribbons + pre-gust telegraph warning shimmer sweeping toward the rope
    const absWind = Math.abs(windForce);
    const absTelegraph = Math.abs(windTelegraph);
    const isTelegraphing = absTelegraph > 0.08;
    const windDir = isTelegraphing ? Math.sign(windTelegraph) : Math.sign(windForce) || 1;
    const heavyBoost = heavyStormGustActive ? 1.45 : 1.0;
    const effectiveMag = (isTelegraphing ? 0.65 + absTelegraph * 1.35 : absWind) * heavyBoost;
    const streakAlpha = isTelegraphing
      ? Math.min(0.86, 0.34 + absTelegraph * (0.36 + 0.16 * Math.sin(time * 22)))
      : Math.max(0, Math.min(heavyStormGustActive ? 0.92 : 0.75, (absWind - 0.14) * 0.56 * heavyBoost));
    const telegraphColor =
      nightBlend > 0.5 || rainIntensity > 0.45 ? 0x7ef9ff : 0xffe066;
    const gustColor =
      heavyStormGustActive
        ? 0xd4f7ff
        : rainIntensity > 0.35
          ? 0x9ce2ff
          : nightBlend > 0.5
            ? 0x6ef7ff
            : 0xffdf9e;

    for (const s of this.windStreaks) {
      const mat = s.mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = streakAlpha;
      mat.color.setHex(isTelegraphing ? telegraphColor : gustColor);
      if (streakAlpha > 0.01) {
        s.x += windDir * (s.speed + effectiveMag * 12.5) * dt;
        if (isTelegraphing) {
          // Sweep from the incoming windward side directly across toward the rope
          if (windDir > 0 && s.x > 3.5) s.x = -11.5 - Math.random() * 2.5;
          if (windDir < 0 && s.x < -3.5) s.x = 11.5 + Math.random() * 2.5;
        } else {
          if (s.x > 11) s.x = -11;
          if (s.x < -11) s.x = 11;
        }
        s.z += speed * 0.45 * dt;
        if (s.z > 4) s.z = -26;
        const swirlY = isTelegraphing
          ? Math.sin(time * 9.5 + s.phase) * 0.32
          : Math.sin(time * 5 + s.phase) * (heavyStormGustActive ? 0.24 : 0.14);
        s.mesh.position.set(s.x, s.y + swirlY, s.z);
        s.mesh.rotation.z = windDir * (isTelegraphing ? -0.11 : heavyStormGustActive ? -0.12 : -0.07);
        const sc = isTelegraphing ? 1.35 : heavyStormGustActive ? 1.48 : 1.0;
        s.mesh.scale.set(sc, sc, 1.0);
      }
    }

    // 3D slanted rain streaks
    this.rainInstanced.visible = rainIntensity > 0.02;
    this.rainMaterial.opacity = rainIntensity * 0.65;
    if (rainIntensity > 0.02) {
      const windTiltZ = Math.atan2(windForce * 3.4, 21.0);
      for (let i = 0; i < this.rainDrops.length; i++) {
        const d = this.rainDrops[i];
        d.x += windForce * 3.4 * dt;
        d.y -= d.speed * dt;
        d.z += speed * 0.55 * dt;
        if (d.y < -1.5) {
          d.x = (Math.random() - 0.5) * 20;
          d.y = 12 + Math.random() * 2.5;
          d.z = -Math.random() * 26 + 3;
        }
        this.rainDummy.position.set(d.x, d.y, d.z);
        this.rainDummy.rotation.set(0, 0, windTiltZ);
        this.rainDummy.scale.set(1, d.length * (0.85 + rainIntensity * 0.4), 1);
        this.rainDummy.updateMatrix();
        this.rainInstanced.setMatrixAt(i, this.rainDummy.matrix);
      }
      this.rainInstanced.instanceMatrix.needsUpdate = true;

      this.splashTimer -= dt * (1 + rainIntensity * 2.8);
      if (this.splashTimer <= 0 && this.ropeSplashes.length < 28) {
        this.splashTimer = 0.05;
        this.spawnRopeSplash();
      }
    }

    // Update rope rain splashes
    for (let i = this.ropeSplashes.length - 1; i >= 0; i--) {
      const sp = this.ropeSplashes[i];
      sp.velY -= 9.8 * dt;
      sp.mesh.position.x += sp.velX * dt;
      sp.mesh.position.y += sp.velY * dt;
      sp.mesh.position.z += speed * dt;
      sp.life -= dt;
      const mat = sp.mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = Math.max(0, (sp.life / sp.maxLife) * 0.8);
      if (sp.life <= 0) {
        this.root.remove(sp.mesh);
        mat.dispose();
        this.ropeSplashes.splice(i, 1);
      }
    }

    // Sunset golden bokeh dust motes / night neon fireflies with gentle buoyant drift
    const dustMat = this.dustPoints.material as THREE.PointsMaterial;
    dustMat.color.setHex(nightBlend > 0.5 ? 0x7ef9ff : 0xffd996);
    dustMat.opacity = Math.max(0, (0.50 + nightBlend * 0.18 + 0.08 * Math.sin(time * 2.1)) * (1 - rainIntensity));
    const dustPosAttr = this.dustPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
    const dustArr = dustPosAttr.array as Float32Array;
    for (let i = 0; i < this.dustBaseY.length; i++) {
      dustArr[i * 3 + 1] = this.dustBaseY[i] + Math.sin(time * 0.9 + this.dustPhases[i]) * 0.35;
    }
    dustPosAttr.needsUpdate = true;
    this.dustPoints.rotation.y = Math.sin(time * 0.16) * 0.09;
  }
}
