import { Vec2 } from './types';

/**
 * 2-Bone Inverse Kinematics（二关节解析 IK 求解器，余弦定理）
 * 给定髋/肩关节 root、目标脚掌/手掌 target、大腿/上臂长 L1、小腿/前臂长 L2 与弯曲方向 bendSign，
 * 返回精确的膝盖/肘关节世界坐标，让角色腿部迈步拥有真实的弯曲与伸展感。
 */
export function solveTwoBoneIK(
  root: Vec2,
  target: Vec2,
  len1: number,
  len2: number,
  bendSign: 1 | -1 = 1,
): { joint: Vec2; end: Vec2 } {
  const dx = target.x - root.x;
  const dy = target.y - root.y;
  const rawDist = Math.hypot(dx, dy);
  const maxReach = Math.max(0.001, len1 + len2 - 0.01);
  const minReach = Math.abs(len1 - len2) + 0.01;
  const dist = Math.max(minReach, Math.min(maxReach, rawDist));

  const baseAngle = Math.atan2(dy, dx);
  const cosA = (len1 * len1 + dist * dist - len2 * len2) / (2 * len1 * dist);
  const clampedCos = Math.max(-1, Math.min(1, cosA));
  const angleA = Math.acos(clampedCos);

  const jointAngle = baseAngle + bendSign * angleA;
  const joint: Vec2 = {
    x: root.x + Math.cos(jointAngle) * len1,
    y: root.y + Math.sin(jointAngle) * len1,
  };

  const end: Vec2 =
    rawDist > maxReach && rawDist > 0.001
      ? {
          x: root.x + (dx / rawDist) * maxReach,
          y: root.y + (dy / rawDist) * maxReach,
        }
      : { x: target.x, y: target.y };

  return { joint, end };
}

/**
 * 惯性物理链（用于主角 4 节赤红赛博围巾 / 飘带，实现真实 Follow-Through 惯性延迟）
 */
export class PhysicsChain {
  public readonly nodes: Vec2[];

  constructor(
    count: number,
    private readonly segmentLength: number,
    startX = 0,
    startY = 0,
  ) {
    this.nodes = Array.from({ length: count }, (_, i) => ({
      x: startX - i * segmentLength,
      y: startY,
    }));
  }

  public reset(x: number, y: number, facingX: 1 | -1): void {
    for (let i = 0; i < this.nodes.length; i++) {
      this.nodes[i].x = x - facingX * i * this.segmentLength;
      this.nodes[i].y = y;
    }
  }

  public update(anchorX: number, anchorY: number, windX: number, windY: number, dt: number): void {
    this.nodes[0].x = anchorX;
    this.nodes[0].y = anchorY;

    for (let i = 1; i < this.nodes.length; i++) {
      const prev = this.nodes[i - 1];
      const curr = this.nodes[i];

      // 施加轻微风力与惯性飘动
      curr.x += windX * dt;
      curr.y += windY * dt;

      const dx = curr.x - prev.x;
      const dy = curr.y - prev.y;
      const dist = Math.hypot(dx, dy) || 0.001;
      curr.x = prev.x + (dx / dist) * this.segmentLength;
      curr.y = prev.y + (dy / dist) * this.segmentLength;
    }
  }
}

/** 角度最短差值平滑插值 */
export function lerpAngle(current: number, target: number, factor: number): number {
  let diff = target - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * Math.max(0, Math.min(1, factor));
}
