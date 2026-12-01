import './styles.css';

import { ITEMS, TIER_META, WAVES, WEAPONS } from '@core/catalog';
import { getSkinsForHero, HERO_LIST, HEROES, SKIN_BY_ID } from '@core/heroes';
import { GameEngine, InputState, MAX_WEAPONS } from '@core/GameEngine';
import { HeroId } from '@core/types';
import { adManager } from '@platform/AdManager';
import { progressStore, RunUnlockResult } from '@platform/ProgressStore';
import { renderHeroPortrait, RigRenderer } from '@render/RigRenderer';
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
const dashSkillTitle = document.getElementById('dash-skill-title')!;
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

// 大厅当前正在检视/预览的英雄与皮肤（允许预览未解锁英雄/皮肤，点解锁或出战时校验）
let inspectedHeroId: HeroId = progressStore.getSelectedHeroId();
let inspectedSkinId: string = progressStore.getSelectedSkinId(inspectedHeroId);
let lastPhase = engine.phase;
let runRecorded = false;
let lastRunUnlocks: RunUnlockResult = { newHeroes: [], newSkins: [] };

interface PortraitTarget {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  heroId: HeroId;
  skinId: string;
  scale: number;
}
let portraitTargets: PortraitTarget[] = [];

// ===== 输入绑定 =====
window.addEventListener('keydown', (e) => {
  keys.add(e.code);
  if (e.code === 'Space' && !e.repeat && engine.phase === 'combat') {
    e.preventDefault();
    engine.triggerActiveSkill(input);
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
  engine.triggerActiveSkill(input);
});

dashBtn.addEventListener('click', () => {
  if (engine.phase === 'combat') engine.triggerActiveSkill(input);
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

function launchRunWith(heroId: HeroId, skinId: string): void {
  const finalHero = progressStore.isHeroUnlocked(heroId) ? heroId : progressStore.getSelectedHeroId();
  const finalSkin = progressStore.isSkinUnlocked(skinId)
    ? skinId
    : progressStore.getSelectedSkinId(finalHero);
  progressStore.selectHero(finalHero);
  progressStore.selectSkin(finalHero, finalSkin);
  inspectedHeroId = finalHero;
  inspectedSkinId = finalSkin;
  runRecorded = false;
  lastRunUnlocks = { newHeroes: [], newSkins: [] };

  engine.startNewRun(finalHero, finalSkin);
  lastPhase = engine.phase;
  renderOverlay();
  syncHud();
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

  const hero = engine.getActiveHero();
  dashSkillTitle.textContent = `${hero.skill.icon} ${hero.skill.name}`;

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

function bindPortraitCanvases(): void {
  portraitTargets = [];
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  overlayRoot.querySelectorAll<HTMLCanvasElement>('[data-portrait-hero]').forEach((el) => {
    const heroId = el.dataset.portraitHero as HeroId;
    const skinId = el.dataset.portraitSkin ?? HEROES[heroId].defaultSkinId;
    const scale = Number(el.dataset.portraitScale ?? '1.2');
    const logicalW = Number(el.dataset.w ?? '140');
    const logicalH = Number(el.dataset.h ?? '86');
    el.width = logicalW * dpr;
    el.height = logicalH * dpr;
    const ctx = el.getContext('2d');
    if (ctx) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      portraitTargets.push({ canvas: el, ctx, heroId, skinId, scale });
    }
  });
}

function renderPortraits(t: number): void {
  if (portraitTargets.length === 0) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  for (const item of portraitTargets) {
    renderHeroPortrait(
      item.ctx,
      item.canvas.width / dpr,
      item.canvas.height / dpr,
      item.heroId,
      item.skinId,
      t,
      item.scale,
    );
  }
}

function renderLobbyOverlay(): void {
  const snap = progressStore.getSnapshot();
  const activeHero = HEROES[inspectedHeroId];
  const heroUnlocked = progressStore.isHeroUnlocked(inspectedHeroId);
  const heroInfo = progressStore.getHeroUnlockInfo(inspectedHeroId);
  const skins = getSkinsForHero(inspectedHeroId);
  if (!skins.some((s) => s.id === inspectedSkinId)) {
    inspectedSkinId = progressStore.getSelectedSkinId(inspectedHeroId);
  }
  const activeSkin = SKIN_BY_ID[inspectedSkinId];
  const skinUnlocked = progressStore.isSkinUnlocked(inspectedSkinId);
  const skinInfo = progressStore.getSkinUnlockInfo(inspectedSkinId);

  // 同步背景舞台上的实时英雄与皮肤
  engine.setPreviewHero(inspectedHeroId, inspectedSkinId);

  const heroCardsHtml = HERO_LIST.map((hero) => {
    const unlocked = progressStore.isHeroUnlocked(hero.id);
    const info = progressStore.getHeroUnlockInfo(hero.id);
    const isSelected = hero.id === inspectedHeroId;
    const displaySkin = isSelected ? inspectedSkinId : progressStore.getSelectedSkinId(hero.id);
    const rarityCls = hero.rarity === '稀有' ? 'rare' : hero.rarity === '强力' ? 'strong' : '';

    return `
      <div class="hero-card ${isSelected ? 'selected' : ''} ${unlocked ? '' : 'locked'}" data-select-hero="${hero.id}">
        <div class="hero-card-top">
          <span class="rarity-tag ${rarityCls}">${hero.rarity}</span>
          <span class="status-tag ${unlocked ? '' : 'locked'}">${unlocked ? '✓ 已拥有' : '🔒 未解锁'}</span>
        </div>
        <canvas class="hero-portrait" data-portrait-hero="${hero.id}" data-portrait-skin="${displaySkin}" data-portrait-scale="1.22" data-w="190" data-h="86"></canvas>
        <div class="hero-name-row">
          <span class="hero-name">${hero.name}</span>
          <span class="hero-skill-chip">${hero.skill.icon} ${hero.skill.name}</span>
        </div>
        <div class="hero-badges">
          ${hero.statBadges.map((b) => `<span class="mini-badge">${b}</span>`).join('')}
        </div>
        ${
          unlocked
            ? `<div class="prog-row"><span style="color:#7dd3fc;">${hero.tagline}</span></div>`
            : `
              <div class="unlock-box">
                <div class="prog-row">
                  <span>${info.statusText}</span>
                  <span>${Math.round(info.ratio * 100)}%</span>
                </div>
                <div class="prog-track"><div class="prog-fill" style="width:${Math.round(info.ratio * 100)}%"></div></div>
                <button class="btn btn-ad btn-mini-ad" type="button" data-ad-hero="${hero.id}">
                  ▶ 看广告激活 (${info.adDone}/${info.adNeeded})
                </button>
              </div>
            `
        }
      </div>
    `;
  }).join('');

  const skinsHtml = skins
    .map((skin) => {
      const sUnlocked = progressStore.isSkinUnlocked(skin.id);
      const sInfo = progressStore.getSkinUnlockInfo(skin.id);
      const isSelected = skin.id === inspectedSkinId;
      return `
        <div class="skin-card ${isSelected ? 'selected' : ''}" data-select-skin="${skin.id}">
          <canvas class="skin-portrait" data-portrait-hero="${skin.heroId}" data-portrait-skin="${skin.id}" data-portrait-scale="0.88" data-w="72" data-h="58"></canvas>
          <div class="skin-name">${skin.name}</div>
          ${
            sUnlocked
              ? `<div class="skin-sub" style="color:#34d399;">${isSelected ? '✦ 已穿戴' : '点击穿戴'}</div>`
              : `
                <div class="skin-sub">${sInfo.statusText}</div>
                <button class="btn btn-ad btn-mini-ad" type="button" data-ad-skin="${skin.id}">
                  ▶ 广告(${sInfo.adDone}/${sInfo.adNeeded})
                </button>
              `
          }
        </div>
      `;
    })
    .join('');

  const starterWeaponsText = activeHero.starterWeapons
    .map((sw) => `${WEAPONS[sw.defId].name}(${TIER_META[sw.tier].label})`)
    .join(' + ');

  let primaryCtaHtml = '';
  if (heroUnlocked && skinUnlocked) {
    primaryCtaHtml = `
      <button id="btn-start-run" class="btn btn-primary" style="font-size:15px;padding:11px 28px;">
        ⚔️ 出战：${activeHero.name} · ${activeSkin.name}
      </button>
    `;
  } else if (!heroUnlocked) {
    const fallbackHero = HEROES[progressStore.getSelectedHeroId()];
    primaryCtaHtml = `
      <button id="btn-cta-ad-hero" class="btn btn-ad" style="font-size:14px;padding:11px 22px;">
        ▶ 看广告激活「${activeHero.name}」(${heroInfo.adDone}/${heroInfo.adNeeded})
      </button>
      <button id="btn-start-fallback" class="btn btn-cyan" style="font-size:14px;padding:11px 18px;">
        ⚔️ 用 ${fallbackHero.name} 直接出战
      </button>
    `;
  } else {
    primaryCtaHtml = `
      <button id="btn-cta-ad-skin" class="btn btn-ad" style="font-size:14px;padding:11px 20px;">
        ▶ 看广告解锁皮肤「${activeSkin.name}」(${skinInfo.adDone}/${skinInfo.adNeeded})
      </button>
      <button id="btn-start-fallback" class="btn btn-primary" style="font-size:14px;padding:11px 22px;">
        ⚔️ 用已拥有皮肤出战
      </button>
    `;
  }

  overlayRoot.innerHTML = `
    <div class="panel lobby-panel">
      <div class="lobby-header">
        <div class="lobby-title-wrap">
          <div class="lobby-title">猫刃突围</div>
          <div class="lobby-sub">4 大差异化英雄 × 12 套主题皮肤 · 纯进度或激励广告双轨解锁</div>
        </div>
        <div class="career-pills">
          <span class="pill">⚔️ 累计斩敌 <strong>${snap.totalKills}</strong></span>
          <span class="pill">🏆 最高波次 <strong>${snap.bestWave}/${WAVES.length}</strong></span>
          <span class="pill gold-pill">👑 通关 <strong>${snap.totalClears}</strong> 次</span>
        </div>
      </div>

      <div class="hero-grid">${heroCardsHtml}</div>

      <div class="wardrobe-bar">
        <div class="hero-detail">
          <div class="hero-detail-title">${activeHero.name} · <span style="color:#7dd3fc;">${activeSkin.name}</span></div>
          <div class="hero-detail-skill">
            <strong>${activeHero.skill.icon} 专属主动技「${activeHero.skill.name}」</strong>（冷却 ${activeHero.skill.cooldownSec}s）：${activeHero.skill.description}
          </div>
          <div class="hero-detail-weapons">开局武器：${starterWeaponsText}</div>
        </div>
        <div class="skin-strip">${skinsHtml}</div>
      </div>

      <div class="lobby-footer">
        <div class="controls-tip">WASD / 方向键移动 · <strong>空格 / 左键</strong> 释放专属主动技 · 每波黑市自动合成武器</div>
        <div class="btn-row">${primaryCtaHtml}</div>
      </div>
    </div>
  `;

  bindPortraitCanvases();

  // 英雄卡点击切换预览/出战
  overlayRoot.querySelectorAll<HTMLElement>('[data-select-hero]').forEach((card) => {
    card.addEventListener('click', () => {
      const hid = card.dataset.selectHero as HeroId;
      inspectedHeroId = hid;
      inspectedSkinId = progressStore.getSelectedSkinId(hid);
      if (progressStore.isHeroUnlocked(hid)) {
        progressStore.selectHero(hid);
      }
      renderLobbyOverlay();
    });
  });

  // 英雄广告解锁按钮
  overlayRoot.querySelectorAll<HTMLButtonElement>('[data-ad-hero]').forEach((btn) => {
    btn.addEventListener('click', async (ev) => {
      ev.stopPropagation();
      const hid = btn.dataset.adHero as HeroId;
      const ok = await adManager.showRewardedVideo('unlock_hero');
      if (ok) {
        progressStore.recordHeroAdWatch(hid);
        inspectedHeroId = hid;
        inspectedSkinId = progressStore.getSelectedSkinId(hid);
        sound.play('merge');
        renderLobbyOverlay();
      }
    });
  });

  // 皮肤卡点击预览/穿戴
  overlayRoot.querySelectorAll<HTMLElement>('[data-select-skin]').forEach((card) => {
    card.addEventListener('click', () => {
      const sid = card.dataset.selectSkin!;
      inspectedSkinId = sid;
      if (progressStore.isSkinUnlocked(sid)) {
        progressStore.selectSkin(inspectedHeroId, sid);
      }
      renderLobbyOverlay();
    });
  });

  // 皮肤广告解锁按钮
  overlayRoot.querySelectorAll<HTMLButtonElement>('[data-ad-skin]').forEach((btn) => {
    btn.addEventListener('click', async (ev) => {
      ev.stopPropagation();
      const sid = btn.dataset.adSkin!;
      const ok = await adManager.showRewardedVideo('unlock_skin');
      if (ok) {
        progressStore.recordSkinAdWatch(sid);
        inspectedSkinId = sid;
        sound.play('merge');
        renderLobbyOverlay();
      }
    });
  });

  document.getElementById('btn-start-run')?.addEventListener('click', () => {
    launchRunWith(inspectedHeroId, inspectedSkinId);
  });

  document.getElementById('btn-cta-ad-hero')?.addEventListener('click', async () => {
    const ok = await adManager.showRewardedVideo('unlock_hero');
    if (ok) {
      progressStore.recordHeroAdWatch(inspectedHeroId);
      inspectedSkinId = progressStore.getSelectedSkinId(inspectedHeroId);
      sound.play('merge');
      renderLobbyOverlay();
    }
  });

  document.getElementById('btn-cta-ad-skin')?.addEventListener('click', async () => {
    const ok = await adManager.showRewardedVideo('unlock_skin');
    if (ok) {
      progressStore.recordSkinAdWatch(inspectedSkinId);
      sound.play('merge');
      renderLobbyOverlay();
    }
  });

  document.getElementById('btn-start-fallback')?.addEventListener('click', () => {
    const readyHero = progressStore.isHeroUnlocked(inspectedHeroId)
      ? inspectedHeroId
      : progressStore.getSelectedHeroId();
    const readySkin = progressStore.getSelectedSkinId(readyHero);
    launchRunWith(readyHero, readySkin);
  });
}

function renderOverlay(): void {
  portraitTargets = [];
  if (engine.phase === 'combat') {
    overlayRoot.classList.remove('active');
    overlayRoot.innerHTML = '';
    renderWeaponsDock();
    return;
  }

  overlayRoot.classList.add('active');

  if (engine.phase === 'menu') {
    renderLobbyOverlay();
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
            <div style="font-size:12px;color:#94a3b8;">${engine.getActiveHero().name} · 伤害 ×${engine.stats.damageMult.toFixed(2)} · 攻速 ×${engine.stats.attackSpeedMult.toFixed(2)} · 暴击 +${Math.round(engine.stats.critBonus * 100)}% · 武器 ${engine.weapons.length}/${MAX_WEAPONS}</div>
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
  if (!runRecorded) {
    runRecorded = true;
    lastRunUnlocks = progressStore.recordRunResult(engine.totalKills, engine.waveIndex + 1, isWin);
  }
  const snap = progressStore.getSnapshot();
  const unlockedLabels = [
    ...lastRunUnlocks.newHeroes.map((hid) => `英雄「${HEROES[hid].name}」`),
    ...lastRunUnlocks.newSkins.map((sid) => `皮肤「${SKIN_BY_ID[sid].name}」`),
  ];

  overlayRoot.innerHTML = `
    <div class="panel menu-panel">
      <div class="title-main">${isWin ? '🎉 突破夜竹成功！' : '力竭倒下'}</div>
      <div class="subtitle-main">${engine.getActiveHero().name}（${engine.getActiveSkin().name}） · 第 ${engine.waveIndex + 1}/${WAVES.length} 波 · 斩敌 ${engine.totalKills} 只 · 累计斩敌 ${snap.totalKills}</div>
      ${
        unlockedLabels.length > 0
          ? `<div class="unlock-banner">🎉 进度达成！免费解锁：${unlockedLabels.join('、')}</div>`
          : ''
      }
      <div class="btn-row" style="margin-top:8px;">
        ${
          !isWin && !engine.revivedThisRun
            ? `<button id="btn-revive-ad" class="btn btn-ad">▶ 看广告：星阵续命（满血复活 + 清退妖群）</button>`
            : ''
        }
        <button id="btn-back-lobby" class="btn btn-ghost">🏠 切换英雄 / 皮肤</button>
        <button id="btn-restart" class="btn btn-primary">⚔️ 再来一局</button>
      </div>
    </div>
  `;

  document.getElementById('btn-revive-ad')?.addEventListener('click', async () => {
    const ok = await adManager.showRewardedVideo('revive');
    if (ok && engine.reviveWithAd()) {
      runRecorded = false;
      lastPhase = engine.phase;
      renderOverlay();
      syncHud();
    }
  });

  document.getElementById('btn-back-lobby')?.addEventListener('click', () => {
    engine.phase = 'menu';
    lastPhase = 'menu';
    inspectedHeroId = progressStore.getSelectedHeroId();
    inspectedSkinId = progressStore.getSelectedSkinId(inspectedHeroId);
    renderOverlay();
    syncHud();
  });

  document.getElementById('btn-restart')?.addEventListener('click', () => {
    launchRunWith(engine.activeHeroId, engine.activeSkinId);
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
  renderPortraits(now / 1000);
  requestAnimationFrame(loop);
}

// 初始化大厅舞台并渲染出战台
engine.setPreviewHero(inspectedHeroId, inspectedSkinId);
renderOverlay();
requestAnimationFrame(loop);
