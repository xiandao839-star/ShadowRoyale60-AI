import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

export interface ActiveVFXMesh {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  spinZ?: number;
  expandFrom?: number;
  expandTo?: number;
}

export interface ActiveLightning {
  line: THREE.Line;
  life: number;
  maxLife: number;
}

/**
 * Stage 5: Crisp Selective Bloom Post-Processing (strength=0.42, radius=0.28, threshold=0.90)
 * + Multi-Layer 3D Wuxia Skill VFX (emissiveIntensity: 2.2, AdditiveBlending — zero glare!).
 */
export class VFXManager {
  public readonly composer: EffectComposer;
  public readonly bloomPass: UnrealBloomPass;
  private readonly fxGroup: THREE.Group;
  private meshes: ActiveVFXMesh[] = [];
  private lightnings: ActiveLightning[] = [];

  constructor(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    fxGroup: THREE.Group,
    dpr: number
  ) {
    this.fxGroup = fxGroup;
    this.composer = new EffectComposer(renderer);
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(window.innerWidth, window.innerHeight);
    this.composer.addPass(new RenderPass(scene, camera));

    // Exact Stage 5 calibrated bloom: crisp glowing sword-qi & lightning without washing out characters!
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.42,
      0.28,
      0.9
    );
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());
  }

  public setSize(width: number, height: number, dpr: number): void {
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(width, height);
    this.bloomPass.setSize(width, height);
  }

  public clear(): void {
    for (const m of this.meshes) this.fxGroup.remove(m.mesh);
    for (const l of this.lightnings) this.fxGroup.remove(l.line);
    this.meshes = [];
    this.lightnings = [];
  }

  public spawnShockwave(x: number, y: number, maxRadius: number, color: number, life = 320): void {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.76, 1.0, 28),
      new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 2.2,
        transparent: true,
        opacity: 0.95,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, 3.6, y);
    ring.scale.setScalar(12);
    ring.renderOrder = 24;
    this.fxGroup.add(ring);
    this.meshes.push({
      mesh: ring,
      life,
      maxLife: life,
      expandFrom: 12,
      expandTo: maxRadius,
    });
  }

  public spawnCrescentSlash(
    x: number,
    y: number,
    angle: number,
    arcRad: number,
    range: number,
    color: number,
    withLavaCrack = false
  ): void {
    const r = Math.max(175, range * 1.65);

    // 1. Curved 3D Flying Sword-Qi Ribbon sweeping through air
    const segs = 14;
    const pos: number[] = [];
    const idx: number[] = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const a = angle - arcRad * 0.55 + t * arcRad * 1.1;
      const lift = Math.sin(t * Math.PI) * 34;
      pos.push(
        x + Math.cos(a) * (r * 0.45),
        38 + lift * 0.35,
        y + Math.sin(a) * (r * 0.45),
        x + Math.cos(a) * (r * 1.08),
        52 + lift,
        y + Math.sin(a) * (r * 1.08)
      );
      if (i < segs) {
        const b = i * 2;
        idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
      }
    }
    const ribbonGeo = new THREE.BufferGeometry();
    ribbonGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    ribbonGeo.setIndex(idx);
    const ribbon = new THREE.Mesh(
      ribbonGeo,
      new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 2.2,
        transparent: true,
        opacity: 0.96,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    ribbon.renderOrder = 26;
    this.fxGroup.add(ribbon);
    this.meshes.push({ mesh: ribbon, life: 250, maxLife: 250 });

    // 2. Crisp white-hot inner edge
    const core = new THREE.Mesh(
      new THREE.RingGeometry(r * 0.72, r * 1.0, 24, 1, -arcRad * 0.45, arcRad * 0.9),
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: color,
        emissiveIntensity: 2.2,
        transparent: true,
        opacity: 0.95,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    core.rotation.x = -Math.PI / 2;
    core.rotation.z = -angle;
    core.position.set(x, 44, y);
    core.renderOrder = 25;
    this.fxGroup.add(core);
    this.meshes.push({ mesh: core, life: 210, maxLife: 210 });

    // 3. Molten Lava Ground Crack on heavy slams
    if (withLavaCrack) {
      const fissure = new THREE.Mesh(
        new THREE.RingGeometry(r * 0.56, r * 0.74, 18, 1, -arcRad * 0.35, arcRad * 0.7),
        new THREE.MeshStandardMaterial({
          color: 0xff5500,
          emissive: 0xff5500,
          emissiveIntensity: 2.2,
          transparent: true,
          opacity: 0.92,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      fissure.rotation.x = -Math.PI / 2;
      fissure.rotation.z = -angle;
      fissure.position.set(x, 3.0, y);
      this.fxGroup.add(fissure);
      this.meshes.push({ mesh: fissure, life: 440, maxLife: 440 });
    }
  }

  public spawnSpearIceBurst(x: number, y: number, angle: number, range: number): void {
    const tipX = x + Math.cos(angle) * range;
    const tipY = y + Math.sin(angle) * range;
    this.spawnShockwave(tipX, tipY, 78, 0x38bdf8, 300);

    const spiralMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x38bdf8,
      emissiveIntensity: 2.2,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    for (let s = 1; s <= 3; s++) {
      const f = s / 3.4;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(13 + s * 6, 2.4, 6, 16), spiralMat);
      ring.position.set(x + Math.cos(angle) * range * f, 36, y + Math.sin(angle) * range * f);
      ring.rotation.y = -angle + Math.PI / 2;
      this.fxGroup.add(ring);
      this.meshes.push({ mesh: ring, life: 290, maxLife: 290, spinZ: 8 * (s % 2 === 0 ? 1 : -1) });
    }

    const crystalMat = new THREE.MeshStandardMaterial({
      color: 0x67e8f9,
      emissive: 0x38bdf8,
      emissiveIntensity: 2.2,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 + angle;
      const d = k === 0 ? 0 : 24 + (k % 2) * 14;
      const h = k === 0 ? 64 : 40 + (k % 3) * 10;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(8, h, 5), crystalMat);
      spike.position.set(tipX + Math.cos(a) * d, h * 0.45, tipY + Math.sin(a) * d);
      spike.rotation.z = k === 0 ? 0 : -Math.cos(a) * 0.25;
      spike.rotation.x = k === 0 ? 0 : Math.sin(a) * 0.25;
      this.fxGroup.add(spike);
      this.meshes.push({ mesh: spike, life: 400, maxLife: 400 });
    }
  }

  public spawnBaguaUltimate(x: number, y: number, color: number): void {
    const outer = new THREE.Mesh(
      new THREE.RingGeometry(155, 240, 8),
      new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 2.2,
        transparent: true,
        opacity: 0.94,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    outer.rotation.x = -Math.PI / 2;
    outer.position.set(x, 4.5, y);
    this.fxGroup.add(outer);
    this.meshes.push({ mesh: outer, life: 740, maxLife: 740, spinZ: 2.8 });

    const inner = new THREE.Mesh(
      new THREE.RingGeometry(78, 130, 6),
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: color,
        emissiveIntensity: 2.2,
        transparent: true,
        opacity: 0.88,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    inner.rotation.x = -Math.PI / 2;
    inner.position.set(x, 5.2, y);
    this.fxGroup.add(inner);
    this.meshes.push({ mesh: inner, life: 700, maxLife: 700, spinZ: -3.6 });
  }

  public spawnSkyLightning(x: number, y: number, color = 0xd946ef): void {
    const pts = [
      new THREE.Vector3(x + (Math.random() - 0.5) * 40, 440, y + (Math.random() - 0.5) * 40),
      new THREE.Vector3(x + (Math.random() - 0.5) * 58, 300, y + (Math.random() - 0.5) * 58),
      new THREE.Vector3(x + (Math.random() - 0.5) * 44, 165, y + (Math.random() - 0.5) * 44),
      new THREE.Vector3(x, 12, y),
    ];
    const line = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({ color })
    );
    this.fxGroup.add(line);
    this.lightnings.push({ line, life: 450, maxLife: 450 });
    this.spawnShockwave(x, y, 96, color, 360);
  }

  public update(dtMs: number): void {
    const dtSec = dtMs / 1000;
    for (let i = this.meshes.length - 1; i >= 0; i--) {
      const m = this.meshes[i];
      m.life -= dtMs;
      if (m.life <= 0) {
        this.fxGroup.remove(m.mesh);
        this.meshes.splice(i, 1);
      } else {
        const t = 1 - m.life / m.maxLife;
        if (m.spinZ) m.mesh.rotation.z += m.spinZ * dtSec;
        if (m.expandFrom !== undefined && m.expandTo !== undefined) {
          m.mesh.scale.setScalar(m.expandFrom + (m.expandTo - m.expandFrom) * t);
        }
        (m.mesh.material as THREE.Material).opacity = (1 - t) * 0.92;
      }
    }
    for (let i = this.lightnings.length - 1; i >= 0; i--) {
      const l = this.lightnings[i];
      l.life -= dtMs;
      if (l.life <= 0) {
        this.fxGroup.remove(l.line);
        this.lightnings.splice(i, 1);
      }
    }
  }

  public render(): void {
    this.composer.render();
  }
}
