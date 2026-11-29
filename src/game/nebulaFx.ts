import * as THREE from 'three';
import {
  Alpha,
  Body,
  Color,
  Emitter,
  Life,
  Mass,
  Position,
  RadialVelocity,
  Radius,
  Rate,
  Scale,
  Span,
  SpriteRenderer,
  System,
  Vector3D,
} from 'three-nebula';
import { FighterClassId } from './types';

function createGlowSpriteTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(255,255,255,0.85)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

const WEAPON_PALETTE: Record<FighterClassId, { c1: string; c2: string; speed: number; spread: number }> = {
  sword: { c1: '#38bdf8', c2: '#e0f2fe', speed: 340, spread: 95 },
  assassin: { c1: '#c026d3', c2: '#f472b6', speed: 420, spread: 130 },
  greatsword: { c1: '#ff5500', c2: '#facc15', speed: 290, spread: 150 },
  spear: { c1: '#0ea5e9', c2: '#67e8f9', speed: 460, spread: 45 },
  archer: { c1: '#10b981', c2: '#fde047', speed: 380, spread: 80 },
  tangmen: { c1: '#a855f7', c2: '#4ade80', speed: 260, spread: 165 },
  monk: { c1: '#facc15', c2: '#ffffff', speed: 350, spread: 145 },
};

export class NebulaVfxEngine {
  private system: System;
  private spriteMat: THREE.SpriteMaterial;
  private activeEmitters: Array<{ emitter: Emitter; ttlMs: number }> = [];

  constructor(scene: THREE.Scene) {
    this.system = new System();
    this.system.addRenderer(new SpriteRenderer(scene, THREE));
    this.spriteMat = new THREE.SpriteMaterial({
      map: createGlowSpriteTexture(),
      color: 0xffffff,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
  }

  public emitWeaponBurst(
    classId: FighterClassId,
    x: number,
    y: number,
    angle: number,
    isHeavy: boolean
  ): void {
    // Cap concurrent emitters for smooth 60 FPS
    if (this.activeEmitters.length >= 18) return;

    const pal = WEAPON_PALETTE[classId];
    const count = isHeavy ? 18 : 11;
    const dirX = Math.cos(angle);
    const dirZ = Math.sin(angle);

    const emitter = new Emitter();
    emitter
      .setRate(new Rate(new Span(count, count + 4), new Span(0.01)))
      .setInitializers([
        new Mass(1),
        new Life(isHeavy ? 0.52 : 0.36),
        new Body(new THREE.Sprite(this.spriteMat)),
        new Radius(isHeavy ? 14 : 10, isHeavy ? 22 : 16),
        new Position(
          new THREE.Vector3(x + dirX * 26, 26, y + dirZ * 26) as unknown as any
        ),
        new RadialVelocity(
          new Span(pal.speed * 0.7, pal.speed * 1.15),
          new Vector3D(dirX, 0.28, dirZ),
          pal.spread
        ),
      ])
      .setBehaviours([
        new Alpha(0.95, 0),
        new Scale(isHeavy ? 1.55 : 1.15, 0.2),
        new Color(pal.c1, pal.c2),
      ])
      .emit(1);

    this.system.addEmitter(emitter);
    this.activeEmitters.push({ emitter, ttlMs: 750 });
  }

  public emitParryBurst(x: number, y: number): void {
    if (this.activeEmitters.length >= 22) return;
    const emitter = new Emitter();
    emitter
      .setRate(new Rate(new Span(22, 26), new Span(0.01)))
      .setInitializers([
        new Mass(1),
        new Life(0.5),
        new Body(new THREE.Sprite(this.spriteMat)),
        new Radius(12, 20),
        new Position(new THREE.Vector3(x, 28, y) as unknown as any),
        new RadialVelocity(new Span(240, 420), new Vector3D(0, 1, 0), 180),
      ])
      .setBehaviours([
        new Alpha(1, 0),
        new Scale(1.5, 0.15),
        new Color('#facc15', '#ffffff'),
      ])
      .emit(1);

    this.system.addEmitter(emitter);
    this.activeEmitters.push({ emitter, ttlMs: 750 });
  }

  public update(dtSec: number): void {
    const dtMs = dtSec * 1000;
    for (let i = this.activeEmitters.length - 1; i >= 0; i--) {
      const item = this.activeEmitters[i];
      item.ttlMs -= dtMs;
      if (item.ttlMs <= 0) {
        this.system.removeEmitter(item.emitter);
        item.emitter.destroy();
        this.activeEmitters.splice(i, 1);
      }
    }
    this.system.update(dtSec);
  }

  public destroy(): void {
    for (const item of this.activeEmitters) {
      this.system.removeEmitter(item.emitter);
      item.emitter.destroy();
    }
    this.activeEmitters = [];
    this.spriteMat.dispose();
  }
}
