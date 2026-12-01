import './styles.css';

import { ITEMS, TIER_META, WAVES, WEAPONS } from '@core/catalog';
import { GameEngine, InputState, MAX_WEAPONS } from '@core/GameEngine';
import { adManager } from '@platform/AdManager';
import { RigRenderer } from '@render/RigRenderer';
import { SoundEngine } from '@render/SoundEngine';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const hudLayer = document.getElementById('hud-layer')!;
const overlayRoot = document.getElementById('overlay-root')!;
const hpText = document.getElementById('hud-hp-text')!;
const hpFill = document.getElementById('hud-hp-fill')!;
const goldText = document.getElementById('hud-gold')!;
const killsText = document.getElementById('hud-kills')!;
const waveTitle = document.getElementById('hud-wave-title')!;
const waveTimer = document.getElementById('hud-wave-timer')!;
const weaponsBar = document.getElementById('hud-weapons-bar')!;
const dashBtn = document.getElementById('btn-dash')!;
const dashCdLabel = document.getElementById('dash-cd-label')!;
const dashCdFill = document.getElementById('dash-cd-fill')!;
const aimModeBtn = document.getElementById('btn-aim-mode')!;
const muteBtn = document.getElementById('btn-mute')!;

const engine = new GameEngine();
const renderer = new RigRenderer(canvas);
const sound = new SoundEngine();

engine.onSound = (ev) => sound.play(ev);
adManager.setHooks({
  onBeforeShow: () => sound.setAdMuted(true),
  onAfterClose: () => sound.setAdMuted(false),
});

const keys = new Set<string>();
const input: InputState = {
  moveX: 0,
  moveY: 0,
  aimWorldX: null,
  aimWorldY: null,
  manualAim: false,
};

let lastPhase = engine.phase;

// ===== 输入绑定 =====
window.addEventListener('keydown', (e) => {
  keys.add(e.code);
  if (e.code === 'Space' && !e.repeat && engine.phase === 'combat') {
    e.preventDefault();
    engine.triggerDashSlash(input);
  }
});

window.addEventListener('keyup', (e) => {
  keys.delete(e.code);
});

canvas.addEventListener('pointermove', (e) => {
  const world = renderer.screenToWorld(e.clientX, e.clientY);
  input.aimWorldX = world.x;
  input.aimWorldY = world.y;
});

canvas.addEventListener('pointerdown', (e) => {
  if (engine.phase !== 'combat' || e.button !== 0) return;
  const world = renderer.screenToWorld(e.clientX, e.clientY);
  input.aimWorldX = world.x;
  input.aimWorldY = world.y;
  engine.triggerDashSlash(input);
});

dashBtn.addEventListener('click', () => {
  if (engine.phase === 'combat') engine.triggerDashSlash(input);
});

aimModeBtn.addEventListener('click', () => {
  input.manualAim = !input.manualAim;
  aimModeBtn.textContent = input.manualAim ? '瞄准: 鼠标' : '瞄准: 自动';
});

muteBtn.addEventListener('click', () => {
  const muted = sound.toggleMute();
  muteBtn.textContent = muted ? '🔇 静音' : '🔊 音效';
});

function pollMoveInput(): void {
  let x = 0;
  let y = 0;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1;
  if (keys.has('KeyW') || keys.has('ArrowUp')) y -= 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) y += 1;
  input.moveX = x;
  input.moveY = y;
}

// ===== UI 渲染 =====
function syncHud(): void {
  const showHud = engine.phase === 'combat';
  hudLayer.classList.toggle('hidden', !showHud);
  if (!showHud) return;

  hpText.textContent = `${Math.ceil(engine.playerHp)}/${engine.stats.maxHp}`;
  hpFill.style.width = `${Math.max(0, (engine.playerHp / engine.stats.maxHp) * 100)}%`;
  goldText.textContent = `${engine.gold}`;
  killsText.textContent = `${engine.totalKills}`;

  const spec = engine.getCurrentWaveSpec();
  waveTitle.textContent = `第 ${spec.wave}/${WAVES.length} 波 · ${spec.title}`;
  waveTimer.textContent = `${Math.ceil(engine.waveTimeLeft)}`;

  const ready = engine.dashCooldown <= 0;
  dashBtn.classList.toggle('ready', ready);
  dashCdLabel.textContent = ready ? '就绪 [空格 / 左键]' : `${engine.dashCooldown.toFixed(1)}s`;
  const maxCd = engine.dashMaxCooldown / Math.max(0.5, engine.stats.attackSpeedMult);
  dashCdFill.style.width = `${ready ? 100 : Math.max(0, (1 - engine.dashCooldown / maxCd) * 100)}%`;
}

function renderWeaponsDock(): void {
  weaponsBar.innerHTML = engine.weapons
    .map((w) => {
      const def = WEAPONS[w.defId];
      const tm = TIER_META[w.tier];
      return `
        <div class="w-slot" style="border-color:${tm.color}">
          <div style="color:${def.color}">${def.name}</div>
          <div class="w-slot-tier" style="color:${tm.color}">${tm.label}</div>
        </div>
      `;
    })
    .join('');
}

function renderOverlay(): void {
  if (engine.phase === 'combat') {
    overlayRoot.classList.remove('active');
    overlayRoot.innerHTML = '';
    renderWeaponsDock();
    return;
  }

  overlayRoot.classList.add('active');

  if (engine.phase === 'menu') {
    overlayRoot.innerHTML = `
      <div class="panel menu-panel">
        <div class="title-main">猫刃突围</div>
        <div class="subtitle-main">纯代码 2-Bone IK 骨骼动作 × 六武器肉鸽割草</div>
        <div class="feature-list">
          <div>• <strong>生动动作骨骼</strong>：真实双足 IK 迈步扬尘、4 节物理惯性红围巾、四足奔跑妖狼与折翼机械蝠</div>
          <div>• <strong>自然挥砍与射击</strong>：最多同时手持 6 把武器，自动瞄准、三阶段蓄力挥砍刀光 & 弹簧后坐力射击</div>
          <div>• <strong>操作方式</strong>：WASD / 方向键走位，<strong>空格键 / 鼠标左键</strong>释放「⚡ 瞬步斩」</div>
          <div>• <strong>波次黑市合成</strong>：每波结束后购买装备，两把同名同阶武器自动合成神阶！</div>
        </div>
        <div class="btn-row">
          <button id="btn-start-run" class="btn btn-primary" style="font-size:16px;padding:13px 34px;">
            ⚔️ 立即突围
          </button>
        </div>
      </div>
    `;
    document.getElementById('btn-start-run')?.addEventListener('click', () => {
      engine.startNewRun();
      lastPhase = engine.phase;
      renderOverlay();
      syncHud();
    });
    return;
  }

  if (engine.phase === 'shop') {
    const nextWave = WAVES[engine.waveIndex + 1];
    const cardsHtml = engine.shopOffers
      .map((offer) => {
        if (offer.sold) {
          return `<div class="offer-card" style="opacity:0.35;justify-content:center;text-align:center;">已购入</div>`;
        }
        const canBuy = engine.canBuyOffer(offer);
        if (offer.kind === 'weapon') {
          const def = WEAPONS[offer.defId];
          const tier = offer.tier ?? 1;
          const tm = TIER_META[tier];
          const willMerge =
            tier < 4 && engine.weapons.some((w) => w.defId === offer.defId && w.tier === tier);
          return `
            <div class="offer-card ${willMerge ? 'can-merge' : ''}">
              <div>
                <div class="offer-title" style="color:${tm.color}">${def.name} · ${tm.label}</div>
                ${willMerge ? `<span class="merge-pill">✨ 自动合成→${TIER_META[(tier + 1) as 2 | 3 | 4].label}</span>` : ''}
                <div class="offer-desc" style="margin-top:6px;">${def.description}</div>
              </div>
              <button class="btn btn-cyan" style="padding:7px;font-size:12px;" data-buy="${offer.offerId}" ${canBuy ? '' : 'disabled'}>
                🪙 ${offer.price} 购买
              </button>
            </div>
          `;
        }
        const item = ITEMS.find((it) => it.id === offer.defId)!;
        return `
          <div class="offer-card">
            <div>
              <div class="offer-title">${item.icon} ${item.name}</div>
              <div class="offer-desc" style="margin-top:6px;">${item.description}</div>
            </div>
            <button class="btn btn-cyan" style="padding:7px;font-size:12px;" data-buy="${offer.offerId}" ${canBuy ? '' : 'disabled'}>
              🪙 ${offer.price} 购买
            </button>
          </div>
        `;
      })
      .join('');

    const ownedWeaponsHtml = engine.weapons
      .map((w) => {
        const def = WEAPONS[w.defId];
        const tm = TIER_META[w.tier];
        return `<span class="pill" style="border:1px solid ${tm.color};color:${tm.color}">${def.name}(${tm.label})</span>`;
      })
      .join('');

    overlayRoot.innerHTML = `
      <div class="panel">
        <div class="shop-header">
          <div>
            <div style="font-size:20px;font-weight:900;">🏮 第 ${engine.waveIndex + 1} 波告捷 · 黑市军械库</div>
            <div style="font-size:12px;color:#94a3b8;">伤害 ×${engine.stats.damageMult.toFixed(2)} · 攻速 ×${engine.stats.attackSpeedMult.toFixed(2)} · 暴击 +${Math.round(engine.stats.critBonus * 100)}% · 武器 ${engine.weapons.length}/${MAX_WEAPONS}</div>
          </div>
          <div class="pill gold-pill" style="font-size:16px;padding:6px 14px;">🪙 ${engine.gold}</div>
        </div>

        <div class="owned-strip">当前武器：${ownedWeaponsHtml}</div>
        <div class="shop-grid">${cardsHtml}</div>

        <div class="shop-footer">
          <div class="btn-row">
            <button id="btn-reroll-gold" class="btn btn-ghost" ${engine.gold < engine.shopRerollCost ? 'disabled' : ''}>
              刷新 (🪙${engine.shopRerollCost})
            </button>
            <button id="btn-reroll-ad" class="btn btn-ad">▶ 看广告免费刷新</button>
          </div>
          <button id="btn-next-wave" class="btn btn-primary">
            进入第 ${nextWave?.wave ?? engine.waveIndex + 2} 波（${nextWave?.title ?? ''}）→
          </button>
        </div>
      </div>
    `;

    overlayRoot.querySelectorAll<HTMLButtonElement>('[data-buy]').forEach((btn) => {
      btn.addEventListener('click', () => {
        engine.buyShopOffer(Number(btn.dataset.buy));
        renderOverlay();
      });
    });

    document.getElementById('btn-reroll-gold')?.addEventListener('click', () => {
      if (engine.rerollShop(false)) renderOverlay();
    });

    document.getElementById('btn-reroll-ad')?.addEventListener('click', async () => {
      const ok = await adManager.showRewardedVideo('shop_refresh');
      if (ok && engine.rerollShop(true)) renderOverlay();
    });

    document.getElementById('btn-next-wave')?.addEventListener('click', () => {
      engine.enterNextWaveFromShop();
      lastPhase = engine.phase;
      renderOverlay();
      syncHud();
    });
    return;
  }

  // victory or defeat
  const isWin = engine.phase === 'victory';
  overlayRoot.innerHTML = `
    <div class="panel menu-panel">
      <div class="title-main">${isWin ? '🎉 突破夜竹成功！' : '力竭倒下'}</div>
      <div class="subtitle-main">抵达第 ${engine.waveIndex + 1}/${WAVES.length} 波 · 共斩敌 ${engine.totalKills} 只 · 持有 🪙${engine.gold}</div>
      <div class="btn-row" style="margin-top:8px;">
        ${
          !isWin && !engine.revivedThisRun
            ? `<button id="btn-revive-ad" class="btn btn-ad">▶ 看广告：星阵续命（满血复活 + 清退妖群）</button>`
            : ''
        }
        <button id="btn-restart" class="btn btn-primary">⚔️ 再来一局</button>
      </div>
    </div>
  `;

  document.getElementById('btn-revive-ad')?.addEventListener('click', async () => {
    const ok = await adManager.showRewardedVideo('revive');
    if (ok && engine.reviveWithAd()) {
      lastPhase = engine.phase;
      renderOverlay();
      syncHud();
    }
  });

  document.getElementById('btn-restart')?.addEventListener('click', () => {
    engine.startNewRun();
    lastPhase = engine.phase;
    renderOverlay();
    syncHud();
  });
}

// ===== 60fps 主循环 =====
let lastTs = performance.now();
function loop(now: number): void {
  const dt = Math.min(0.05, (now - lastTs) / 1000);
  lastTs = now;

  pollMoveInput();
  engine.step(dt, input);

  if (engine.phase !== lastPhase) {
    lastPhase = engine.phase;
    renderOverlay();
  }

  syncHud();
  renderer.render(engine, dt);
  requestAnimationFrame(loop);
}

// 初始化背景舞台上的预览姿势
engine.addOrMergeWeapon('katana', 1);
engine.addOrMergeWeapon('crossbow', 1);
renderOverlay();
requestAnimationFrame(loop);
