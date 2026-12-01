/**
 * 移动端自适应左手浮动虚拟摇杆（纯 Pointer Events，支持多指触控，不影响桌面端键鼠操作）
 * - 手指落在画布左半区（0~55%）即刻在落点浮现霓虹摇杆，松手平滑隐藏
 * - 右手可同时点击右下角超大「专属主动技」按键实现边走边放技能
 */
export class TouchJoystick {
  public moveX = 0;
  public moveY = 0;
  public active = false;

  private pointerId: number | null = null;
  private originX = 0;
  private originY = 0;
  private readonly maxRadius = 52;
  private readonly deadzone = 7;

  private readonly baseEl: HTMLDivElement;
  private readonly knobEl: HTMLDivElement;

  constructor(
    private readonly host: HTMLElement,
    private readonly isCombatActive: () => boolean,
  ) {
    this.baseEl = document.createElement('div');
    this.baseEl.className = 'touch-joy-base hidden';
    this.knobEl = document.createElement('div');
    this.knobEl.className = 'touch-joy-knob';
    this.baseEl.appendChild(this.knobEl);
    this.host.appendChild(this.baseEl);

    this.host.addEventListener('pointerdown', this.onPointerDown, { passive: false });
    window.addEventListener('pointermove', this.onPointerMove, { passive: false });
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
  }

  public reset(): void {
    this.pointerId = null;
    this.active = false;
    this.moveX = 0;
    this.moveY = 0;
    this.baseEl.classList.add('hidden');
    this.knobEl.style.transform = 'translate(-50%, -50%)';
  }

  private onPointerDown = (e: PointerEvent): void => {
    if (e.pointerType !== 'touch') return;
    if (!this.isCombatActive() || this.pointerId !== null) return;

    const target = e.target as HTMLElement | null;
    if (target?.closest('button')) return;

    const rect = this.host.getBoundingClientRect();
    const relX = e.clientX - rect.left;
    const relY = e.clientY - rect.top;
    // 左 55% 区域触发浮动摇杆，右 45% 留给主动技点击
    if (relX > rect.width * 0.55) return;

    e.preventDefault();
    this.pointerId = e.pointerId;
    this.active = true;
    this.originX = relX;
    this.originY = relY;
    this.moveX = 0;
    this.moveY = 0;

    this.baseEl.style.left = `${relX}px`;
    this.baseEl.style.top = `${relY}px`;
    this.knobEl.style.transform = 'translate(-50%, -50%)';
    this.baseEl.classList.remove('hidden');
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (e.pointerId !== this.pointerId || !this.active) return;
    if (!this.isCombatActive()) {
      this.reset();
      return;
    }

    e.preventDefault();
    const rect = this.host.getBoundingClientRect();
    const dx = e.clientX - rect.left - this.originX;
    const dy = e.clientY - rect.top - this.originY;
    const dist = Math.hypot(dx, dy);

    if (dist < this.deadzone) {
      this.moveX = 0;
      this.moveY = 0;
      this.knobEl.style.transform = 'translate(-50%, -50%)';
      return;
    }

    const clamped = Math.min(this.maxRadius, dist);
    const nx = dx / dist;
    const ny = dy / dist;
    const mag = clamped / this.maxRadius;

    this.moveX = nx * mag;
    this.moveY = ny * mag;
    this.knobEl.style.transform = `translate(calc(-50% + ${nx * clamped}px), calc(-50% + ${ny * clamped}px))`;
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (e.pointerId !== this.pointerId) return;
    this.reset();
  };
}
