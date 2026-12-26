import * as THREE from 'three';

export type DamageNumberKind =
  | 'normal'
  | 'shock'
  | 'freeze'
  | 'explosive'
  | 'toxic'
  | 'ap'
  | 'melee'
  | 'armor'
  | 'heal';

interface DamageNumberSlot {
  sprite: THREE.Sprite;
  mat: THREE.SpriteMaterial;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  tex: THREE.CanvasTexture;
  vel: THREE.Vector3;
  baseTilt: number;
  baseScale: number;
  life: number;
  maxLife: number;
}

export interface DamageNumberSystem {
  spawn: (
    pos: THREE.Vector3,
    amount: number,
    kind: DamageNumberKind,
    isCrit?: boolean,
    customText?: string,
  ) => void;
  update: (dt: number) => void;
  clear: () => void;
  dispose: () => void;
}

const POOL_SIZE = 40;
const CANVAS_W = 160;
const CANVAS_H = 80;

const KIND_STYLE: Record<
  DamageNumberKind,
  { fill: string; stroke: string; scale: number; life: number }
> = {
  normal: {
    fill: '#e2d7b4',
    stroke: '#090d16',
    scale: 0.42,
    life: 0.72,
  },
  shock: {
    fill: '#fde047',
    stroke: '#271a03',
    scale: 0.44,
    life: 0.74,
  },
  freeze: {
    fill: '#38bdf8',
    stroke: '#081b2e',
    scale: 0.44,
    life: 0.76,
  },
  explosive: {
    fill: '#ff4d3d',
    stroke: '#1a0605',
    scale: 0.46,
    life: 0.74,
  },
  toxic: {
    fill: '#c084fc',
    stroke: '#1a0b2e',
    scale: 0.42,
    life: 0.7,
  },
  ap: {
    fill: '#f8fafc',
    stroke: '#0f172a',
    scale: 0.44,
    life: 0.74,
  },
  melee: {
    fill: '#cbd5e1',
    stroke: '#090d16',
    scale: 0.44,
    life: 0.74,
  },
  armor: {
    fill: '#e2e8f0',
    stroke: '#0f172a',
    scale: 0.4,
    life: 0.62,
  },
  heal: {
    fill: '#4ade80',
    stroke: '#052e16',
    scale: 0.46,
    life: 0.94,
  },
};

function formatDamage(amount: number): string {
  const rounded = Math.round(amount * 10) / 10;
  return Number.isInteger(rounded) ? `${rounded}` : rounded.toFixed(1);
}

export function createDamageNumberSystem(
  scene: THREE.Scene,
): DamageNumberSystem {
  const slots: DamageNumberSlot[] = [];

  for (let i = 0; i < POOL_SIZE; i++) {
    const canvas = document.createElement('canvas');
    canvas.width = CANVAS_W;
    canvas.height = CANVAS_H;
    const ctx = canvas.getContext('2d')!;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.visible = false;
    sprite.renderOrder = 20;
    sprite.frustumCulled = false;
    scene.add(sprite);

    slots.push({
      sprite,
      mat,
      canvas,
      ctx,
      tex,
      vel: new THREE.Vector3(),
      baseTilt: 0,
      baseScale: 0.42,
      life: 0,
      maxLife: 0.72,
    });
  }

  let nextIdx = 0;

  return {
    spawn(pos, amount, kind, isCrit = false, customText?: string) {
      const slot = slots[nextIdx];
      nextIdx = (nextIdx + 1) % POOL_SIZE;

      const style = KIND_STYLE[kind];
      const text = customText ?? formatDamage(amount);
      const { ctx } = slot;

      ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.font = customText
        ? '700 38px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif'
        : isCrit
          ? '700 48px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif'
          : '600 42px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

      // Subtle dark outline for crisp contrast over night fog
      ctx.lineWidth = isCrit ? 7 : 6;
      ctx.strokeStyle = style.stroke;
      ctx.strokeText(text, CANVAS_W / 2, CANVAS_H / 2);

      ctx.fillStyle = style.fill;
      ctx.fillText(text, CANVAS_W / 2, CANVAS_H / 2);

      slot.tex.needsUpdate = true;

      const scaleMult = isCrit ? 1.24 : 1.0;
      slot.sprite.position.set(
        pos.x + (Math.random() - 0.5) * 0.28,
        pos.y + 0.14 + Math.random() * 0.12,
        pos.z + (Math.random() - 0.5) * 0.28,
      );
      slot.vel.set(
        (Math.random() - 0.5) * 1.4,
        1.75 + Math.random() * 0.65,
        (Math.random() - 0.5) * 1.4,
      );
      slot.baseTilt = (Math.random() - 0.5) * 0.14;
      slot.baseScale = style.scale * scaleMult;
      slot.life = isCrit ? style.life + 0.1 : style.life;
      slot.maxLife = slot.life;
      slot.mat.rotation = slot.baseTilt;
      slot.mat.opacity = 1;
      slot.sprite.scale.set(
        slot.baseScale * 2.0 * 0.55,
        slot.baseScale * 0.55,
        1,
      );
      slot.sprite.visible = true;
    },

    update(dt) {
      for (let i = 0; i < slots.length; i++) {
        const s = slots[i];
        if (s.life <= 0) continue;
        s.life -= dt;
        if (s.life <= 0) {
          s.sprite.visible = false;
          continue;
        }

        const age = 1 - s.life / s.maxLife;
        s.vel.y -= 4.2 * dt;
        s.sprite.position.addScaledVector(s.vel, dt);

        // Snappy punchy scale curve: pop big then settle
        let pop = 1.0;
        if (age < 0.14) {
          pop = 0.55 + (age / 0.14) * 0.85; // 0.55 -> 1.4
        } else if (age < 0.3) {
          pop = 1.4 - ((age - 0.14) / 0.16) * 0.4; // 1.4 -> 1.0
        } else {
          pop = 1.0 - (age - 0.3) * 0.18;
        }
        s.sprite.scale.set(s.baseScale * 2.0 * pop, s.baseScale * pop, 1);
        s.mat.rotation = s.baseTilt * (1 - age * 0.4);
        s.mat.opacity = age > 0.68 ? Math.max(0, 1 - (age - 0.68) / 0.32) : 1;
      }
    },

    clear() {
      for (let i = 0; i < slots.length; i++) {
        slots[i].life = 0;
        slots[i].sprite.visible = false;
      }
    },

    dispose() {
      for (let i = 0; i < slots.length; i++) {
        scene.remove(slots[i].sprite);
        slots[i].tex.dispose();
        slots[i].mat.dispose();
      }
    },
  };
}
