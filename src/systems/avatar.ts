import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  AVATAR_VARIANTS,
  AvatarVariantId,
  BirdObstacleState,
  ChefHatId,
  CollectiblePlateState,
  CustomPlateConfig,
  DEFAULT_CUSTOM_PLATE,
  SwoopingBirdState,
  TrayDesignId,
} from '../types';
import { createMicroDetailPbr } from './pbrTextures';
import { applyCustomPlateMaterials, createCustomPlateTexture } from './plateDesigner';

interface ShatterShard {
  mesh: THREE.Object3D;
  vel: THREE.Vector3;
  angVel: THREE.Vector3;
  life: number;
}

interface FlyingPlate {
  mesh: THREE.Object3D;
  vel: THREE.Vector3;
  angVel: THREE.Vector3;
  shattered: boolean;
  shatterTimer: number;
}

interface SparkleParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  grow?: boolean;
}

export class AvatarAndPropsSystem {
  public readonly root = new THREE.Group();
  private readonly loader = new GLTFLoader();
  private readonly maxAnisotropy: number;

  // Templates loaded from GLB
  private plateTemplate: THREE.Object3D | null = null;
  private shardTemplate: THREE.Object3D | null = null;
  private birdTemplate: THREE.Object3D | null = null;

  // Player rig nodes
  private avatarRoot: THREE.Object3D | null = null;
  private hips: THREE.Object3D | null = null;
  private torso: THREE.Object3D | null = null;
  private head: THREE.Object3D | null = null;
  private scarf: THREE.Object3D | null = null;
  private armL: THREE.Object3D | null = null;
  private forearmL: THREE.Object3D | null = null;
  private armR: THREE.Object3D | null = null;
  private legL: THREE.Object3D | null = null;
  private legR: THREE.Object3D | null = null;
  private shinL: THREE.Object3D | null = null;
  private shinR: THREE.Object3D | null = null;
  private trayPivot: THREE.Object3D | null = null;

  // Unicycle rig
  private unicycleRoot: THREE.Object3D | null = null;
  private wheelPivot: THREE.Object3D | null = null;

  // Named materials & custom accessories for live customization
  private variantMaterials = new Map<string, THREE.MeshPhysicalMaterial>();
  private currentVariant: AvatarVariantId = 'classic';
  private currentHat: ChefHatId = 'classic_toque';
  private currentTray: TrayDesignId = 'porcelain_classic';
  private defaultHatMeshes: THREE.Mesh[] = [];
  private hatAccessories = new Map<ChefHatId, THREE.Group>();
  private costumeAccessories = new Map<AvatarVariantId, THREE.Group>();
  private propellerBladePivot: THREE.Object3D | null = null;
  private royalCapePivot: THREE.Object3D | null = null;
  private neonCostumeMat: THREE.MeshStandardMaterial | null = null;
  private chefRawTemplate: THREE.Object3D | null = null;
  private trayRimMeshes = new Map<TrayDesignId, THREE.Object3D>();
  private holoRimMat: THREE.MeshStandardMaterial | null = null;
  private neonVisorMat: THREE.MeshStandardMaterial | null = null;

  // Stacked plates on tray & Custom Plate Designer shared PBR materials
  private readonly stackGroup = new THREE.Group();
  private stackedPlateMeshes: THREE.Object3D[] = [];
  private stackedPlateIsGolden: boolean[] = [];
  private targetStackCount = 3;
  private customPlateMat: THREE.MeshPhysicalMaterial | null = null;
  private customPlateRimMat: THREE.MeshPhysicalMaterial | null = null;
  private customPlateTexture: THREE.CanvasTexture | null = null;
  private currentPlateConfig: CustomPlateConfig = { ...DEFAULT_CUSTOM_PLATE };
  private goldenPlateMat: THREE.MeshPhysicalMaterial | null = null;

  // 2P Co-op partner chef rig & giant shared banquet platter
  private coopModeActive = false;
  private p2AvatarRoot: THREE.Object3D | null = null;
  private p2Hips: THREE.Object3D | null = null;
  private p2Torso: THREE.Object3D | null = null;
  private p2Head: THREE.Object3D | null = null;
  private p2Scarf: THREE.Object3D | null = null;
  private p2ArmL: THREE.Object3D | null = null;
  private p2ForearmL: THREE.Object3D | null = null;
  private p2ArmR: THREE.Object3D | null = null;
  private p2LegL: THREE.Object3D | null = null;
  private p2LegR: THREE.Object3D | null = null;
  private p2ShinL: THREE.Object3D | null = null;
  private p2ShinR: THREE.Object3D | null = null;
  private p2TrayPivot: THREE.Object3D | null = null;
  private p2SmoothTorsoZ = 0;
  private p2SmoothArmLZ = 0;
  private coopPlatterPivot = new THREE.Group();
  private coopStackGroup = new THREE.Group();
  private coopPlateMeshes: THREE.Object3D[] = [];

  // Active world collectibles & birds
  private collectibleMeshes = new Map<number, THREE.Object3D>();
  private birdMeshes = new Map<number, { root: THREE.Object3D; wingL: THREE.Object3D | null; wingR: THREE.Object3D | null }>();
  private swoopBirdMeshes = new Map<
    number,
    {
      root: THREE.Object3D;
      wingL: THREE.Object3D | null;
      wingR: THREE.Object3D | null;
      arcGroup: THREE.Group;
      arcMat: THREE.LineBasicMaterial;
      apexRing: THREE.Mesh;
      apexMat: THREE.MeshBasicMaterial;
      trailAcc: number;
    }
  >();

  // Dramatic shatter, ceramic dust & sparkle physics
  private flyingPlates: FlyingPlate[] = [];
  private shards: ShatterShard[] = [];
  private sparkles: SparkleParticle[] = [];
  private readonly sparkleGeo = new THREE.OctahedronGeometry(0.06, 0);
  private readonly dustGeo = new THREE.SphereGeometry(0.09, 8, 8);
  private readonly dropGeo = new THREE.SphereGeometry(0.024, 6, 6);
  private readonly streakGeo = new THREE.BoxGeometry(0.46, 0.024, 0.024);

  // Animation accumulators & smooth joint state
  private avatarBaseY = 0;
  private unicycleBaseY = 0;
  private walkCycle = 0;
  private wheelAngle = 0;
  private failAnimTime = 0;
  private isFailed = false;
  private failDir = 1;
  private traySplashTimer = 0;
  private goldenTrailTimer = 0;
  private smoothTorsoZ = 0;
  private smoothArmLZ = 0;

  constructor(private readonly scene: THREE.Scene, renderer?: THREE.WebGLRenderer) {
    this.maxAnisotropy = renderer ? Math.min(16, renderer.capabilities.getMaxAnisotropy()) : 8;
    this.scene.add(this.root);
  }

  private ensureSmoothNormals(mesh: THREE.Mesh): void {
    const geo = mesh.geometry;
    if (geo && !geo.getAttribute('normal')) {
      geo.computeVertexNormals();
    }
  }

  public async loadAssets(): Promise<void> {
    const [chefGltf, uniGltf, birdGltf, plateGltf, shardGltf] = await Promise.all([
      this.loader.loadAsync('assets/models/chef_avatar.glb'),
      this.loader.loadAsync('assets/models/unicycle.glb'),
      this.loader.loadAsync('assets/models/bird.glb'),
      this.loader.loadAsync('assets/models/plate.glb'),
      this.loader.loadAsync('assets/models/shard.glb'),
    ]);

    const micro = createMicroDetailPbr(this.maxAnisotropy);

    // Shared realistic PBR porcelain glaze & crisp 24k gold rim materials (updated live by Plate Designer)
    const porcelainMat = new THREE.MeshPhysicalMaterial({
      name: 'mat_ceramic',
      color: 0xffffff,
      roughness: 0.08,
      metalness: 0.02,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      ior: 1.56,
      reflectivity: 0.98,
      iridescence: 0.15,
      iridescenceIOR: 1.36,
      normalMap: micro.porcelainNormal,
      normalScale: new THREE.Vector2(0.26, 0.26),
      roughnessMap: micro.porcelainRoughness,
      envMapIntensity: 1.35,
    });
    const goldRimMat = new THREE.MeshPhysicalMaterial({
      name: 'mat_plate_gold',
      color: 0xdca93a,
      roughness: 0.11,
      metalness: 0.98,
      clearcoat: 0.72,
      clearcoatRoughness: 0.05,
      normalMap: micro.brushedMetalNormal,
      normalScale: new THREE.Vector2(0.18, 0.18),
      envMapIntensity: 2.35,
    });
    this.customPlateMat = porcelainMat;
    this.customPlateRimMat = goldRimMat;
    this.goldenPlateMat = new THREE.MeshPhysicalMaterial({
      name: 'mat_golden_plate',
      color: 0xffd24c,
      roughness: 0.09,
      metalness: 0.98,
      clearcoat: 0.95,
      clearcoatRoughness: 0.04,
      emissive: new THREE.Color(0xff9c1a),
      emissiveIntensity: 0.62,
      envMapIntensity: 2.55,
    });

    // Store reusable templates and upgrade PBR reflections for glossy ceramic & metallic gleam
    this.plateTemplate = plateGltf.scene;
    this.shardTemplate = shardGltf.scene;
    this.birdTemplate = birdGltf.scene;

    for (const tpl of [this.plateTemplate, this.shardTemplate]) {
      tpl.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          const mesh = child as THREE.Mesh;
          this.ensureSmoothNormals(mesh);
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          const oldMat = mesh.material as THREE.MeshStandardMaterial;
          if (oldMat?.name === 'mat_plate_gold') {
            mesh.material = goldRimMat;
          } else {
            // Project clean top-down planar UVs onto the plate body so circular canvas patterns map centered & distortion-free
            this.projectPlateTopDownUVs(mesh);
            mesh.material = porcelainMat;
          }
        }
      });
    }

    this.applyCustomPlate(this.currentPlateConfig);

    this.birdTemplate.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        this.ensureSmoothNormals(mesh);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        const oldMat = mesh.material as THREE.MeshStandardMaterial;
        if (oldMat) {
          if (oldMat.name === 'mat_bird_eye') {
            mesh.material = new THREE.MeshPhysicalMaterial({
              color: oldMat.color.clone(),
              roughness: 0.05,
              metalness: 0.06,
              clearcoat: 1.0,
              clearcoatRoughness: 0.02,
              envMapIntensity: 1.9,
            });
          } else {
            oldMat.roughness = oldMat.name === 'mat_bird_beak' ? 0.32 : 0.64;
            oldMat.envMapIntensity = 1.12;
          }
        }
      }
    });

    // Setup chef avatar with high-definition PBR physical materials (cotton twill weave, pleated toque,
    // pebbled leather shoes, spun brushed chrome tray, dermal skin pores, anisotropic hair strands)
    this.chefRawTemplate = chefGltf.scene.clone(true);
    this.avatarRoot = chefGltf.scene;
    const upgradedChefMats = new Map<string, THREE.MeshPhysicalMaterial>();

    this.avatarRoot.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        this.ensureSmoothNormals(mesh);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        const oldMat = mesh.material as THREE.MeshStandardMaterial;
        const matName = oldMat?.name || '';
        if (!matName) return;

        let phys = upgradedChefMats.get(matName);
        if (!phys) {
          const baseCol = oldMat.color ? oldMat.color.clone() : new THREE.Color(0xffffff);
          if (matName === 'mat_tray') {
            phys = new THREE.MeshPhysicalMaterial({
              name: matName,
              color: 0xe8edf4,
              metalness: 0.97,
              roughness: 0.13,
              normalMap: micro.brushedMetalNormal,
              normalScale: new THREE.Vector2(0.48, 0.48),
              roughnessMap: micro.brushedMetalRoughness,
              clearcoat: 0.68,
              clearcoatRoughness: 0.05,
              envMapIntensity: 2.4,
            });
          } else if (matName === 'mat_metal') {
            phys = new THREE.MeshPhysicalMaterial({
              name: matName,
              color: baseCol,
              metalness: 0.96,
              roughness: 0.11,
              normalMap: micro.brushedMetalNormal,
              normalScale: new THREE.Vector2(0.22, 0.22),
              clearcoat: 0.6,
              clearcoatRoughness: 0.05,
              envMapIntensity: 2.25,
            });
          } else if (matName === 'mat_shoe') {
            phys = new THREE.MeshPhysicalMaterial({
              name: matName,
              color: baseCol,
              metalness: 0.08,
              roughness: 0.28,
              normalMap: micro.leatherNormal,
              normalScale: new THREE.Vector2(0.75, 0.75),
              roughnessMap: micro.leatherRoughness,
              clearcoat: 0.54,
              clearcoatRoughness: 0.16,
              envMapIntensity: 1.45,
            });
          } else if (matName === 'mat_hat') {
            phys = new THREE.MeshPhysicalMaterial({
              name: matName,
              color: baseCol,
              metalness: 0.0,
              roughness: 0.84,
              normalMap: micro.toqueNormal,
              normalScale: new THREE.Vector2(0.95, 0.95),
              roughnessMap: micro.fabricRoughness,
              sheen: 0.62,
              sheenRoughness: 0.52,
              sheenColor: new THREE.Color(0xfff5e4),
              vertexColors: true,
              envMapIntensity: 0.94,
            });
          } else if (matName === 'mat_jacket' || matName === 'mat_pants' || matName === 'mat_accent') {
            phys = new THREE.MeshPhysicalMaterial({
              name: matName,
              color: baseCol,
              metalness: 0.02,
              roughness: 0.84,
              normalMap: micro.fabricNormal,
              normalScale: new THREE.Vector2(0.82, 0.82),
              roughnessMap: micro.fabricRoughness,
              sheen: 0.62,
              sheenRoughness: 0.54,
              sheenColor: new THREE.Color(0xfff2e0),
              vertexColors: true,
              envMapIntensity: 0.96,
            });
          } else if (matName === 'mat_skin') {
            phys = new THREE.MeshPhysicalMaterial({
              name: matName,
              color: baseCol,
              metalness: 0.0,
              roughness: 0.46,
              normalMap: micro.skinNormal,
              normalScale: new THREE.Vector2(0.32, 0.32),
              roughnessMap: micro.skinRoughness,
              clearcoat: 0.10,
              clearcoatRoughness: 0.52,
              sheen: 0.52,
              sheenRoughness: 0.58,
              sheenColor: new THREE.Color(0xff9f7a),
              vertexColors: true,
              envMapIntensity: 0.90,
            });
          } else if (matName === 'mat_lip') {
            phys = new THREE.MeshPhysicalMaterial({
              name: matName,
              color: baseCol,
              metalness: 0.0,
              roughness: 0.32,
              normalMap: micro.skinNormal,
              normalScale: new THREE.Vector2(0.22, 0.22),
              clearcoat: 0.28,
              clearcoatRoughness: 0.34,
              sheen: 0.28,
              sheenColor: new THREE.Color(0xff9a8a),
              vertexColors: true,
              envMapIntensity: 0.98,
            });
          } else if (matName === 'mat_eye_white') {
            phys = new THREE.MeshPhysicalMaterial({
              name: matName,
              color: 0xf7f5f2,
              metalness: 0.0,
              roughness: 0.06,
              clearcoat: 1.0,
              clearcoatRoughness: 0.03,
              envMapIntensity: 1.45,
            });
          } else if (matName === 'mat_eye_iris') {
            phys = new THREE.MeshPhysicalMaterial({
              name: matName,
              color: baseCol,
              metalness: 0.08,
              roughness: 0.05,
              clearcoat: 1.0,
              clearcoatRoughness: 0.02,
              envMapIntensity: 2.05,
            });
          } else if (matName === 'mat_eye_pupil') {
            phys = new THREE.MeshPhysicalMaterial({
              name: matName,
              color: 0x06060a,
              metalness: 0.0,
              roughness: 0.03,
              clearcoat: 1.0,
              clearcoatRoughness: 0.015,
              envMapIntensity: 2.1,
            });
          } else if (matName === 'mat_hair') {
            phys = new THREE.MeshPhysicalMaterial({
              name: matName,
              color: baseCol,
              metalness: 0.06,
              roughness: 0.36,
              normalMap: micro.hairNormal,
              normalScale: new THREE.Vector2(0.58, 0.58),
              roughnessMap: micro.hairRoughness,
              clearcoat: 0.24,
              clearcoatRoughness: 0.38,
              sheen: 0.56,
              sheenRoughness: 0.34,
              sheenColor: new THREE.Color(0xd8b498),
              vertexColors: true,
              envMapIntensity: 1.15,
            });
          } else {
            phys = new THREE.MeshPhysicalMaterial({
              name: matName,
              color: baseCol,
              roughness: oldMat.roughness ?? 0.5,
              metalness: oldMat.metalness ?? 0.1,
              envMapIntensity: 1.05,
            });
          }
          upgradedChefMats.set(matName, phys);
          this.variantMaterials.set(matName, phys);
        }
        mesh.material = phys;
        if (matName === 'mat_hat' || mesh.name === 'hat_stripe') {
          this.defaultHatMeshes.push(mesh);
        }
      }
    });

    // Ground chef avatar cleanly at y = 0
    const box = new THREE.Box3().setFromObject(this.avatarRoot);
    this.avatarBaseY = -box.min.y;
    this.avatarRoot.position.y = this.avatarBaseY;
    this.root.add(this.avatarRoot);

    // Cache articulated joints
    this.hips = this.avatarRoot.getObjectByName('hips') ?? null;
    this.torso = this.avatarRoot.getObjectByName('torso') ?? null;
    this.head = this.avatarRoot.getObjectByName('head') ?? null;
    this.scarf = this.avatarRoot.getObjectByName('scarf') ?? null;
    this.armL = this.avatarRoot.getObjectByName('arm_L') ?? null;
    this.forearmL = this.avatarRoot.getObjectByName('forearm_L') ?? null;
    this.armR = this.avatarRoot.getObjectByName('arm_R') ?? null;
    this.legL = this.avatarRoot.getObjectByName('leg_L') ?? null;
    this.legR = this.avatarRoot.getObjectByName('leg_R') ?? null;
    this.shinL = this.avatarRoot.getObjectByName('shin_L') ?? null;
    this.shinR = this.avatarRoot.getObjectByName('shin_R') ?? null;
    this.trayPivot = this.avatarRoot.getObjectByName('tray_pivot') ?? null;

    if (this.trayPivot) {
      this.stackGroup.position.set(0, 0.025, 0);
      this.trayPivot.add(this.stackGroup);
    }

    this.buildCustomHatsAndTrays();

    // Setup unicycle with gleaming chrome, clearcoated frame, leather saddle & matte rubber tire
    this.unicycleRoot = uniGltf.scene;
    this.unicycleRoot.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        this.ensureSmoothNormals(mesh);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        const oldMat = mesh.material as THREE.MeshStandardMaterial;
        if (!oldMat) return;
        const name = oldMat.name || '';
        const baseCol = oldMat.color ? oldMat.color.clone() : new THREE.Color(0xcccccc);
        if (name === 'mat_chrome' || oldMat.metalness > 0.5) {
          mesh.material = new THREE.MeshPhysicalMaterial({
            color: baseCol,
            metalness: 0.96,
            roughness: 0.1,
            clearcoat: 0.5,
            envMapIntensity: 2.1,
          });
        } else if (name === 'mat_frame') {
          mesh.material = new THREE.MeshPhysicalMaterial({
            color: baseCol,
            metalness: 0.55,
            roughness: 0.22,
            clearcoat: 0.9,
            clearcoatRoughness: 0.08,
            envMapIntensity: 1.65,
          });
        } else if (name === 'mat_seat') {
          mesh.material = new THREE.MeshPhysicalMaterial({
            color: baseCol,
            metalness: 0.05,
            roughness: 0.36,
            normalMap: micro.leatherNormal,
            normalScale: new THREE.Vector2(0.5, 0.5),
            roughnessMap: micro.leatherRoughness,
            clearcoat: 0.28,
            envMapIntensity: 1.15,
          });
        } else if (name === 'mat_tire') {
          mesh.material = new THREE.MeshStandardMaterial({
            color: baseCol,
            metalness: 0.04,
            roughness: 0.88,
            envMapIntensity: 0.65,
          });
        }
      }
    });
    const uBox = new THREE.Box3().setFromObject(this.unicycleRoot);
    this.unicycleBaseY = -uBox.min.y;
    this.unicycleRoot.position.y = this.unicycleBaseY;
    this.unicycleRoot.visible = false;
    this.wheelPivot = this.unicycleRoot.getObjectByName('wheel_pivot') ?? null;
    this.root.add(this.unicycleRoot);

    this.buildCoopRig(micro);

    this.applyVariant(this.currentVariant);
    this.applyHat(this.currentHat);
    this.applyTray(this.currentTray);
    this.setCoopMode(this.coopModeActive);
    this.syncPlateStack(3);
  }

  private buildCoopRig(micro: ReturnType<typeof createMicroDetailPbr>): void {
    if (!this.avatarRoot) return;

    // Clone partner chef (Player 2) with contrasting Bistro Teal & Gold uniform so P1 & P2 read clearly
    this.p2AvatarRoot = this.avatarRoot.clone(true);
    const p2MatMap = new Map<string, THREE.MeshPhysicalMaterial>();
    this.p2AvatarRoot.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        const srcMat = mesh.material as THREE.MeshPhysicalMaterial;
        const mName = srcMat?.name || '';
        if (!mName) return;
        let cloned = p2MatMap.get(mName);
        if (!cloned) {
          cloned = srcMat.clone();
          if (mName === 'mat_jacket') cloned.color.setHex(0x168f94);
          else if (mName === 'mat_accent') cloned.color.setHex(0xffb703);
          else if (mName === 'mat_hat') cloned.color.setHex(0xffe8a3);
          else if (mName === 'mat_pants') cloned.color.setHex(0x1b2438);
          p2MatMap.set(mName, cloned);
        }
        mesh.material = cloned;
      }
    });

    this.p2AvatarRoot.position.set(0, this.avatarBaseY, -0.68);
    this.p2AvatarRoot.visible = false;
    this.root.add(this.p2AvatarRoot);

    this.p2Hips = this.p2AvatarRoot.getObjectByName('hips') ?? null;
    this.p2Torso = this.p2AvatarRoot.getObjectByName('torso') ?? null;
    this.p2Head = this.p2AvatarRoot.getObjectByName('head') ?? null;
    this.p2Scarf = this.p2AvatarRoot.getObjectByName('scarf') ?? null;
    this.p2ArmL = this.p2AvatarRoot.getObjectByName('arm_L') ?? null;
    this.p2ForearmL = this.p2AvatarRoot.getObjectByName('forearm_L') ?? null;
    this.p2ArmR = this.p2AvatarRoot.getObjectByName('arm_R') ?? null;
    this.p2LegL = this.p2AvatarRoot.getObjectByName('leg_L') ?? null;
    this.p2LegR = this.p2AvatarRoot.getObjectByName('leg_R') ?? null;
    this.p2ShinL = this.p2AvatarRoot.getObjectByName('shin_L') ?? null;
    this.p2ShinR = this.p2AvatarRoot.getObjectByName('shin_R') ?? null;
    this.p2TrayPivot = this.p2AvatarRoot.getObjectByName('tray_pivot') ?? null;
    if (this.p2TrayPivot) {
      // Hide P2's individual solo tray since both chefs carry the giant shared banquet platter
      this.p2TrayPivot.visible = false;
    }

    // Build Giant Shared Banquet Platter spanning between both chefs along the tightrope
    this.coopPlatterPivot = new THREE.Group();
    this.coopPlatterPivot.position.set(0.28, 1.56, 0);
    this.coopPlatterPivot.visible = false;

    const silverMat = new THREE.MeshPhysicalMaterial({
      color: 0xf0f4f8,
      metalness: 0.96,
      roughness: 0.14,
      normalMap: micro.brushedMetalNormal,
      normalScale: new THREE.Vector2(0.32, 0.32),
      clearcoat: 0.65,
      clearcoatRoughness: 0.08,
      envMapIntensity: 2.2,
    });
    const brassMat = new THREE.MeshPhysicalMaterial({
      color: 0xffc847,
      metalness: 0.97,
      roughness: 0.14,
      clearcoat: 0.55,
      envMapIntensity: 2.3,
    });

    // Long gleaming banquet platter deck (oriented along Z between Chef 1 and Chef 2)
    const platterBase = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.42, 0.048, 32), silverMat);
    platterBase.scale.set(0.88, 1, 1.85);
    platterBase.castShadow = true;
    platterBase.receiveShadow = true;
    this.coopPlatterPivot.add(platterBase);

    const goldBorder = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.022, 12, 36), brassMat);
    goldBorder.rotation.x = Math.PI / 2;
    goldBorder.scale.set(0.88, 1.85, 1);
    goldBorder.position.y = 0.024;
    this.coopPlatterPivot.add(goldBorder);

    // Front & rear brass carrying handles for Chef 1 (rear +Z) and Chef 2 (front -Z)
    for (const sign of [-1, 1]) {
      const handle = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.016, 10, 20, Math.PI), brassMat);
      handle.rotation.x = Math.PI / 2;
      handle.rotation.z = sign > 0 ? 0 : Math.PI;
      handle.position.set(0, 0.015, sign * 0.84);
      this.coopPlatterPivot.add(handle);
    }

    // Side golden banquet domes (cloches) flanking the central plate stack
    for (const sign of [-1, 1]) {
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.16, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.5), brassMat);
      dome.position.set(0, 0.03, sign * 0.46);
      dome.castShadow = true;
      this.coopPlatterPivot.add(dome);
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 10), silverMat);
      knob.position.set(0, 0.195, sign * 0.46);
      this.coopPlatterPivot.add(knob);
    }

    this.coopStackGroup = new THREE.Group();
    this.coopStackGroup.position.set(0, 0.035, 0);
    this.coopPlatterPivot.add(this.coopStackGroup);
    this.root.add(this.coopPlatterPivot);
  }

  public setCoopMode(enabled: boolean): void {
    this.coopModeActive = enabled;
    if (this.avatarRoot) {
      this.avatarRoot.position.z = enabled ? 0.68 : 0;
    }
    if (this.p2AvatarRoot) {
      this.p2AvatarRoot.visible = enabled;
      this.p2AvatarRoot.position.z = -0.68;
    }
    if (this.trayPivot) {
      this.trayPivot.visible = !enabled;
    }
    this.coopPlatterPivot.visible = enabled;
    this.syncPlateStack(this.targetStackCount, this.stackedPlateIsGolden);
  }

  private buildCustomHatsAndTrays(): void {
    // 1) Measure exact hat band height & radius in head-local space so accessories fit snugly
    if (this.head && this.avatarRoot) {
      this.avatarRoot.updateMatrixWorld(true);
      const headInv = new THREE.Matrix4().copy(this.head.matrixWorld).invert();
      const hatBox = new THREE.Box3();
      for (const m of this.defaultHatMeshes) {
        const mb = new THREE.Box3().setFromObject(m);
        mb.applyMatrix4(headInv);
        hatBox.union(mb);
      }
      const hasBox = !hatBox.isEmpty();
      const bandY = hasBox ? hatBox.min.y + 0.028 : 0.255;
      const hatRadius = hasBox ? Math.max(0.088, Math.min(0.18, (hatBox.max.x - hatBox.min.x) * 0.42)) : 0.098;

      // --- GOLDEN CROWN TOQUE ---
      const crownGroup = new THREE.Group();
      crownGroup.position.set(0, bandY, 0);
      const goldMat = new THREE.MeshPhysicalMaterial({
        color: 0xffc947,
        metalness: 0.96,
        roughness: 0.14,
        clearcoat: 0.6,
        envMapIntensity: 2.1,
      });
      const rubyMat = new THREE.MeshStandardMaterial({
        color: 0xff2e54,
        emissive: new THREE.Color(0xd9143c),
        emissiveIntensity: 1.35,
        roughness: 0.12,
        metalness: 0.2,
      });
      const band = new THREE.Mesh(
        new THREE.CylinderGeometry(hatRadius * 1.07, hatRadius * 1.04, 0.068, 24, 1, true),
        goldMat
      );
      crownGroup.add(band);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(hatRadius * 1.06, 0.014, 10, 24), goldMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = -0.028;
      crownGroup.add(rim);

      const spikes = 7;
      for (let i = 0; i < spikes; i++) {
        const ang = (i / spikes) * Math.PI * 2;
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.095, 4), goldMat);
        spike.position.set(Math.sin(ang) * hatRadius * 1.05, 0.072, Math.cos(ang) * hatRadius * 1.05);
        spike.rotation.y = ang;
        crownGroup.add(spike);

        const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.017, 0), rubyMat);
        gem.position.set(Math.sin(ang) * (hatRadius * 1.11), 0.008, Math.cos(ang) * (hatRadius * 1.11));
        crownGroup.add(gem);
      }
      crownGroup.visible = false;
      this.head.add(crownGroup);
      this.hatAccessories.set('golden_crown', crownGroup);

      // --- NEON VISOR HAT ---
      const visorGroup = new THREE.Group();
      visorGroup.position.set(0, bandY, 0);
      this.neonVisorMat = new THREE.MeshStandardMaterial({
        color: 0x00f5ff,
        emissive: new THREE.Color(0x00f5ff),
        emissiveIntensity: 1.85,
        roughness: 0.12,
        metalness: 0.25,
        transparent: true,
        opacity: 0.88,
      });
      const visorFrameMat = new THREE.MeshPhysicalMaterial({
        color: 0x161426,
        metalness: 0.82,
        roughness: 0.22,
        clearcoat: 0.85,
      });
      const haloBand = new THREE.Mesh(new THREE.TorusGeometry(hatRadius * 1.06, 0.016, 10, 28), this.neonVisorMat);
      haloBand.rotation.x = Math.PI / 2;
      visorGroup.add(haloBand);

      const frameBand = new THREE.Mesh(
        new THREE.CylinderGeometry(hatRadius * 1.06, hatRadius * 1.05, 0.048, 24),
        visorFrameMat
      );
      frameBand.position.y = 0.012;
      visorGroup.add(frameBand);

      // Forward glowing cyber-brim visor (head faces -Z along the rope)
      const brim = new THREE.Mesh(
        new THREE.CylinderGeometry(hatRadius * 1.32, hatRadius * 1.38, 0.016, 20, 1, false, Math.PI * 0.62, Math.PI * 0.76),
        this.neonVisorMat
      );
      brim.position.set(0, -0.025, -0.03);
      brim.rotation.x = 0.16;
      visorGroup.add(brim);

      visorGroup.visible = false;
      this.head.add(visorGroup);
      this.hatAccessories.set('neon_visor', visorGroup);

      // --- ROYAL BERET ---
      const beretGroup = new THREE.Group();
      beretGroup.position.set(0, bandY + 0.015, 0);
      const velvetMat = new THREE.MeshPhysicalMaterial({
        color: 0x8c1848,
        roughness: 0.88,
        metalness: 0.04,
        sheen: 0.9,
        sheenRoughness: 0.35,
        sheenColor: new THREE.Color(0xff7aa8),
        envMapIntensity: 0.9,
      });
      const beretTrim = new THREE.Mesh(new THREE.TorusGeometry(hatRadius * 0.98, 0.018, 10, 24), goldMat);
      beretTrim.rotation.x = Math.PI / 2;
      beretGroup.add(beretTrim);

      const beretDome = new THREE.Mesh(new THREE.SphereGeometry(hatRadius * 1.32, 24, 16), velvetMat);
      beretDome.scale.set(1.06, 0.44, 1.08);
      beretDome.position.set(0.03, 0.055, 0.01);
      beretDome.rotation.z = -0.18;
      beretGroup.add(beretDome);

      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.012, 0.045, 8), velvetMat);
      stem.position.set(0.05, 0.135, 0.01);
      stem.rotation.z = -0.25;
      beretGroup.add(stem);

      const emblem = new THREE.Mesh(new THREE.OctahedronGeometry(0.024, 0), goldMat);
      emblem.position.set(0, 0.035, -hatRadius * 1.15);
      beretGroup.add(emblem);

      beretGroup.visible = false;
      this.head.add(beretGroup);
      this.hatAccessories.set('royal_beret', beretGroup);

      // --- TRAFFIC CONE HAT ---
      const coneGroup = new THREE.Group();
      coneGroup.position.set(0, bandY - 0.01, 0);
      const coneOrangeMat = new THREE.MeshPhysicalMaterial({
        color: 0xff5a12,
        roughness: 0.34,
        metalness: 0.04,
        clearcoat: 0.45,
        clearcoatRoughness: 0.2,
      });
      const coneStripeMat = new THREE.MeshStandardMaterial({
        color: 0xf7fbff,
        emissive: new THREE.Color(0xd0e8ff),
        emissiveIntensity: 0.35,
        roughness: 0.25,
      });
      const coneBase = new THREE.Mesh(
        new THREE.BoxGeometry(hatRadius * 2.25, 0.036, hatRadius * 2.25),
        coneOrangeMat
      );
      coneBase.position.y = 0.012;
      coneGroup.add(coneBase);
      const coneBody = new THREE.Mesh(
        new THREE.ConeGeometry(hatRadius * 0.96, 0.46, 20),
        coneOrangeMat
      );
      coneBody.position.y = 0.25;
      coneBody.rotation.z = -0.08;
      coneGroup.add(coneBody);
      const stripe1 = new THREE.Mesh(
        new THREE.CylinderGeometry(hatRadius * 0.56, hatRadius * 0.69, 0.075, 20, 1, true),
        coneStripeMat
      );
      stripe1.position.set(0.015, 0.19, 0);
      stripe1.rotation.z = -0.08;
      coneGroup.add(stripe1);
      const stripe2 = new THREE.Mesh(
        new THREE.CylinderGeometry(hatRadius * 0.32, hatRadius * 0.43, 0.055, 20, 1, true),
        coneStripeMat
      );
      stripe2.position.set(0.025, 0.32, 0);
      stripe2.rotation.z = -0.08;
      coneGroup.add(stripe2);
      coneGroup.visible = false;
      this.head.add(coneGroup);
      this.hatAccessories.set('traffic_cone', coneGroup);

      // --- SPINNING PROPELLER CAP ---
      const propGroup = new THREE.Group();
      propGroup.position.set(0, bandY - 0.01, 0);
      const capColors = [0xff4d6d, 0x2ec4ff, 0xffd166, 0x38e89c];
      for (let i = 0; i < 4; i++) {
        const panelMat = new THREE.MeshPhysicalMaterial({
          color: capColors[i],
          roughness: 0.62,
          metalness: 0.05,
        });
        const panel = new THREE.Mesh(
          new THREE.SphereGeometry(
            hatRadius * 1.12,
            10,
            12,
            (i * Math.PI) / 2,
            Math.PI / 2,
            0,
            Math.PI * 0.52
          ),
          panelMat
        );
        propGroup.add(panel);
      }
      const capBrim = new THREE.Mesh(
        new THREE.CylinderGeometry(hatRadius * 1.15, hatRadius * 1.24, 0.02, 18, 1, false, Math.PI * 0.62, Math.PI * 0.76),
        new THREE.MeshStandardMaterial({ color: 0x1e56d9, roughness: 0.5 })
      );
      capBrim.position.set(0, 0.008, -0.045);
      capBrim.rotation.x = 0.12;
      propGroup.add(capBrim);
      const propStem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.012, 0.015, 0.08, 10),
        goldMat
      );
      propStem.position.y = hatRadius * 1.12 + 0.03;
      propGroup.add(propStem);
      const bladePivot = new THREE.Group();
      bladePivot.position.y = hatRadius * 1.12 + 0.072;
      const bladeMat = new THREE.MeshPhysicalMaterial({
        color: 0xffe066,
        metalness: 0.35,
        roughness: 0.25,
        clearcoat: 0.6,
      });
      const bladeA = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.012, 0.046), bladeMat);
      const bladeB = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.012, 0.30), bladeMat);
      const spinnerCap = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 10), rubyMat);
      bladePivot.add(bladeA, bladeB, spinnerCap);
      propGroup.add(bladePivot);
      this.propellerBladePivot = bladePivot;
      propGroup.visible = false;
      this.head.add(propGroup);
      this.hatAccessories.set('propeller_cap', propGroup);

      // --- PIZZA BOX HAT ---
      const pizzaGroup = new THREE.Group();
      pizzaGroup.position.set(0, bandY + 0.02, 0);
      const cardboardMat = new THREE.MeshStandardMaterial({
        color: 0xd9a066,
        roughness: 0.88,
        metalness: 0.02,
      });
      const boxBase = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.068, 0.42), cardboardMat);
      boxBase.position.y = 0.036;
      boxBase.rotation.y = 0.14;
      boxBase.rotation.z = -0.06;
      pizzaGroup.add(boxBase);
      const boxLidStamp = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.11, 0.008, 20),
        new THREE.MeshStandardMaterial({ color: 0xd62828, roughness: 0.65 })
      );
      boxLidStamp.position.set(0.004, 0.074, 0);
      boxLidStamp.rotation.z = -0.06;
      pizzaGroup.add(boxLidStamp);
      const cheeseSlice = new THREE.Mesh(
        new THREE.ConeGeometry(0.075, 0.012, 3),
        new THREE.MeshStandardMaterial({ color: 0xffd166, roughness: 0.55 })
      );
      cheeseSlice.position.set(0.004, 0.082, 0);
      cheeseSlice.rotation.z = -0.06;
      pizzaGroup.add(cheeseSlice);
      // Stacked second mini pizza box on top for extra comedy
      const miniBox = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.055, 0.32), cardboardMat);
      miniBox.position.set(-0.01, 0.098, 0.01);
      miniBox.rotation.y = -0.22;
      miniBox.rotation.z = 0.05;
      pizzaGroup.add(miniBox);
      pizzaGroup.visible = false;
      this.head.add(pizzaGroup);
      this.hatAccessories.set('pizza_box', pizzaGroup);

      // --- TOWERING SOMBRERO ---
      const sombreroGroup = new THREE.Group();
      sombreroGroup.position.set(0, bandY + 0.01, 0);
      const strawMat = new THREE.MeshStandardMaterial({
        color: 0xe8b954,
        roughness: 0.82,
        metalness: 0.05,
      });
      const trimRedMat = new THREE.MeshStandardMaterial({
        color: 0xd92638,
        roughness: 0.65,
      });
      const trimTealMat = new THREE.MeshStandardMaterial({
        color: 0x10b8a6,
        roughness: 0.65,
      });
      const sBrim = new THREE.Mesh(
        new THREE.CylinderGeometry(hatRadius * 2.55, hatRadius * 2.35, 0.035, 28),
        strawMat
      );
      sBrim.position.y = 0.01;
      sombreroGroup.add(sBrim);
      const sRimCurve = new THREE.Mesh(
        new THREE.TorusGeometry(hatRadius * 2.45, 0.022, 10, 28),
        trimRedMat
      );
      sRimCurve.rotation.x = Math.PI / 2;
      sRimCurve.position.y = 0.028;
      sombreroGroup.add(sRimCurve);
      const sCrown = new THREE.Mesh(
        new THREE.CylinderGeometry(hatRadius * 0.65, hatRadius * 1.05, 0.32, 20),
        strawMat
      );
      sCrown.position.y = 0.17;
      sombreroGroup.add(sCrown);
      const sBand = new THREE.Mesh(
        new THREE.CylinderGeometry(hatRadius * 0.96, hatRadius * 1.06, 0.06, 20),
        trimTealMat
      );
      sBand.position.y = 0.065;
      sombreroGroup.add(sBand);
      // Festive hanging gold pom-poms around brim
      for (let i = 0; i < 10; i++) {
        const ang = (i / 10) * Math.PI * 2;
        const pom = new THREE.Mesh(
          new THREE.SphereGeometry(0.022, 8, 8),
          i % 2 === 0 ? goldMat : trimRedMat
        );
        pom.position.set(Math.sin(ang) * hatRadius * 2.45, -0.012, Math.cos(ang) * hatRadius * 2.45);
        sombreroGroup.add(pom);
      }
      sombreroGroup.visible = false;
      this.head.add(sombreroGroup);
      this.hatAccessories.set('sombrero', sombreroGroup);
    }

    // 1b) Build 3D costume accessories attached to torso (Royal Cape, Golden Tuxedo bowtie, Cyberpunk neon collar, Raincoat reflective stripes)
    if (this.torso) {
      const goldAccMat = new THREE.MeshPhysicalMaterial({
        color: 0xffd166,
        metalness: 0.96,
        roughness: 0.14,
        clearcoat: 0.6,
      });

      // --- ROYAL CAPE ---
      const capeGroup = new THREE.Group();
      const capePivot = new THREE.Group();
      capePivot.position.set(0, 0.45, 0.12);
      const capeMat = new THREE.MeshPhysicalMaterial({
        color: 0xa6123a,
        roughness: 0.78,
        metalness: 0.08,
        sheen: 0.95,
        sheenRoughness: 0.32,
        sheenColor: new THREE.Color(0xff6b8b),
        side: THREE.DoubleSide,
      });
      const capeBody = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.78, 0.028), capeMat);
      capeBody.position.set(0, -0.38, 0.06);
      capeBody.rotation.x = 0.18;
      capeBody.castShadow = true;
      capePivot.add(capeBody);
      const capeGoldHem = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.05, 0.034), goldAccMat);
      capeGoldHem.position.set(0, -0.75, 0.13);
      capeGoldHem.rotation.x = 0.18;
      capePivot.add(capeGoldHem);
      // Shoulder gold clasps
      for (const sx of [-0.19, 0.19]) {
        const clasp = new THREE.Mesh(new THREE.OctahedronGeometry(0.036, 0), goldAccMat);
        clasp.position.set(sx, 0.37, 0.1);
        capeGroup.add(clasp);
      }
      capeGroup.add(capePivot);
      capeGroup.visible = false;
      this.torso.add(capeGroup);
      this.royalCapePivot = capePivot;
      this.costumeAccessories.set('royal_cape', capeGroup);

      // --- GOLDEN TUXEDO BOWTIE & LAPELS ---
      const tuxGroup = new THREE.Group();
      const bowCenter = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 10), goldAccMat);
      bowCenter.position.set(0, 0.32, -0.155);
      tuxGroup.add(bowCenter);
      for (const sx of [-1, 1]) {
        const wing = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.072, 4), goldAccMat);
        wing.position.set(sx * 0.045, 0.32, -0.155);
        wing.rotation.z = sx * (Math.PI / 2);
        tuxGroup.add(wing);

        const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.26, 0.024), goldAccMat);
        lapel.position.set(sx * 0.075, 0.19, -0.145);
        lapel.rotation.z = -sx * 0.22;
        tuxGroup.add(lapel);
      }
      tuxGroup.visible = false;
      this.torso.add(tuxGroup);
      this.costumeAccessories.set('golden_tuxedo', tuxGroup);

      // --- NEON CYBERPUNK COLLAR & SHOULDER STRIPS ---
      const neonGroup = new THREE.Group();
      this.neonCostumeMat = new THREE.MeshStandardMaterial({
        color: 0x00f5ff,
        emissive: new THREE.Color(0x00f5ff),
        emissiveIntensity: 1.9,
        roughness: 0.15,
        metalness: 0.2,
      });
      const cyberCollar = new THREE.Mesh(
        new THREE.TorusGeometry(0.16, 0.018, 10, 24),
        this.neonCostumeMat
      );
      cyberCollar.rotation.x = Math.PI / 2;
      cyberCollar.position.set(0, 0.37, 0);
      neonGroup.add(cyberCollar);
      for (const sx of [-0.21, 0.21]) {
        const pad = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.035, 0.18), this.neonCostumeMat);
        pad.position.set(sx, 0.33, 0);
        neonGroup.add(pad);
      }
      neonGroup.visible = false;
      this.torso.add(neonGroup);
      this.costumeAccessories.set('neon', neonGroup);

      // --- STORMY RAINCOAT REFLECTIVE STRIPES ---
      const rainGroup = new THREE.Group();
      const hiVisMat = new THREE.MeshStandardMaterial({
        color: 0xe6faff,
        emissive: new THREE.Color(0x9be8ff),
        emissiveIntensity: 0.55,
        roughness: 0.2,
        metalness: 0.4,
      });
      const beltStripe = new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.21, 0.042, 20), hiVisMat);
      beltStripe.position.set(0, 0.08, 0);
      rainGroup.add(beltStripe);
      for (const sx of [-0.11, 0.11]) {
        const suspender = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.28, 0.27), hiVisMat);
        suspender.position.set(sx, 0.22, 0);
        rainGroup.add(suspender);
      }
      rainGroup.visible = false;
      this.torso.add(rainGroup);
      this.costumeAccessories.set('storm_raincoat', rainGroup);
    }

    // 2) Build decorative metallic/neon rim accents around the serving tray
    if (this.trayPivot) {
      const trayRadius = 0.392;

      const copperRimMat = new THREE.MeshPhysicalMaterial({
        color: 0xffb86c,
        metalness: 0.95,
        roughness: 0.16,
        clearcoat: 0.5,
        envMapIntensity: 2.0,
      });
      const copperRim = new THREE.Mesh(new THREE.TorusGeometry(trayRadius, 0.014, 10, 32), copperRimMat);
      copperRim.rotation.x = Math.PI / 2;
      copperRim.position.y = 0.018;
      copperRim.visible = false;
      this.trayPivot.add(copperRim);
      this.trayRimMeshes.set('copper_bistro', copperRim);

      const goldTrimMat = new THREE.MeshPhysicalMaterial({
        color: 0xffd166,
        metalness: 0.98,
        roughness: 0.12,
        clearcoat: 0.7,
        envMapIntensity: 2.3,
      });
      const obsidianRimGroup = new THREE.Group();
      const topGoldRing = new THREE.Mesh(new THREE.TorusGeometry(trayRadius, 0.016, 10, 32), goldTrimMat);
      topGoldRing.rotation.x = Math.PI / 2;
      topGoldRing.position.y = 0.02;
      const botGoldRing = new THREE.Mesh(new THREE.TorusGeometry(trayRadius * 0.88, 0.01, 8, 28), goldTrimMat);
      botGoldRing.rotation.x = Math.PI / 2;
      botGoldRing.position.y = -0.012;
      obsidianRimGroup.add(topGoldRing, botGoldRing);
      obsidianRimGroup.visible = false;
      this.trayPivot.add(obsidianRimGroup);
      this.trayRimMeshes.set('obsidian_gold', obsidianRimGroup);

      this.holoRimMat = new THREE.MeshStandardMaterial({
        color: 0x00f5ff,
        emissive: new THREE.Color(0x00f5ff),
        emissiveIntensity: 1.9,
        roughness: 0.1,
        metalness: 0.3,
      });
      const holoRim = new THREE.Mesh(new THREE.TorusGeometry(trayRadius + 0.004, 0.016, 10, 32), this.holoRimMat);
      holoRim.rotation.x = Math.PI / 2;
      holoRim.position.y = 0.02;
      holoRim.visible = false;
      this.trayPivot.add(holoRim);
      this.trayRimMeshes.set('holographic_neon', holoRim);
    }
  }

  public getGhostTemplates(): { chefTemplate: THREE.Object3D | null; plateTemplate: THREE.Object3D | null } {
    return {
      chefTemplate: this.chefRawTemplate,
      plateTemplate: this.plateTemplate,
    };
  }

  public applyVariant(id: AvatarVariantId): void {
    this.currentVariant = id;
    const v = AVATAR_VARIANTS.find((item) => item.id === id) ?? AVATAR_VARIANTS[0];
    const setCol = (matName: string, hex: number) => {
      const m = this.variantMaterials.get(matName);
      if (m) m.color.setHex(hex);
    };
    setCol('mat_jacket', v.jacket);
    setCol('mat_accent', v.accent);
    setCol('mat_pants', v.pants);
    setCol('mat_skin', v.skin);
    setCol('mat_shoe', v.shoe);
    setCol('mat_metal', v.metal);

    // Special surface finishes for special costumes
    const jacketMat = this.variantMaterials.get('mat_jacket');
    if (jacketMat) {
      if (id === 'storm_raincoat') {
        jacketMat.roughness = 0.24;
        jacketMat.clearcoat = 0.92;
        jacketMat.clearcoatRoughness = 0.12;
        jacketMat.emissive.setHex(0x281c00);
        jacketMat.emissiveIntensity = 0.14;
      } else if (id === 'neon') {
        jacketMat.roughness = 0.42;
        jacketMat.clearcoat = 0.35;
        jacketMat.emissive.setHex(0x061b30);
        jacketMat.emissiveIntensity = 0.42;
      } else if (id === 'golden_tuxedo') {
        jacketMat.roughness = 0.38;
        jacketMat.clearcoat = 0.4;
        jacketMat.emissive.setHex(0x000000);
        jacketMat.emissiveIntensity = 0;
      } else {
        jacketMat.roughness = 0.84;
        jacketMat.clearcoat = 0.0;
        jacketMat.emissive.setHex(0x000000);
        jacketMat.emissiveIntensity = 0;
      }
    }

    for (const [costumeId, grp] of this.costumeAccessories.entries()) {
      grp.visible = costumeId === id;
    }

    // Re-apply hat so classic_toque picks up the variant's hat color while custom hats keep their own look
    this.applyHat(this.currentHat);
  }

  public applyHat(id: ChefHatId): void {
    this.currentHat = id;
    const v = AVATAR_VARIANTS.find((item) => item.id === this.currentVariant) ?? AVATAR_VARIANTS[0];
    const showDefaultToque = id === 'classic_toque' || id === 'golden_crown' || id === 'neon_visor';
    for (const m of this.defaultHatMeshes) {
      m.visible = showDefaultToque;
    }
    for (const [hatId, grp] of this.hatAccessories.entries()) {
      grp.visible = hatId === id;
    }

    const hatMat = this.variantMaterials.get('mat_hat');
    if (hatMat) {
      if (id === 'golden_crown') {
        hatMat.color.setHex(0xfff5db);
        hatMat.emissive.setHex(0x2a1d04);
        hatMat.emissiveIntensity = 0.18;
      } else if (id === 'neon_visor') {
        hatMat.color.setHex(0x1f1e36);
        hatMat.emissive.setHex(0x062436);
        hatMat.emissiveIntensity = 0.35;
      } else {
        hatMat.color.setHex(v.hat);
        hatMat.emissive.setHex(0x000000);
        hatMat.emissiveIntensity = 0;
      }
    }
  }

  public applyTray(id: TrayDesignId): void {
    this.currentTray = id;
    for (const [trayId, rim] of this.trayRimMeshes.entries()) {
      rim.visible = trayId === id;
    }
    const trayMat = this.variantMaterials.get('mat_tray');
    if (!trayMat) return;

    if (id === 'copper_bistro') {
      trayMat.color.setHex(0xd47346);
      trayMat.metalness = 0.94;
      trayMat.roughness = 0.22;
      trayMat.clearcoat = 0.45;
      trayMat.iridescence = 0.0;
      trayMat.emissive.setHex(0x1f0b02);
      trayMat.emissiveIntensity = 0.18;
    } else if (id === 'obsidian_gold') {
      trayMat.color.setHex(0x14121b);
      trayMat.metalness = 0.42;
      trayMat.roughness = 0.08;
      trayMat.clearcoat = 1.0;
      trayMat.clearcoatRoughness = 0.04;
      trayMat.iridescence = 0.0;
      trayMat.emissive.setHex(0x000000);
      trayMat.emissiveIntensity = 0;
    } else if (id === 'holographic_neon') {
      trayMat.color.setHex(0x283254);
      trayMat.metalness = 0.92;
      trayMat.roughness = 0.1;
      trayMat.clearcoat = 1.0;
      trayMat.iridescence = 1.0;
      trayMat.iridescenceIOR = 1.65;
      trayMat.emissive.setHex(0x220a3a);
      trayMat.emissiveIntensity = 0.55;
    } else {
      // porcelain_classic
      trayMat.color.setHex(0xe6ebf2);
      trayMat.metalness = 0.96;
      trayMat.roughness = 0.16;
      trayMat.clearcoat = 0.48;
      trayMat.iridescence = 0.0;
      trayMat.emissive.setHex(0x000000);
      trayMat.emissiveIntensity = 0;
    }
  }

  private projectPlateTopDownUVs(mesh: THREE.Mesh): void {
    const geo = mesh.geometry;
    const pos = geo.getAttribute('position');
    if (!pos) return;
    geo.computeBoundingBox();
    const box = geo.boundingBox;
    if (!box) return;
    const cx = (box.min.x + box.max.x) * 0.5;
    const cz = (box.min.z + box.max.z) * 0.5;
    const maxR = Math.max(
      0.001,
      Math.max(box.max.x - cx, cx - box.min.x, box.max.z - cz, cz - box.min.z)
    );
    const uvArr = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      const u = (pos.getX(i) - cx) / (maxR * 2) + 0.5;
      const v = (pos.getZ(i) - cz) / (maxR * 2) + 0.5;
      uvArr[i * 2] = u;
      uvArr[i * 2 + 1] = v;
    }
    geo.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
  }

  public applyCustomPlate(config: CustomPlateConfig): void {
    this.currentPlateConfig = { ...config };
    if (!this.customPlateMat || !this.customPlateRimMat) return;
    const nextTex = createCustomPlateTexture(this.currentPlateConfig, this.maxAnisotropy);
    applyCustomPlateMaterials(this.customPlateMat, this.customPlateRimMat, this.currentPlateConfig, nextTex);
    if (this.customPlateTexture) {
      this.customPlateTexture.dispose();
    }
    this.customPlateTexture = nextTex;
  }

  public resetForRun(): void {
    this.isFailed = false;
    this.failAnimTime = 0;
    this.walkCycle = 0;
    this.wheelAngle = 0;
    this.smoothTorsoZ = 0;
    this.smoothArmLZ = 0;
    this.goldenTrailTimer = 0;
    this.stackedPlateIsGolden = [];
    this.clearShatterFX();
    this.syncPlateStack(3, [false, false, false]);
  }

  public reviveForRun(platesCount = 3): void {
    this.isFailed = false;
    this.failAnimTime = 0;
    this.smoothTorsoZ = 0;
    this.smoothArmLZ = 0;
    this.clearShatterFX();
    this.stackedPlateIsGolden = Array(platesCount).fill(false);
    this.syncPlateStack(platesCount, this.stackedPlateIsGolden);
  }

  public getChefFocusPosition(out: THREE.Vector3): THREE.Vector3 {
    if (this.torso) {
      this.torso.getWorldPosition(out);
      out.y += 0.18;
      return out;
    }
    if (this.avatarRoot) {
      out.set(this.avatarRoot.position.x, this.avatarRoot.position.y + 1.35, this.avatarRoot.position.z);
      return out;
    }
    return out.set(0, 1.35, 0);
  }

  private applyGoldenMaterial(plateObj: THREE.Object3D): void {
    if (!this.goldenPlateMat) return;
    plateObj.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        (child as THREE.Mesh).material = this.goldenPlateMat!;
      }
    });
  }

  private clearShatterFX(): void {
    for (const fp of this.flyingPlates) this.scene.remove(fp.mesh);
    this.flyingPlates = [];
    for (const s of this.shards) this.scene.remove(s.mesh);
    this.shards = [];
    for (const sp of this.sparkles) {
      this.scene.remove(sp.mesh);
      (sp.mesh.material as THREE.Material).dispose();
    }
    this.sparkles = [];
  }

  public syncPlateStack(count: number, goldenFlags?: boolean[]): void {
    this.targetStackCount = count;
    if (!this.plateTemplate || this.isFailed) return;

    // If a slot's golden flag changed (e.g. after reset), rebuild cleanly from mismatch index
    if (goldenFlags) {
      let mismatchIdx = -1;
      const checkLen = Math.min(this.stackedPlateMeshes.length, count);
      for (let i = 0; i < checkLen; i++) {
        const wantGold = Boolean(goldenFlags[i]);
        if (Boolean(this.stackedPlateIsGolden[i]) !== wantGold) {
          mismatchIdx = i;
          break;
        }
      }
      if (mismatchIdx >= 0) {
        while (this.stackedPlateMeshes.length > mismatchIdx) {
          const removed = this.stackedPlateMeshes.pop();
          this.stackedPlateIsGolden.pop();
          if (removed) this.stackGroup.remove(removed);
        }
        while (this.coopPlateMeshes.length > mismatchIdx) {
          const removed = this.coopPlateMeshes.pop();
          if (removed) this.coopStackGroup.remove(removed);
        }
      }
    }

    while (this.stackedPlateMeshes.length < count) {
      const idx = this.stackedPlateMeshes.length;
      const isGolden = Boolean(goldenFlags?.[idx]);
      const clone = this.plateTemplate.clone(true);
      if (isGolden) {
        this.applyGoldenMaterial(clone);
      }
      clone.position.set(0, idx * 0.052, 0);
      this.stackGroup.add(clone);
      this.stackedPlateMeshes.push(clone);
      this.stackedPlateIsGolden.push(isGolden);
    }
    while (this.stackedPlateMeshes.length > count) {
      const removed = this.stackedPlateMeshes.pop();
      this.stackedPlateIsGolden.pop();
      if (removed) this.stackGroup.remove(removed);
    }

    // Mirror stack onto the giant shared Co-op banquet platter (slightly larger banquet plates)
    while (this.coopPlateMeshes.length < count) {
      const idx = this.coopPlateMeshes.length;
      const isGolden = Boolean(goldenFlags?.[idx]);
      const clone = this.plateTemplate.clone(true);
      if (isGolden) {
        this.applyGoldenMaterial(clone);
      }
      clone.scale.setScalar(1.24);
      clone.position.set(0, idx * 0.062, 0);
      this.coopStackGroup.add(clone);
      this.coopPlateMeshes.push(clone);
    }
    while (this.coopPlateMeshes.length > count) {
      const removed = this.coopPlateMeshes.pop();
      if (removed) this.coopStackGroup.remove(removed);
    }
  }

  public spawnGoldenCollectBurst(): void {
    const origin = new THREE.Vector3(0.3, 1.95, 0);
    if (this.trayPivot) {
      this.trayPivot.getWorldPosition(origin);
      origin.y += this.stackedPlateMeshes.length * 0.048;
    }
    const colors = [0xffe066, 0xffb703, 0xfff8d6, 0xffd166];
    for (let i = 0; i < 32; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: colors[i % colors.length],
        transparent: true,
        opacity: 1,
      });
      const mesh = new THREE.Mesh(this.sparkleGeo, mat);
      mesh.position.copy(origin);
      mesh.scale.setScalar(0.85 + Math.random() * 0.65);
      const ang = (i / 32) * Math.PI * 2 + Math.random() * 0.25;
      const spd = 2.4 + Math.random() * 3.2;
      this.scene.add(mesh);
      const life = 0.72 + Math.random() * 0.42;
      this.sparkles.push({
        mesh,
        vel: new THREE.Vector3(Math.cos(ang) * spd, 1.8 + Math.random() * 2.8, Math.sin(ang) * spd),
        life,
        maxLife: life,
      });
    }
  }

  private spawnGoldenTrailParticle(speed: number): void {
    if (this.sparkles.length > 140) return;
    const origin = new THREE.Vector3(0.3, 1.85, 0);
    if (this.trayPivot && Math.random() < 0.72) {
      this.trayPivot.getWorldPosition(origin);
      origin.y += Math.random() * Math.max(0.15, this.stackedPlateMeshes.length * 0.052);
    } else if (this.hips) {
      this.hips.getWorldPosition(origin);
      origin.y += (Math.random() - 0.2) * 0.65;
    }
    const colors = [0xffe066, 0xffc300, 0xfff7cc, 0xffaa00];
    const mat = new THREE.MeshBasicMaterial({
      color: colors[Math.floor(Math.random() * colors.length)],
      transparent: true,
      opacity: 0.98,
    });
    const isGlint = Math.random() < 0.55;
    const mesh = new THREE.Mesh(isGlint ? this.sparkleGeo : this.dropGeo, mat);
    mesh.scale.setScalar(isGlint ? 0.58 + Math.random() * 0.45 : 0.9 + Math.random() * 0.5);
    mesh.position.set(
      origin.x + (Math.random() - 0.5) * 0.42,
      origin.y + (Math.random() - 0.5) * 0.24,
      origin.z + 0.15 + Math.random() * 0.2
    );
    this.scene.add(mesh);
    const life = 0.48 + Math.random() * 0.34;
    this.sparkles.push({
      mesh,
      vel: new THREE.Vector3(
        (Math.random() - 0.5) * 1.15,
        0.55 + Math.random() * 1.1,
        Math.max(1.8, speed * 0.62) + Math.random() * 1.4
      ),
      life,
      maxLife: life,
    });
  }

  public spawnClutchSparkles(): void {
    const origin = new THREE.Vector3(0.3, 1.9, 0);
    if (this.trayPivot) {
      this.trayPivot.getWorldPosition(origin);
    }
    for (let i = 0; i < 22; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0xffe066 : 0xff9f43,
        transparent: true,
        opacity: 1,
      });
      const mesh = new THREE.Mesh(this.sparkleGeo, mat);
      mesh.position.copy(origin);
      const ang = (i / 22) * Math.PI * 2 + Math.random() * 0.3;
      const spd = 2.0 + Math.random() * 2.6;
      this.scene.add(mesh);
      const life = 0.78 + Math.random() * 0.35;
      this.sparkles.push({
        mesh,
        vel: new THREE.Vector3(Math.cos(ang) * spd, 1.5 + Math.random() * 2.4, Math.sin(ang) * spd),
        life,
        maxLife: life,
      });
    }
  }

  private spawnTrayRainSplash(): void {
    const origin = new THREE.Vector3(0.28, 1.95, 0);
    if (this.trayPivot) {
      this.trayPivot.getWorldPosition(origin);
      origin.y += this.stackedPlateMeshes.length * 0.052 + 0.04;
    }
    for (let i = 0; i < 2; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xd9f2ff,
        transparent: true,
        opacity: 0.85,
      });
      const mesh = new THREE.Mesh(this.dropGeo, mat);
      mesh.position.set(
        origin.x + (Math.random() - 0.5) * 0.28,
        origin.y,
        origin.z + (Math.random() - 0.5) * 0.28
      );
      this.scene.add(mesh);
      const life = 0.32 + Math.random() * 0.16;
      this.sparkles.push({
        mesh,
        vel: new THREE.Vector3((Math.random() - 0.5) * 1.4, 1.3 + Math.random() * 1.1, (Math.random() - 0.5) * 1.4),
        life,
        maxLife: life,
      });
    }
  }

  public spawnLevelUpBurst(nightMode = false): void {
    const origin = new THREE.Vector3(0, 1.4, 0);
    if (this.hips) {
      this.hips.getWorldPosition(origin);
    }
    const colors = nightMode
      ? [0x00f5ff, 0xff2bd6, 0xffe066]
      : [0xffe066, 0xff9f43, 0xffffff];
    for (let i = 0; i < 26; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: colors[i % colors.length],
        transparent: true,
        opacity: 1,
      });
      const mesh = new THREE.Mesh(this.sparkleGeo, mat);
      mesh.position.copy(origin);
      const ang = (i / 26) * Math.PI * 2 + Math.random() * 0.25;
      const spd = 2.2 + Math.random() * 2.8;
      this.scene.add(mesh);
      const life = 0.85 + Math.random() * 0.4;
      this.sparkles.push({
        mesh,
        vel: new THREE.Vector3(Math.cos(ang) * spd, 2.2 + Math.random() * 2.6, Math.sin(ang) * spd),
        life,
        maxLife: life,
      });
    }
  }

  private spawnRailSpark(lateralSlip: number): void {
    const mat = new THREE.MeshBasicMaterial({
      color: Math.random() < 0.5 ? 0xffd166 : 0x7ef9ff,
      transparent: true,
      opacity: 0.95,
    });
    const mesh = new THREE.Mesh(this.dropGeo, mat);
    mesh.position.set(lateralSlip + (Math.random() - 0.5) * 0.08, 0.04, 0.08);
    this.scene.add(mesh);
    const life = 0.26 + Math.random() * 0.14;
    this.sparkles.push({
      mesh,
      vel: new THREE.Vector3((Math.random() - 0.5) * 2.2, 1.2 + Math.random() * 1.4, 1.6 + Math.random() * 1.2),
      life,
      maxLife: life,
    });
  }

  /**
   * Celebratory particle sparks on trick jump / acrobatic flip landing.
   */
  public spawnTrickLandingBurst(didFlip: boolean, nightMode = false): void {
    const count = didFlip ? 26 : 12;
    const colors = didFlip
      ? nightMode
        ? [0x00f5ff, 0xff2bd6, 0xffe066]
        : [0xffe066, 0x7ef9ff, 0xff9f43]
      : [0xffe8b5, 0xffffff];
    const originX = this.avatarRoot ? this.avatarRoot.position.x : 0;

    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: colors[i % colors.length],
        transparent: true,
        opacity: 1.0,
      });
      const mesh = new THREE.Mesh(didFlip ? this.sparkleGeo : this.dropGeo, mat);
      mesh.position.set(originX + (Math.random() - 0.5) * 0.25, 0.08, (Math.random() - 0.5) * 0.25);
      const ang = (i / count) * Math.PI * 2 + Math.random() * 0.25;
      const spd = (didFlip ? 2.6 : 1.4) + Math.random() * (didFlip ? 2.4 : 1.2);
      this.scene.add(mesh);
      const life = (didFlip ? 0.65 : 0.38) + Math.random() * 0.25;
      this.sparkles.push({
        mesh,
        vel: new THREE.Vector3(Math.cos(ang) * spd, (didFlip ? 2.2 : 1.2) + Math.random() * 2.0, Math.sin(ang) * spd),
        life,
        maxLife: life,
      });
    }
  }

  /**
   * Directional wind particle burst & air-gust sparks when a strong crosswind hits the chef/tray.
   */
  public spawnWindImpactBurst(direction: number, strength: number, stormMode: boolean): void {
    const dir = Math.sign(direction) || 1;
    const origin = new THREE.Vector3(this.avatarRoot ? this.avatarRoot.position.x : 0, 1.55, 0);
    if (this.trayPivot) {
      this.trayPivot.getWorldPosition(origin);
    }
    const count = Math.min(24, Math.round(10 + strength * 5));
    for (let i = 0; i < count; i++) {
      const isPuff = i % 3 === 0;
      const color = stormMode
        ? i % 2 === 0
          ? 0xaef0ff
          : 0xffffff
        : i % 2 === 0
          ? 0xffe4a8
          : 0xffffff;
      const mat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: isPuff ? 0.55 : 0.92,
        depthWrite: !isPuff,
      });
      const mesh = new THREE.Mesh(isPuff ? this.dustGeo : this.dropGeo, mat);
      mesh.position.set(
        origin.x - dir * (0.4 + Math.random() * 0.6),
        origin.y + (Math.random() - 0.5) * 1.1,
        origin.z + (Math.random() - 0.5) * 0.5
      );
      if (!isPuff) {
        mesh.scale.set(2.4, 0.7, 0.7);
      }
      this.scene.add(mesh);
      const life = 0.32 + Math.random() * 0.24;
      this.sparkles.push({
        mesh,
        vel: new THREE.Vector3(
          dir * (5.2 + strength * 2.6 + Math.random() * 3.0),
          (Math.random() - 0.35) * 1.8,
          (Math.random() - 0.5) * 1.4
        ),
        life,
        maxLife: life,
        grow: isPuff,
      });
    }
  }

  /**
   * High-velocity horizontal wind-streak ribbons & vortex puffs sliced across the dish stack
   * by a swooping obstacle bird.
   */
  public spawnSwoopGustBurst(direction: number, strength: number, nightMode = false): void {
    const dir = Math.sign(direction) || 1;
    const origin = new THREE.Vector3(this.avatarRoot ? this.avatarRoot.position.x : 0, 1.75, 0);
    if (this.trayPivot) {
      this.trayPivot.getWorldPosition(origin);
      origin.y += Math.min(0.45, this.stackedPlateMeshes.length * 0.032);
    }
    const streakCount = Math.min(26, Math.round(14 + strength * 6));
    for (let i = 0; i < streakCount; i++) {
      const isStreak = i % 3 !== 0;
      const color = nightMode
        ? i % 2 === 0
          ? 0x7ef9ff
          : 0xffb86c
        : i % 2 === 0
          ? 0xfff3c4
          : 0xffc857;
      const mat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: isStreak ? 0.92 : 0.52,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(isStreak ? this.streakGeo : this.dustGeo, mat);
      if (isStreak) {
        mesh.scale.set(0.9 + Math.random() * 1.15, 0.7 + Math.random() * 0.5, 0.7);
      } else {
        mesh.scale.setScalar(0.65 + Math.random() * 0.45);
      }
      mesh.position.set(
        origin.x - dir * (0.9 + Math.random() * 1.1),
        origin.y + (Math.random() - 0.5) * 1.15,
        origin.z + (Math.random() - 0.5) * 0.75
      );
      this.scene.add(mesh);
      const life = isStreak ? 0.26 + Math.random() * 0.18 : 0.36 + Math.random() * 0.2;
      this.sparkles.push({
        mesh,
        vel: new THREE.Vector3(
          dir * (8.5 + strength * 3.8 + Math.random() * 4.2),
          (Math.random() - 0.35) * 1.6,
          (Math.random() - 0.5) * 1.2
        ),
        life,
        maxLife: life,
        grow: !isStreak,
      });
    }
  }

  /**
   * Ceramic rattle glint sparks popping off the wobbling plate stack near the tipping point.
   */
  public spawnDangerRattleParticles(tiltDir: number, intensity: number): void {
    const origin = new THREE.Vector3(0.3, 1.9, 0);
    if (this.trayPivot) {
      this.trayPivot.getWorldPosition(origin);
      origin.y += this.stackedPlateMeshes.length * 0.045;
    }
    const count = 4 + Math.round(intensity * 5);
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0xff5964 : 0xffe066,
        transparent: true,
        opacity: 0.95,
      });
      const mesh = new THREE.Mesh(this.dropGeo, mat);
      mesh.position.set(
        origin.x + (Math.random() - 0.5) * 0.32,
        origin.y + (Math.random() - 0.5) * 0.22,
        origin.z + (Math.random() - 0.5) * 0.28
      );
      this.scene.add(mesh);
      const life = 0.28 + Math.random() * 0.16;
      this.sparkles.push({
        mesh,
        vel: new THREE.Vector3(
          tiltDir * (1.2 + Math.random() * 1.8) + (Math.random() - 0.5) * 1.2,
          1.4 + Math.random() * 1.6,
          (Math.random() - 0.5) * 1.2
        ),
        life,
        maxLife: life,
      });
    }
  }

  public knockTopPlate(impulseDir: number): void {
    if (this.isFailed || this.stackedPlateMeshes.length <= 1) return;
    const pMesh = this.stackedPlateMeshes.pop();
    this.stackedPlateIsGolden.pop();
    if (!pMesh) return;
    const worldPos = new THREE.Vector3();
    const worldQuat = new THREE.Quaternion();
    pMesh.getWorldPosition(worldPos);
    pMesh.getWorldQuaternion(worldQuat);
    this.stackGroup.remove(pMesh);

    pMesh.position.copy(worldPos);
    pMesh.quaternion.copy(worldQuat);
    this.scene.add(pMesh);

    const dir = Math.sign(impulseDir) || 1;
    this.flyingPlates.push({
      mesh: pMesh,
      vel: new THREE.Vector3(dir * (3.2 + Math.random() * 1.4), 2.4 + Math.random() * 1.0, (Math.random() - 0.5) * 1.8),
      angVel: new THREE.Vector3(12, 8, -dir * 15),
      shattered: false,
      shatterTimer: 0.22,
    });
  }

  public triggerDishShatter(tiltDirection: number): void {
    if (this.isFailed) return;
    this.isFailed = true;
    this.failAnimTime = 0;
    this.failDir = tiltDirection || 1;

    const worldPos = new THREE.Vector3();
    const worldQuat = new THREE.Quaternion();

    for (let i = 0; i < this.stackedPlateMeshes.length; i++) {
      const pMesh = this.stackedPlateMeshes[i];
      pMesh.getWorldPosition(worldPos);
      pMesh.getWorldQuaternion(worldQuat);
      this.stackGroup.remove(pMesh);

      pMesh.position.copy(worldPos);
      pMesh.quaternion.copy(worldQuat);
      this.scene.add(pMesh);

      const spread = (i / Math.max(1, this.stackedPlateMeshes.length)) * 1.8;
      this.flyingPlates.push({
        mesh: pMesh,
        vel: new THREE.Vector3(
          this.failDir * (2.3 + spread * 1.5 + Math.random() * 1.3),
          1.6 + i * 0.28 + Math.random() * 1.2,
          (Math.random() - 0.5) * 2.4
        ),
        angVel: new THREE.Vector3(
          (Math.random() - 0.5) * 16,
          (Math.random() - 0.5) * 12,
          -this.failDir * (9 + Math.random() * 9)
        ),
        shattered: false,
        shatterTimer: 0.20 + i * 0.06,
      });
    }
    this.stackedPlateMeshes = [];
  }

  private shatterPlateAt(pos: THREE.Vector3, baseVel: THREE.Vector3): void {
    if (!this.shardTemplate) return;
    const shardCount = 10;
    for (let i = 0; i < shardCount; i++) {
      const shard = this.shardTemplate.clone(true);
      shard.position.copy(pos);
      shard.scale.setScalar(0.68 + Math.random() * 0.62);
      shard.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      this.scene.add(shard);

      const angle = (i / shardCount) * Math.PI * 2 + Math.random() * 0.45;
      const burst = 1.9 + Math.random() * 3.1;
      this.shards.push({
        mesh: shard,
        vel: new THREE.Vector3(
          baseVel.x * 0.5 + Math.cos(angle) * burst,
          Math.max(1.0, baseVel.y * 0.3) + 1.4 + Math.random() * 2.6,
          baseVel.z * 0.5 + Math.sin(angle) * burst
        ),
        angVel: new THREE.Vector3(
          (Math.random() - 0.5) * 25,
          (Math.random() - 0.5) * 25,
          (Math.random() - 0.5) * 25
        ),
        life: 2.2 + Math.random() * 0.9,
      });
    }

    // Dramatic porcelain dust puff + golden ceramic rim glints
    for (let i = 0; i < 4; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i === 0 ? 0xfff0c2 : 0xffffff,
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
      });
      const puff = new THREE.Mesh(this.dustGeo, mat);
      puff.position.copy(pos);
      this.scene.add(puff);
      const life = 0.45 + Math.random() * 0.22;
      this.sparkles.push({
        mesh: puff,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 2.2,
          0.6 + Math.random() * 1.4,
          (Math.random() - 0.5) * 2.2
        ),
        life,
        maxLife: life,
        grow: true,
      });
    }
  }

  public update(params: {
    dt: number;
    time: number;
    playing: boolean;
    meters: number;
    speed: number;
    tiltAngle: number;
    maxTiltAngle: number;
    visualLean: number;
    lateralSlip: number;
    windForce: number;
    rainIntensity: number;
    onNarrowRail: boolean;
    jumpY: number;
    isAirborne: boolean;
    flipActive: boolean;
    flipProgress: number;
    spinActive?: boolean;
    spinProgress?: number;
    spinDir?: number;
    landSquash: number;
    oneFootBlend?: number;
    plates: number;
    plateStackIsGolden?: boolean[];
    goldenBoostActive?: boolean;
    unicycleMode: boolean;
    pedalCadence?: number;
    pedalPulse?: number;
    coopMode?: boolean;
    p1Lean?: number;
    p2Lean?: number;
    checkpointResting?: boolean;
    clutchFlashTimer: number;
    collectibles: CollectiblePlateState[];
    birds: BirdObstacleState[];
    swoopBirds?: SwoopingBirdState[];
  }): void {
    const {
      dt,
      time,
      playing,
      meters,
      speed,
      tiltAngle,
      maxTiltAngle,
      visualLean,
      lateralSlip,
      windForce,
      rainIntensity,
      onNarrowRail,
      jumpY,
      isAirborne,
      flipActive,
      flipProgress,
      spinActive = false,
      spinProgress = 0,
      spinDir = 1,
      landSquash,
      oneFootBlend = 0,
      plates,
      plateStackIsGolden,
      goldenBoostActive = false,
      unicycleMode,
      pedalCadence = 0,
      pedalPulse = 0,
      coopMode = false,
      p1Lean = 0,
      p2Lean = 0,
      checkpointResting = false,
      clutchFlashTimer,
      collectibles,
      birds,
      swoopBirds = [],
    } = params;

    if (coopMode !== this.coopModeActive) {
      this.setCoopMode(coopMode);
    }

    // Pulse emissive accents on Holographic Neon tray, Neon Visor hat, and Golden Plates
    if (this.holoRimMat && this.currentTray === 'holographic_neon') {
      const hue = (time * 0.22) % 1;
      this.holoRimMat.color.setHSL(0.5 + Math.sin(hue * Math.PI * 2) * 0.16, 0.95, 0.6);
      this.holoRimMat.emissive.copy(this.holoRimMat.color);
      this.holoRimMat.emissiveIntensity = 1.65 + Math.sin(time * 5.2) * 0.4;
    }
    if (this.neonVisorMat && this.currentHat === 'neon_visor') {
      this.neonVisorMat.emissiveIntensity = 1.55 + Math.sin(time * 4.4) * 0.35;
    }
    if (this.neonCostumeMat && this.currentVariant === 'neon') {
      const hue = (time * 0.25) % 1;
      this.neonCostumeMat.color.setHSL(0.5 + Math.sin(hue * Math.PI * 2) * 0.16, 0.95, 0.58);
      this.neonCostumeMat.emissive.copy(this.neonCostumeMat.color);
      this.neonCostumeMat.emissiveIntensity = 1.65 + Math.sin(time * 5.0) * 0.35;
    }
    if (this.propellerBladePivot && this.currentHat === 'propeller_cap') {
      const spinRate = 6.5 + (playing ? speed * 2.4 : 1.5) + Math.abs(windForce) * 5.0;
      this.propellerBladePivot.rotation.y += dt * spinRate;
    }
    if (this.royalCapePivot && this.currentVariant === 'royal_cape') {
      const billowRate = 7.5 + Math.abs(windForce) * 3.8 + (playing ? speed * 0.65 : 0);
      this.royalCapePivot.rotation.x =
        0.16 + (playing ? Math.min(0.45, speed * 0.05) : 0.04) + Math.sin(time * billowRate) * 0.11;
      this.royalCapePivot.rotation.z =
        -windForce * 0.24 + Math.cos(time * (billowRate * 0.85)) * (0.08 + Math.abs(windForce) * 0.05);
    }
    if (this.goldenPlateMat) {
      this.goldenPlateMat.emissiveIntensity = goldenBoostActive
        ? 0.72 + Math.sin(time * 7.5) * 0.24
        : 0.48 + Math.sin(time * 3.8) * 0.14;
    }

    // Sync stack count & golden plate flags when not failed
    if (!this.isFailed) {
      this.syncPlateStack(plates, plateStackIsGolden);
    }

    // Animate avatar & unicycle (show unicycle on title screen too when toggled ON!)
    if (this.avatarRoot) {
      const showUnicycle = unicycleMode;
      const activeJumpY = playing && !this.isFailed ? jumpY : 0;
      const isMoving = playing && !checkpointResting;
      const ofBlend = isMoving && !isAirborne ? Math.max(0, Math.min(1, oneFootBlend)) : 0;
      const activeCadence = showUnicycle && isMoving ? Math.max(0, Math.min(1, pedalCadence)) : 0;
      const activePulse = showUnicycle && isMoving ? Math.max(0, Math.min(1, pedalPulse)) : 0;

      // Smooth eased 360-degree acrobatic flip & 360-degree spin angles
      let flipAngle = 0;
      if (isMoving && flipActive) {
        const ft = Math.max(0, Math.min(1, flipProgress));
        const eased = ft < 0.5 ? 2 * ft * ft : 1 - Math.pow(-2 * ft + 2, 2) / 2;
        flipAngle = eased * Math.PI * 2;
      }
      let spinAngle = 0;
      if (isMoving && spinActive) {
        const st = Math.max(0, Math.min(1, spinProgress));
        const eased = st < 0.5 ? 2 * st * st : 1 - Math.pow(-2 * st + 2, 2) / 2;
        spinAngle = (spinDir < 0 ? -1 : 1) * eased * Math.PI * 2;
      }

      if (this.unicycleRoot) {
        this.unicycleRoot.visible = showUnicycle;
        this.unicycleRoot.position.x = lateralSlip;
        const uniFlipLift = flipActive ? Math.sin(flipProgress * Math.PI) * 0.34 : 0;
        this.unicycleRoot.position.y = this.unicycleBaseY + activeJumpY + uniFlipLift;
        const uniTilt = isMoving ? -tiltAngle * 0.42 - visualLean * 0.14 : Math.sin(time * 1.5) * 0.04;
        this.unicycleRoot.rotation.z = uniTilt;
        this.unicycleRoot.rotation.x = isMoving && flipActive ? -flipAngle : 0;
        this.unicycleRoot.rotation.y = isMoving && spinActive ? spinAngle : 0;
      }

      this.avatarRoot.position.x = lateralSlip;
      this.avatarRoot.position.y = this.avatarBaseY + activeJumpY;
      this.avatarRoot.rotation.y = !this.isFailed && isMoving && spinActive ? spinAngle : 0;

      if (this.isFailed) {
        this.failAnimTime += dt;
        const t = Math.min(1, this.failAnimTime * 2.2);
        if (this.hips) this.hips.rotation.x = 0;
        if (this.torso) {
          this.torso.rotation.z = -this.failDir * (0.48 + Math.sin(this.failAnimTime * 15) * 0.15);
          this.torso.rotation.x = 0.28 * t;
        }
        if (this.armL) this.armL.rotation.z = -0.6 + Math.sin(this.failAnimTime * 19) * 0.72;
        if (this.armR) this.armR.rotation.z = 0.45 + Math.cos(this.failAnimTime * 17) * 0.58;
        if (this.trayPivot) {
          this.trayPivot.rotation.x = 0;
          this.trayPivot.rotation.z = -this.failDir * 1.52;
        }
      } else {
        const effSpeed = isMoving ? speed : 0;
        this.walkCycle += dt * (isMoving ? 1.85 + effSpeed * 1.18 : 1.8);
        const wheelSpinRate = isMoving
          ? effSpeed * 3.15 + activeCadence * 1.35 + activePulse * 1.8
          : 0.45;
        this.wheelAngle += dt * wheelSpinRate;

        if (this.wheelPivot && showUnicycle) {
          this.wheelPivot.rotation.x = -this.wheelAngle;
        }

        // Hips vertical bob, landing squash, one-foot poise lift & acrobatic flip rotation
        if (this.hips) {
          const baseHipsY = showUnicycle ? 1.16 : 0.86;
          const bob = isAirborne
            ? 0.04
            : isMoving
              ? showUnicycle
                ? Math.sin(this.wheelAngle * 2) * (0.014 + activeCadence * 0.024 + activePulse * 0.012)
                : Math.abs(Math.sin(this.walkCycle)) * 0.048 * (1 - ofBlend * 0.65)
              : showUnicycle
                ? Math.sin(time * 2.4) * 0.015
                : Math.sin(time * 2.2) * 0.014;
          this.hips.position.y = baseHipsY + bob + ofBlend * 0.045 - landSquash * 0.14;
          this.hips.rotation.z = -tiltAngle * 0.20 + visualLean * 0.10 - ofBlend * 0.07;
          this.hips.rotation.x = -flipAngle;
        }

        // Legs: tucked acrobatic pose while airborne, dramatic one-footed crane/flamingo pose, or tightrope/unicycle cycle
        if (this.legL && this.legR && this.shinL && this.shinR) {
          let legLX = 0.08;
          let legRX = -0.08;
          let shinLX = -0.06;
          let shinRX = -0.06;
          let legLZ = 0;

          if (isMoving && isAirborne) {
            const tuck = flipActive || spinActive ? 0.92 : 0.58;
            legLX = tuck;
            legRX = tuck * 0.85;
            shinLX = -tuck * 1.45;
            shinRX = -tuck * 1.35;
          } else if (showUnicycle) {
            const speedBlend = Math.min(1, effSpeed / 6.5);
            const amp = isMoving
              ? 0.20 + Math.max(activeCadence, speedBlend) * 0.30 + activePulse * 0.08
              : 0.12;
            const pL = Math.sin(this.wheelAngle);
            const pR = Math.sin(this.wheelAngle + Math.PI);
            legLX = 0.56 + pL * amp;
            legRX = 0.56 + pR * amp;
            shinLX = -0.78 - pL * (amp * 0.94);
            shinRX = -0.78 - pR * (amp * 0.94);
          } else if (isMoving) {
            const stride = Math.sin(this.walkCycle);
            const squashBend = landSquash * 0.45;
            legLX = stride * 0.48 + squashBend;
            legRX = -stride * 0.48 + squashBend;
            shinLX = Math.max(0, -stride) * -0.54 - squashBend * 1.6;
            shinRX = Math.max(0, stride) * -0.54 - squashBend * 1.6;
          }

          if (ofBlend > 0.001) {
            // Dramatic one-footed crane balance: lift left leg high with bent knee & slight outward flare while right leg plants firmly
            const poseLegLX = 1.24 + Math.sin(time * 4.2) * 0.06;
            const poseShinLX = -1.58;
            const poseLegRX = 0.04;
            const poseShinRX = -0.08;
            legLX = THREE.MathUtils.lerp(legLX, poseLegLX, ofBlend);
            shinLX = THREE.MathUtils.lerp(shinLX, poseShinLX, ofBlend);
            legRX = THREE.MathUtils.lerp(legRX, poseLegRX, ofBlend);
            shinRX = THREE.MathUtils.lerp(shinRX, poseShinRX, ofBlend);
            legLZ = -0.34 * ofBlend;
          }

          this.legL.rotation.x = legLX;
          this.legL.rotation.z = legLZ;
          this.legR.rotation.x = legRX;
          this.shinL.rotation.x = shinLX;
          this.shinR.rotation.x = shinRX;
        }

        // Torso leans actively & fluidly with player input & pendulum tilt
        const idleSway = playing ? 0 : Math.sin(time * 1.4) * 0.08;
        const activeTilt = playing ? tiltAngle : idleSway;
        const absTiltRatio = Math.min(1, Math.abs(activeTilt) / Math.max(0.1, maxTiltAngle));
        const wobbleUrgency = Math.min(1, Math.abs(activeTilt) / 0.65);
        const clutchPop = clutchFlashTimer > 0 ? Math.sin(clutchFlashTimer * Math.PI * 3) * 0.14 : 0;

        const targetTorsoZ = -activeTilt * 0.54 - visualLean * 0.28 + ofBlend * 0.08;
        this.smoothTorsoZ += (targetTorsoZ - this.smoothTorsoZ) * Math.min(1, dt * 16);

        if (this.torso) {
          this.torso.rotation.z = this.smoothTorsoZ;
          const uniForwardDrive = showUnicycle ? 0.07 + activeCadence * 0.09 + activePulse * 0.045 : 0.06;
          this.torso.rotation.x = playing ? uniForwardDrive + landSquash * 0.12 - ofBlend * 0.05 : 0.02;
          this.torso.rotation.y = Math.sin(this.walkCycle) * (playing && !isAirborne ? 0.065 * (1 - ofBlend * 0.7) : 0.02) + ofBlend * 0.14;
        }

        // Head counter-stabilizes slightly to look down the rope
        if (this.head) {
          this.head.rotation.z = activeTilt * 0.28 + clutchPop;
          this.head.rotation.x = -0.04 + clutchPop * 0.5;
        }

        // Scarf flutters dynamically with wind & walking/pedaling speed
        if (this.scarf) {
          const flutterRate = 9.5 + Math.abs(windForce) * 4.5 + (isAirborne ? 8 : 0) + ofBlend * 3.5;
          this.scarf.rotation.z = -windForce * 0.36 + Math.sin(time * flutterRate) * (0.12 + Math.abs(windForce) * 0.06);
          this.scarf.rotation.x = 0.15 + Math.min(0.52, speed * 0.055) + Math.cos(time * 8.5) * 0.08;
        }

        // Left balancing arm windmills dynamically against tilt & extends gracefully during One-Footed Balance
        if (this.armL && this.forearmL) {
          const flailSpeed = 5.0 + wobbleUrgency * 11.0;
          const flailAmp = 0.08 + wobbleUrgency * 0.36;
          const targetArmLZ =
            activeTilt * 0.92 -
            visualLean * 0.42 +
            Math.sin(time * flailSpeed) * flailAmp +
            clutchPop * 2.4 +
            (isAirborne ? 0.35 : 0) +
            ofBlend * 0.48;
          this.smoothArmLZ += (targetArmLZ - this.smoothArmLZ) * Math.min(1, dt * 18);
          this.armL.rotation.z = this.smoothArmLZ;
          this.forearmL.rotation.z =
            Math.sin(time * (flailSpeed + 2.0)) * (0.12 + wobbleUrgency * 0.32) +
            activeTilt * 0.4 +
            ofBlend * 0.22;
        }

        // Right arm holds the tray steady while tray gyro-stabilizes upright during 360° flips!
        if (this.armR) {
          this.armR.rotation.z = -activeTilt * 0.18 + clutchPop * 0.5;
          this.armR.rotation.x = flipAngle * 0.12;
        }
        if (this.trayPivot) {
          this.trayPivot.rotation.z = -activeTilt * 0.84;
          this.trayPivot.rotation.x = flipAngle * 0.88;
        }

        // Subtle whip curve + high-frequency danger rattle along the towering ceramic plate stack
        const dangerRattle = playing && absTiltRatio > 0.68 ? (absTiltRatio - 0.68) / 0.32 : 0;
        for (let i = 0; i < this.stackedPlateMeshes.length; i++) {
          const p = this.stackedPlateMeshes[i];
          const whip = (i / Math.max(1, this.stackedPlateMeshes.length)) * activeTilt;
          const rattleX = dangerRattle > 0 ? Math.sin(time * 44 + i * 2.3) * dangerRattle * 0.028 : 0;
          const rattleRot = dangerRattle > 0 ? Math.cos(time * 48 + i * 1.9) * dangerRattle * 0.085 : 0;
          p.position.x = whip * 0.095 + rattleX;
          p.position.y = i * 0.052 + (dangerRattle > 0 ? Math.abs(Math.sin(time * 36 + i)) * dangerRattle * 0.008 : 0);
          p.rotation.z = -whip * 0.16 + rattleRot;
        }

        // Shimmering acrobatic aura sparkles when holding One-Footed Balance
        if (playing && ofBlend > 0.45 && Math.random() < dt * 14) {
          const mat = new THREE.MeshBasicMaterial({
            color: Math.random() < 0.5 ? 0xffd166 : 0xff78e8,
            transparent: true,
            opacity: 0.92,
          });
          const spMesh = new THREE.Mesh(this.dropGeo, mat);
          spMesh.position.set(
            lateralSlip + (Math.random() - 0.5) * 0.34,
            0.12 + Math.random() * 0.55,
            (Math.random() - 0.5) * 0.28
          );
          this.scene.add(spMesh);
          const life = 0.32 + Math.random() * 0.2;
          this.sparkles.push({
            mesh: spMesh,
            vel: new THREE.Vector3((Math.random() - 0.5) * 1.1, 0.8 + Math.random() * 1.0, 1.5),
            life,
            maxLife: life,
          });
        }

        // Mid-air flip & spin sparkle ribbon trail (vibrant cyan/gold/magenta for unicycle stunts!)
        if (playing && (flipActive || spinActive) && Math.random() < dt * 32) {
          const origin = new THREE.Vector3(lateralSlip, 1.3 + activeJumpY, 0);
          if (this.hips) this.hips.getWorldPosition(origin);
          const colorPick = spinActive
            ? Math.random() < 0.5 ? 0xff78e8 : 0x7ef9ff
            : Math.random() < 0.5 ? 0x7ef9ff : 0xffe066;
          const mat = new THREE.MeshBasicMaterial({
            color: colorPick,
            transparent: true,
            opacity: 0.95,
          });
          const spMesh = new THREE.Mesh(this.dropGeo, mat);
          spMesh.position.set(
            origin.x + (Math.random() - 0.5) * 0.44,
            origin.y + (Math.random() - 0.5) * 0.44,
            origin.z + (Math.random() - 0.5) * 0.34
          );
          this.scene.add(spMesh);
          const life = 0.36 + Math.random() * 0.2;
          this.sparkles.push({
            mesh: spMesh,
            vel: new THREE.Vector3((Math.random() - 0.5) * 1.6, -0.4 + Math.random() * 1.0, 1.8),
            life,
            maxLife: life,
          });
        }

        // Occasional glistening rain splashes off the top of the dish stack in heavy rain
        if (playing && rainIntensity > 0.35) {
          this.traySplashTimer -= dt * (1 + rainIntensity * 2);
          if (this.traySplashTimer <= 0) {
            this.traySplashTimer = 0.22 + Math.random() * 0.2;
            this.spawnTrayRainSplash();
          }
        }

        // Subtle metallic sparks while gliding across narrow steel rail sections (when grounded)
        if (playing && onNarrowRail && !isAirborne && Math.random() < dt * 7.5) {
          this.spawnRailSpark(lateralSlip);
        }

        // Glittering golden particle trail behind chef & tray while Golden Plate multiplier is active!
        if (playing && goldenBoostActive && !checkpointResting) {
          this.goldenTrailTimer -= dt * 26;
          while (this.goldenTrailTimer <= 0) {
            this.goldenTrailTimer += 1;
            this.spawnGoldenTrailParticle(speed);
          }
        }
      }
    }

    // Animate 2P Co-op Partner Chef & Giant Shared Banquet Platter
    if (this.coopModeActive && this.p2AvatarRoot) {
      const activeJumpY = playing && !this.isFailed ? jumpY : 0;
      const isMoving = playing && !checkpointResting;
      const idleSway = playing ? 0 : Math.sin(time * 1.4 + 0.5) * 0.08;
      const activeTilt = playing ? tiltAngle : idleSway;
      const absTiltRatio = Math.min(1, Math.abs(activeTilt) / Math.max(0.1, maxTiltAngle));
      const wobbleUrgency = Math.min(1, Math.abs(activeTilt) / 0.65);

      this.p2AvatarRoot.position.x = lateralSlip;
      this.p2AvatarRoot.position.y = this.avatarBaseY + activeJumpY;
      this.p2AvatarRoot.position.z = -0.68;

      if (this.isFailed) {
        const t = Math.min(1, this.failAnimTime * 2.2);
        if (this.p2Hips) this.p2Hips.rotation.x = 0;
        if (this.p2Torso) {
          this.p2Torso.rotation.z = -this.failDir * (0.45 + Math.cos(this.failAnimTime * 14) * 0.14);
          this.p2Torso.rotation.x = 0.25 * t;
        }
        if (this.p2ArmL) this.p2ArmL.rotation.z = -0.5 + Math.cos(this.failAnimTime * 18) * 0.68;
        if (this.p2ArmR) this.p2ArmR.rotation.z = 0.4 + Math.sin(this.failAnimTime * 16) * 0.52;
        this.coopPlatterPivot.rotation.z = -this.failDir * 1.45;
      } else {
        let flipAngle = 0;
        if (isMoving && flipActive) {
          const ft = Math.max(0, Math.min(1, flipProgress));
          const eased = ft < 0.5 ? 2 * ft * ft : 1 - Math.pow(-2 * ft + 2, 2) / 2;
          flipAngle = eased * Math.PI * 2;
        }
        const p2StrideCycle = this.walkCycle + Math.PI * 0.5;
        if (this.p2Hips) {
          const bob = isAirborne
            ? 0.04
            : isMoving
              ? Math.abs(Math.sin(p2StrideCycle)) * 0.046
              : Math.sin(time * 2.2 + 0.8) * 0.014;
          this.p2Hips.position.y = 0.86 + bob - landSquash * 0.14;
          this.p2Hips.rotation.z = -activeTilt * 0.2 + p2Lean * 0.12;
          this.p2Hips.rotation.x = -flipAngle;
        }
        if (this.p2LegL && this.p2LegR && this.p2ShinL && this.p2ShinR) {
          if (isMoving && isAirborne) {
            const tuck = flipActive ? 0.92 : 0.58;
            this.p2LegL.rotation.x = tuck;
            this.p2LegR.rotation.x = tuck * 0.85;
            this.p2ShinL.rotation.x = -tuck * 1.45;
            this.p2ShinR.rotation.x = -tuck * 1.35;
          } else if (isMoving) {
            const stride = Math.sin(p2StrideCycle);
            const squashBend = landSquash * 0.45;
            this.p2LegL.rotation.x = stride * 0.48 + squashBend;
            this.p2LegR.rotation.x = -stride * 0.48 + squashBend;
            this.p2ShinL.rotation.x = Math.max(0, -stride) * -0.54 - squashBend * 1.6;
            this.p2ShinR.rotation.x = Math.max(0, stride) * -0.54 - squashBend * 1.6;
          } else {
            this.p2LegL.rotation.x = -0.08;
            this.p2LegR.rotation.x = 0.08;
            this.p2ShinL.rotation.x = -0.06;
            this.p2ShinR.rotation.x = -0.06;
          }
        }

        // Individual P2 torso lean reacts directly to P2's own counter-steering input!
        const targetP2TorsoZ = -activeTilt * 0.52 - p2Lean * 0.34;
        this.p2SmoothTorsoZ += (targetP2TorsoZ - this.p2SmoothTorsoZ) * Math.min(1, dt * 16);
        if (this.p2Torso) {
          this.p2Torso.rotation.z = this.p2SmoothTorsoZ;
          this.p2Torso.rotation.x = playing ? 0.06 + landSquash * 0.12 : 0.02;
          this.p2Torso.rotation.y = Math.sin(p2StrideCycle) * (playing && !isAirborne ? 0.065 : 0.02);
        }
        if (this.p2Head) {
          this.p2Head.rotation.z = activeTilt * 0.28;
          this.p2Head.rotation.x = -0.04;
        }
        if (this.p2Scarf) {
          const flutterRate = 9.5 + Math.abs(windForce) * 4.5 + (isAirborne ? 8 : 0);
          this.p2Scarf.rotation.z = -windForce * 0.36 + Math.cos(time * flutterRate) * (0.12 + Math.abs(windForce) * 0.06);
          this.p2Scarf.rotation.x = 0.15 + Math.min(0.52, speed * 0.055);
        }
        if (this.p2ArmL && this.p2ForearmL) {
          const flailSpeed = 5.0 + wobbleUrgency * 11.0;
          const flailAmp = 0.08 + wobbleUrgency * 0.34;
          const targetP2ArmLZ =
            activeTilt * 0.9 -
            p2Lean * 0.45 +
            Math.cos(time * flailSpeed) * flailAmp +
            (isAirborne ? 0.35 : 0);
          this.p2SmoothArmLZ += (targetP2ArmLZ - this.p2SmoothArmLZ) * Math.min(1, dt * 18);
          this.p2ArmL.rotation.z = this.p2SmoothArmLZ;
          this.p2ForearmL.rotation.z = Math.cos(time * (flailSpeed + 1.8)) * (0.12 + wobbleUrgency * 0.3) + activeTilt * 0.38;
        }
        if (this.p2ArmR) {
          this.p2ArmR.rotation.z = -activeTilt * 0.16;
        }

        // Giant shared platter floats cleanly between both chefs' raised carrying hands
        const bobAvg = isAirborne ? 0.04 : isMoving ? Math.abs(Math.sin(this.walkCycle)) * 0.036 : Math.sin(time * 2.2) * 0.012;
        this.coopPlatterPivot.position.set(
          lateralSlip + 0.28 + Math.sin(activeTilt) * 0.26 + (p1Lean + p2Lean) * 0.04,
          1.56 + activeJumpY + bobAvg - landSquash * 0.12,
          0
        );
        this.coopPlatterPivot.rotation.z = -activeTilt * 0.92;
        this.coopPlatterPivot.rotation.x = flipAngle * 0.25;

        // Subtle whip + danger rattle along the giant shared banquet stack
        const dangerRattle = playing && absTiltRatio > 0.68 ? (absTiltRatio - 0.68) / 0.32 : 0;
        for (let i = 0; i < this.coopPlateMeshes.length; i++) {
          const p = this.coopPlateMeshes[i];
          const whip = (i / Math.max(1, this.coopPlateMeshes.length)) * activeTilt;
          const rattleX = dangerRattle > 0 ? Math.sin(time * 44 + i * 2.3) * dangerRattle * 0.032 : 0;
          const rattleRot = dangerRattle > 0 ? Math.cos(time * 48 + i * 1.9) * dangerRattle * 0.09 : 0;
          p.position.x = whip * 0.11 + rattleX;
          p.position.y = i * 0.062 + (dangerRattle > 0 ? Math.abs(Math.sin(time * 36 + i)) * dangerRattle * 0.01 : 0);
          p.rotation.z = -whip * 0.18 + rattleRot;
        }
      }
    }

    // Update floating collectible plates along the tightrope
    this.updateCollectibles(collectibles, meters, time);

    // Update city bird obstacles
    this.updateBirds(birds, meters, time);

    // Update swooping obstacle birds & incoming flight-arc cues
    this.updateSwoopBirds(swoopBirds, meters, time, dt);

    // Update dish-shatter physics & sparkles
    this.updateShatterAndSparkles(dt);
  }

  private updateCollectibles(list: CollectiblePlateState[], meters: number, time: number): void {
    if (!this.plateTemplate) return;
    const seen = new Set<number>();

    const trayWorldPos = new THREE.Vector3(0.32, 1.85, 0);
    if (this.trayPivot) {
      this.trayPivot.getWorldPosition(trayWorldPos);
      trayWorldPos.y += this.targetStackCount * 0.05;
    }

    for (const c of list) {
      seen.add(c.id);
      let mesh = this.collectibleMeshes.get(c.id);
      if (!mesh) {
        mesh = this.plateTemplate.clone(true);
        if (c.isGolden) {
          this.applyGoldenMaterial(mesh);
          // Double radiant golden aura rings for rare Golden Plates
          const innerHalo = new THREE.Mesh(
            new THREE.RingGeometry(0.28, 0.40, 28),
            new THREE.MeshBasicMaterial({
              color: 0xffe066,
              side: THREE.DoubleSide,
              transparent: true,
              opacity: 0.92,
            })
          );
          innerHalo.rotation.x = Math.PI / 2;
          innerHalo.position.y = 0.02;
          mesh.add(innerHalo);

          const outerHalo = new THREE.Mesh(
            new THREE.RingGeometry(0.46, 0.54, 6),
            new THREE.MeshBasicMaterial({
              color: 0xfff5b8,
              side: THREE.DoubleSide,
              transparent: true,
              opacity: 0.82,
            })
          );
          outerHalo.rotation.x = Math.PI / 2;
          outerHalo.position.y = 0.03;
          outerHalo.name = 'golden_outer_ring';
          mesh.add(outerHalo);
        } else {
          const halo = new THREE.Mesh(
            new THREE.RingGeometry(0.28, 0.36, 24),
            new THREE.MeshBasicMaterial({
              color: 0xffdd77,
              side: THREE.DoubleSide,
              transparent: true,
              opacity: 0.78,
            })
          );
          halo.rotation.x = Math.PI / 2;
          halo.position.y = 0.02;
          mesh.add(halo);
        }
        this.scene.add(mesh);
        this.collectibleMeshes.set(c.id, mesh);
      }

      const relZ = -(c.z - meters);
      if (!c.collected) {
        mesh.visible = relZ < 4 && relZ > -85;
        const bobSpeed = c.isGolden ? 4.4 : 3.4;
        const bobAmp = c.isGolden ? 0.21 : 0.16;
        mesh.position.set(0, c.yOffset + Math.sin(time * bobSpeed + c.id) * bobAmp, relZ);
        mesh.rotation.y = time * (c.isGolden ? 3.2 : 2.2) + c.id;
        mesh.rotation.x = c.isGolden ? 0.32 : 0.25;
        const pulseScale = c.isGolden ? 1.24 + Math.sin(time * 6.5 + c.id) * 0.06 : 1.12;
        mesh.scale.setScalar(pulseScale);
        if (c.isGolden) {
          const outer = mesh.getObjectByName('golden_outer_ring');
          if (outer) {
            outer.rotation.z = -time * 4.0;
          }
        }
      } else if (c.collectAnim < 1) {
        const t = c.collectAnim;
        mesh.visible = true;
        mesh.position.lerpVectors(
          new THREE.Vector3(0, c.yOffset, relZ),
          trayWorldPos,
          t * t
        );
        mesh.scale.setScalar((c.isGolden ? 1.24 : 1.12) * (1 - t * 0.25));
      } else {
        mesh.visible = false;
      }
    }

    for (const [id, mesh] of this.collectibleMeshes.entries()) {
      if (!seen.has(id)) {
        this.scene.remove(mesh);
        this.collectibleMeshes.delete(id);
      }
    }
  }

  private updateBirds(list: BirdObstacleState[], meters: number, time: number): void {
    if (!this.birdTemplate) return;
    const seen = new Set<number>();

    for (const b of list) {
      seen.add(b.id);
      let entry = this.birdMeshes.get(b.id);
      if (!entry) {
        const clone = this.birdTemplate.clone(true);
        clone.scale.setScalar(1.35);
        this.scene.add(clone);
        entry = {
          root: clone,
          wingL: clone.getObjectByName('wing_L') ?? null,
          wingR: clone.getObjectByName('wing_R') ?? null,
        };
        this.birdMeshes.set(b.id, entry);
      }

      const relZ = -(b.z - meters);
      const isVisible = relZ < 8 && relZ > -85;
      entry.root.visible = isVisible;

      let y = 0.0;
      if (b.state === 'approaching') {
        y = Math.abs(b.xOffset) * 0.35 + 0.1;
        entry.root.rotation.y = b.xOffset > 0 ? Math.PI / 2 : -Math.PI / 2;
      } else if (b.state === 'perched') {
        y = Math.abs(Math.sin(time * 5 + b.id)) * 0.04;
        entry.root.rotation.y = Math.PI + Math.sin(time * 2.5 + b.id) * 0.35;
      } else {
        y = b.stateTime * 4.5 + 0.15;
        entry.root.rotation.y = b.flyDirX > 0 ? -Math.PI / 2 : Math.PI / 2;
      }

      entry.root.position.set(b.xOffset, y, relZ);

      const flapAmp = b.state === 'perched' ? 0.12 : 0.95;
      const flap = Math.sin(b.wingPhase) * flapAmp;
      if (entry.wingL) entry.wingL.rotation.z = flap;
      if (entry.wingR) entry.wingR.rotation.z = -flap;
    }

    for (const [id, entry] of this.birdMeshes.entries()) {
      if (!seen.has(id)) {
        this.scene.remove(entry.root);
        this.birdMeshes.delete(id);
      }
    }
  }

  private updateSwoopBirds(list: SwoopingBirdState[], meters: number, time: number, dt: number): void {
    if (!this.birdTemplate) return;
    const seen = new Set<number>();

    for (const sb of list) {
      seen.add(sb.id);
      let entry = this.swoopBirdMeshes.get(sb.id);
      if (!entry) {
        const clone = this.birdTemplate.clone(true);
        // Larger, sleeker silhouette with warm crimson-amber hawk plumage to stand out from perched pigeons
        clone.scale.set(1.75, 1.55, 1.8);
        clone.traverse((child) => {
          if ((child as THREE.Mesh).isMesh) {
            const m = child as THREE.Mesh;
            const srcMat = m.material as THREE.MeshStandardMaterial;
            if (srcMat && srcMat.name !== 'mat_bird_eye') {
              const tinted = srcMat.clone();
              if (srcMat.name === 'mat_bird_beak') {
                tinted.color.setHex(0xffb703);
              } else {
                tinted.color.setHex(0x8c2430);
                tinted.emissive = new THREE.Color(0x3a0c12);
                tinted.emissiveIntensity = 0.28;
              }
              m.material = tinted;
            }
          }
        });
        this.scene.add(clone);

        // Glowing curved incoming flight-arc telegraph line + apex gust ring over the tightrope
        const arcGroup = new THREE.Group();
        const arcPts: THREE.Vector3[] = [];
        const samples = 24;
        for (let i = 0; i <= samples; i++) {
          const t = i / samples;
          const ax = sb.startSide * 7.4 + -sb.startSide * 15.8 * t;
          const u = (t - 0.5) * 2;
          const ay = sb.apexHeight + u * u * 2.95;
          arcPts.push(new THREE.Vector3(ax, ay, 0));
        }
        const arcGeo = new THREE.BufferGeometry().setFromPoints(arcPts);
        const arcMat = new THREE.LineBasicMaterial({
          color: 0xffc857,
          transparent: true,
          opacity: 0.0,
          depthWrite: false,
        });
        const arcLine = new THREE.Line(arcGeo, arcMat);
        arcGroup.add(arcLine);

        const apexMat = new THREE.MeshBasicMaterial({
          color: 0xff8c42,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.0,
          depthWrite: false,
        });
        const apexRing = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.44, 24), apexMat);
        apexRing.position.set(0, sb.apexHeight, 0);
        arcGroup.add(apexRing);

        this.scene.add(arcGroup);

        entry = {
          root: clone,
          wingL: clone.getObjectByName('wing_L') ?? null,
          wingR: clone.getObjectByName('wing_R') ?? null,
          arcGroup,
          arcMat,
          apexRing,
          apexMat,
          trailAcc: 0,
        };
        this.swoopBirdMeshes.set(sb.id, entry);
      }

      const relZ = -(sb.z - meters);
      const isVisible = relZ < 10 && relZ > -85;
      entry.root.visible = isVisible;
      entry.arcGroup.visible = isVisible && sb.state !== 'departed';
      entry.arcGroup.position.set(0, 0, relZ);

      // Position & dynamic 3D flight orientation (dive pitch + banking roll)
      entry.root.position.set(sb.x, sb.y, relZ);
      const facingY = sb.gustDir > 0 ? -Math.PI / 2 : Math.PI / 2;
      entry.root.rotation.y = facingY;

      if (sb.state === 'telegraph') {
        entry.root.rotation.x = 0.24;
        entry.root.rotation.z = sb.gustDir * 0.22;
        const distAhead = sb.z - meters;
        const warnAlpha = distAhead < 18 ? Math.max(0, Math.min(1, (18 - distAhead) / 10)) : 0;
        const pulse = 0.65 + 0.35 * Math.sin(time * 12 + sb.id);
        entry.arcMat.opacity = warnAlpha * 0.58 * pulse;
        entry.apexMat.opacity = warnAlpha * 0.62 * pulse;
        entry.apexRing.scale.setScalar(0.9 + pulse * 0.25);
        entry.apexRing.rotation.z = time * 2.5 * sb.gustDir;
      } else if (sb.state === 'swooping') {
        // Compute dive pitch along the parabola derivative
        const u = (sb.progress - 0.5) * 2; // -1 (diving down) -> 0 (apex) -> +1 (climbing)
        entry.root.rotation.x = -u * 0.42;
        entry.root.rotation.z = sb.gustDir * (0.36 + (1 - Math.abs(u)) * 0.22);

        const fadeOut = sb.progress < 0.6 ? 1 : Math.max(0, 1 - (sb.progress - 0.6) / 0.4);
        entry.arcMat.opacity = 0.72 * fadeOut;
        entry.apexMat.opacity = 0.75 * fadeOut;
        entry.apexRing.scale.setScalar(1.0 + sb.progress * 0.55);

        // Emit crisp wingtip wind-streak trails during the dive
        if (isVisible && this.sparkles.length < 160) {
          entry.trailAcc += dt * 32;
          while (entry.trailAcc >= 1) {
            entry.trailAcc -= 1;
            const mat = new THREE.MeshBasicMaterial({
              color: Math.random() < 0.55 ? 0xfff0be : 0xffb347,
              transparent: true,
              opacity: 0.78,
              depthWrite: false,
            });
            const streak = new THREE.Mesh(this.streakGeo, mat);
            streak.scale.set(0.75 + Math.random() * 0.7, 0.55, 0.55);
            streak.position.set(
              sb.x - sb.gustDir * 0.35,
              sb.y + (Math.random() - 0.5) * 0.25,
              relZ + (Math.random() - 0.5) * 0.35
            );
            this.scene.add(streak);
            const life = 0.22 + Math.random() * 0.14;
            this.sparkles.push({
              mesh: streak,
              vel: new THREE.Vector3(-sb.gustDir * (1.8 + Math.random() * 1.4), (Math.random() - 0.4) * 0.6, 0.4),
              life,
              maxLife: life,
            });
          }
        }
      } else {
        entry.root.rotation.x = -0.35;
        entry.root.rotation.z = sb.gustDir * 0.15;
        entry.arcMat.opacity = 0;
        entry.apexMat.opacity = 0;
      }

      const flapAmp = sb.state === 'swooping' ? 1.08 : 0.78;
      const flap = Math.sin(sb.wingPhase) * flapAmp;
      if (entry.wingL) entry.wingL.rotation.z = flap;
      if (entry.wingR) entry.wingR.rotation.z = -flap;
    }

    for (const [id, entry] of this.swoopBirdMeshes.entries()) {
      if (!seen.has(id)) {
        this.scene.remove(entry.root);
        this.scene.remove(entry.arcGroup);
        entry.arcMat.dispose();
        entry.apexMat.dispose();
        entry.apexRing.geometry.dispose();
        this.swoopBirdMeshes.delete(id);
      }
    }
  }

  private updateShatterAndSparkles(dt: number): void {
    const gravity = -15.5;

    for (let i = this.flyingPlates.length - 1; i >= 0; i--) {
      const fp = this.flyingPlates[i];
      fp.vel.y += gravity * dt;
      fp.mesh.position.addScaledVector(fp.vel, dt);
      fp.mesh.rotation.x += fp.angVel.x * dt;
      fp.mesh.rotation.y += fp.angVel.y * dt;
      fp.mesh.rotation.z += fp.angVel.z * dt;
      fp.shatterTimer -= dt;

      if (!fp.shattered && fp.shatterTimer <= 0) {
        fp.shattered = true;
        this.shatterPlateAt(fp.mesh.position, fp.vel);
        this.scene.remove(fp.mesh);
        this.flyingPlates.splice(i, 1);
      }
    }

    for (let i = this.shards.length - 1; i >= 0; i--) {
      const s = this.shards[i];
      s.vel.y += gravity * dt;
      s.mesh.position.addScaledVector(s.vel, dt);
      s.mesh.rotation.x += s.angVel.x * dt;
      s.mesh.rotation.y += s.angVel.y * dt;
      s.mesh.rotation.z += s.angVel.z * dt;
      s.life -= dt;
      if (s.life <= 0) {
        this.scene.remove(s.mesh);
        this.shards.splice(i, 1);
      }
    }

    for (let i = this.sparkles.length - 1; i >= 0; i--) {
      const sp = this.sparkles[i];
      sp.vel.y -= (sp.grow ? 1.2 : 4.8) * dt;
      sp.mesh.position.addScaledVector(sp.vel, dt);
      sp.mesh.rotation.y += 8 * dt;
      if (sp.grow) {
        sp.mesh.scale.addScalar(dt * 3.8);
      }
      sp.life -= dt;
      const mat = sp.mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = Math.max(0, (sp.life / sp.maxLife) * (sp.grow ? 0.65 : 1.0));
      if (sp.life <= 0) {
        this.scene.remove(sp.mesh);
        mat.dispose();
        this.sparkles.splice(i, 1);
      }
    }
  }
}
