/**
 * 移动端自适应横/竖屏浮动虚拟摇杆（纯 Pointer Events，支持多指触控，不影响桌面端键鼠操作）
 * - 横屏模式：手指落在画布左半区（0~55%）即刻在落点浮现霓虹摇杆，右手操作大招键
 * - 竖屏模式：手指落在画布下方 84% 任意空白区即刻浮现摇杆，支持单手拇指爽玩或双手操作
 */
export class TouchJoystick {
  public moveX = 0;
  public moveY = 0;
  public active = false;

  private pointerId: number | null = null;
  private originX = 0;
  private originY = 0;
  private readonly maxRadius = 42;
  private readonly deadzone = 6;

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
    if (target?.closest('button, input, a, .ftue-combat-tip')) return;

    const rect = this.host.getBoundingClientRect();
    const relX = e.clientX - rect.left;
    const relY = e.clientY - rect.top;
    const isPortrait = rect.height > rect.width;

    if (isPortrait) {
      // 竖屏模式：避开顶部 16% HUD 区域，下方全区域均可单手起摇杆
      if (relY < rect.height * 0.16) return;
    } else {
      // 横屏模式：左 55% 区域触发浮动摇杆，右 45% 留给右手技能键
      if (relX > rect.width * 0.55) return;
    }

    e.preventDefault();
    this.pointerId = e.pointerId;
    this.active = true;
    const pad = 54;
    this.originX = Math.max(pad, Math.min(rect.width - pad, relX));
    this.originY = Math.max(pad, Math.min(rect.height - pad, relY));
    this.moveX = 0;
    this.moveY = 0;

    this.baseEl.style.left = `${this.originX}px`;
    this.baseEl.style.top = `${this.originY}px`;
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
    const curX = e.clientX - rect.left;
    const curY = e.clientY - rect.top;
    let dx = curX - this.originX;
    let dy = curY - this.originY;
    let dist = Math.hypot(dx, dy);

    // 跟手漂移（《弹壳特攻队》同款动态追随）：超过外圈半径时中心自动顺滑跟手，急停反拉零延迟
    if (dist > this.maxRadius) {
      const pull = dist - this.maxRadius;
      const ux = dx / dist;
      const uy = dy / dist;
      const pad = 46;
      this.originX = Math.max(pad, Math.min(rect.width - pad, this.originX + ux * pull));
      this.originY = Math.max(pad, Math.min(rect.height - pad, this.originY + uy * pull));
      this.baseEl.style.left = `${this.originX}px`;
      this.baseEl.style.top = `${this.originY}px`;
      dx = curX - this.originX;
      dy = curY - this.originY;
      dist = Math.hypot(dx, dy);
    }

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
