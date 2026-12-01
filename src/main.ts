import './styles.css';

import { getWeaponSellPrice, ITEMS, SYNERGIES, TIER_META, WAVES, WEAPONS } from '@core/catalog';
import { getSkinsForHero, HERO_LIST, HEROES, SKIN_BY_ID } from '@core/heroes';
import { GameEngine, InputState, MAX_WEAPONS } from '@core/GameEngine';
import { formatTalentBonus, getTalentUpgradeCost, TalentId, TALENT_LIST } from '@core/meta';
import { HeroId } from '@core/types';
import { adManager } from '@platform/AdManager';
import { DAILY_HERO_TRIAL_LIMIT, progressStore, RunUnlockResult } from '@platform/ProgressStore';
import { renderHeroPortrait, RigRenderer } from '@render/RigRenderer';
import { SoundEngine } from '@render/SoundEngine';
import { TouchJoystick } from '@render/TouchJoystick';

const stageRoot = document.getElementById('stage-root')!;
const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const hudLayer = document.getElementById('hud-layer')!;
const overlayRoot = document.getElementById('overlay-root')!;
const hpText = document.getElementById('hud-hp-text')!;
const hpFill = document.getElementById('hud-hp-fill')!;
const goldText = document.getElementById('hud-gold')!;
const killsText = document.getElementById('hud-kills')!;
const comboBox = document.getElementById('hud-combo-box')!;
const comboCountEl = document.getElementById('hud-combo-count')!;
const comboBonusEl = document.getElementById('hud-combo-bonus')!;
const waveTitle = document.getElementById('hud-wave-title')!;
const waveTimer = document.getElementById('hud-wave-timer')!;
const hudSynergies = document.getElementById('hud-synergies')!;
const weaponsBar = document.getElementById('hud-weapons-bar')!;
const dashBtn = document.getElementById('btn-dash')!;
const dashSkillTitle = document.getElementById('dash-skill-title')!;
const dashCdLabel = document.getElementById('dash-cd-label')!;
const dashCdFill = document.getElementById('dash-cd-fill')!;
const aimModeBtn = document.getElementById('btn-aim-mode')!;
const bgmBtn = document.getElementById('btn-bgm')!;
const muteBtn = document.getElementById('btn-mute')!;
const pauseBtn = document.getElementById('btn-pause')!;

const engine = new GameEngine();
const renderer = new RigRenderer(canvas);
const sound = new SoundEngine();
const joystick = new TouchJoystick(stageRoot, () => engine.phase === 'combat' && !engine.paused);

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

// 大厅当前页签 & 正在检视的英雄与皮肤
type LobbyTab = 'heroes' | 'talents' | 'quests';
let lobbyTab: LobbyTab = 'heroes';
let inspectedHeroId: HeroId = progressStore.getSelectedHeroId();
let inspectedSkinId: string = progressStore.getSelectedSkinId(inspectedHeroId);
let lastPhase = engine.phase;
let runRecorded = false;
let doubledStardustThisRun = false;
let lastRunUnlocks: RunUnlockResult = { newHeroes: [], newSkins: [], stardustEarned: 0 };

function syncMusicMode(): void {
  if (engine.phase === 'combat') {
    if (engine.paused) {
      sound.setMusicMode('silent');
    } else if (engine.getCurrentWaveSpec().hasBoss && engine.enemies.some((e) => e.isBoss)) {
      sound.setMusicMode('boss');
    } else {
      sound.setMusicMode('combat');
    }
  } else {
    sound.setMusicMode('menu');
  }
}

// 首次用户交互解锁浏览器 Web Audio
window.addEventListener('pointerdown', () => sound.unlockAudio(), { once: true });
window.addEventListener('keydown', () => sound.unlockAudio(), { once: true });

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
  if (e.code === 'Escape' && !e.repeat && engine.phase === 'combat') {
    e.preventDefault();
    engine.togglePause();
    joystick.reset();
    syncMusicMode();
    renderOverlay();
    return;
  }
  if (e.code === 'Space' && !e.repeat && engine.phase === 'combat' && !engine.paused) {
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
  if (engine.phase !== 'combat' || engine.paused || e.button !== 0) return;
  // 触屏左半区交给浮动虚拟摇杆，仅鼠标或触屏右半区点击触发主动技
  if (e.pointerType === 'touch') {
    const rect = canvas.getBoundingClientRect();
    if (e.clientX - rect.left <= rect.width * 0.55) return;
  }
  const world = renderer.screenToWorld(e.clientX, e.clientY);
  input.aimWorldX = world.x;
  input.aimWorldY = world.y;
  engine.triggerActiveSkill(input);
});

dashBtn.addEventListener('click', () => {
  if (engine.phase === 'combat' && !engine.paused) engine.triggerActiveSkill(input);
});

aimModeBtn.addEventListener('click', () => {
  input.manualAim = !input.manualAim;
  aimModeBtn.textContent = input.manualAim ? '瞄准: 鼠标' : '瞄准: 自动';
});

bgmBtn.addEventListener('click', () => {
  const on = sound.toggleBgm();
  bgmBtn.textContent = on ? '🎵 音乐' : '🔇 音乐关';
});

muteBtn.addEventListener('click', () => {
  const muted = sound.toggleMute();
  muteBtn.textContent = muted ? '🔇 静音' : '🔊 音效';
});

pauseBtn.addEventListener('click', () => {
  if (engine.phase !== 'combat') return;
  engine.togglePause();
  joystick.reset();
  syncMusicMode();
  renderOverlay();
});

function pollMoveInput(): void {
  let x = 0;
  let y = 0;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1;
  if (keys.has('KeyW') || keys.has('ArrowUp')) y -= 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) y += 1;
  if (x === 0 && y === 0 && joystick.active) {
    x = joystick.moveX;
    y = joystick.moveY;
  }
  input.moveX = x;
  input.moveY = y;
}

function launchRunWith(heroId: HeroId, skinId: string, isTrial = false): void {
  const finalHero =
    isTrial || progressStore.isHeroUnlocked(heroId) ? heroId : progressStore.getSelectedHeroId();
  const finalSkin =
    isTrial || progressStore.isSkinUnlocked(skinId)
      ? skinId
      : progressStore.getSelectedSkinId(finalHero);
  if (!isTrial) {
    progressStore.selectHero(finalHero);
    progressStore.selectSkin(finalHero, finalSkin);
  }
  inspectedHeroId = finalHero;
  inspectedSkinId = finalSkin;
  runRecorded = false;
  doubledStardustThisRun = false;
  lastRunUnlocks = { newHeroes: [], newSkins: [], stardustEarned: 0 };

  engine.startNewRun(finalHero, finalSkin, progressStore.getTalentLevels());
  joystick.reset();
  lastPhase = engine.phase;
  syncMusicMode();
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

  // 连斩 Combo 倍率显示
  const showCombo = engine.comboCount >= 2;
  comboBox.classList.toggle('hidden', !showCombo);
  if (showCombo) {
    comboCountEl.textContent = `${engine.comboCount}`;
    const bonus = Math.round(engine.getComboGoldBonusPct() * 100);
    comboBonusEl.textContent = bonus > 0 ? `金币 +${bonus}%` : '';
  }

  const spec = engine.getCurrentWaveSpec();
  waveTitle.textContent = `第 ${spec.wave}/${WAVES.length} 波 · ${spec.title}`;
  waveTimer.textContent = `${Math.ceil(engine.waveTimeLeft)}`;

  const hero = engine.getActiveHero();
  dashSkillTitle.textContent = `${hero.skill.icon} ${hero.skill.name}`;

  const ready = engine.dashCooldown <= 0;
  dashBtn.classList.toggle('ready', ready);
  dashCdLabel.textContent = ready ? '就绪 [空格 / 左键]' : `${engine.dashCooldown.toFixed(1)}s`;
  const maxCd = engine.getEffectiveSkillCooldown();
  dashCdFill.style.width = `${ready ? 100 : Math.max(0, (1 - engine.dashCooldown / maxCd) * 100)}%`;
}

function renderWeaponsDock(): void {
  const activeSyns = engine.getSynergyStates().filter((s) => s.count > 0);
  hudSynergies.innerHTML = activeSyns
    .map(
      (s) => `
      <span class="syn-badge ${s.activeLevel > 0 ? 'active' : ''}" style="border-color:${s.activeLevel > 0 ? s.def.color : 'rgba(71,85,105,0.6)'}">
        ${s.def.icon} ${s.def.name} ${s.count}${s.activeLevel > 0 ? ` (${s.activeLevel}阶)` : '/2'}
      </span>
    `,
    )
    .join('');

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

  const remainingTrials = progressStore.getRemainingHeroTrials();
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
      <button id="btn-cta-ad-hero" class="btn btn-ad" style="font-size:13.5px;padding:10px 18px;">
        ▶ 看广告激活「${activeHero.name}」(${heroInfo.adDone}/${heroInfo.adNeeded})
      </button>
      ${
        remainingTrials > 0
          ? `<button id="btn-hero-trial" class="btn btn-cyan" style="font-size:13.5px;padding:10px 16px;">🎬 广告试玩 1 局 (${remainingTrials}/${DAILY_HERO_TRIAL_LIMIT})</button>`
          : ''
      }
      <button id="btn-start-fallback" class="btn btn-ghost" style="font-size:13px;padding:10px 14px;">
        用 ${fallbackHero.name} 出战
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

  // 星魂天赋树面板 HTML
  const talentsHtml = TALENT_LIST.map((td) => {
    const lv = progressStore.getTalentLevel(td.id);
    const maxed = lv >= td.maxLevel;
    const cost = getTalentUpgradeCost(td.id, lv);
    const canUp = progressStore.canUpgradeTalent(td.id);
    const curBonus = lv > 0 ? formatTalentBonus(td, lv) : '未激活';
    const nextBonus = !maxed ? formatTalentBonus(td, lv + 1) : '已满级';
    return `
      <div class="talent-card ${maxed ? 'maxed' : ''}">
        <div class="talent-top">
          <span>${td.icon} ${td.name}</span>
          <span style="color:${maxed ? '#fbbf24' : '#7dd3fc'};font-size:12px;">Lv.${lv}/${td.maxLevel}</span>
        </div>
        <div class="talent-bonus">当前：${curBonus} ${!maxed ? `→ ${nextBonus}` : ''}</div>
        <div class="talent-desc">${td.description}</div>
        <div class="prog-track"><div class="prog-fill" style="width:${Math.round((lv / td.maxLevel) * 100)}%"></div></div>
        <button class="btn ${maxed ? 'btn-ghost' : 'btn-cyan'}" style="padding:7px;font-size:12px;margin-top:auto;" type="button" data-upgrade-talent="${td.id}" ${canUp ? '' : 'disabled'}>
          ${maxed ? '✦ 已满级' : `✨ ${cost} 星尘强化`}
        </button>
      </div>
    `;
  }).join('');

  // 每日悬赏面板 HTML
  const questItems = progressStore.getDailyQuestStates();
  const unclaimedCount = progressStore.getUnclaimedQuestCount();
  const questsHtml = questItems
    .map((q) => {
      const pct = Math.round((q.current / q.def.target) * 100);
      return `
        <div class="quest-card ${q.completed && !q.claimed ? 'ready' : ''}">
          <div class="quest-info">
            <div class="quest-title">${q.def.title}</div>
            <div class="prog-row">
              <span>进度 ${q.current}/${q.def.target}</span>
              <span style="color:#e9d5ff;">奖励 ✨ ${q.def.rewardStardust} 星尘</span>
            </div>
            <div class="prog-track"><div class="prog-fill" style="width:${pct}%"></div></div>
          </div>
          <button class="btn ${q.claimed ? 'btn-ghost' : q.completed ? 'btn-ad' : 'btn-ghost'}" type="button" data-claim-quest="${q.def.id}" ${q.completed && !q.claimed ? '' : 'disabled'}>
            ${q.claimed ? '✓ 已领取' : q.completed ? `✨ 领取 +${q.def.rewardStardust}` : '进行中'}
          </button>
        </div>
      `;
    })
    .join('');

  const bodyHtml =
    lobbyTab === 'heroes'
      ? `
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
      `
      : lobbyTab === 'talents'
        ? `
          <div style="font-size:12.5px;color:#cbd5e1;">每局结算均可获得 <strong style="color:#e9d5ff;">✨ 星尘</strong>（当前持有 <strong>${snap.stardust}</strong>），永久强化所有英雄基础战力：</div>
          <div class="talent-grid">${talentsHtml}</div>
        `
        : `
          <div style="font-size:12.5px;color:#cbd5e1;">每日悬赏（${snap.daily.dateKey} 自动刷新）· 今日剩余强力英雄免费试玩：<strong>${remainingTrials}/${DAILY_HERO_TRIAL_LIMIT}</strong> 次</div>
          <div class="quest-list">${questsHtml}</div>
        `;

  overlayRoot.innerHTML = `
    <div class="panel lobby-panel">
      <div class="lobby-header">
        <div class="lobby-title-wrap">
          <div class="lobby-title">猫刃突围</div>
          <div class="lobby-sub">12 武器 × 5 羁绊 · 4 英雄 × 12 皮肤 · 手机触屏/键鼠双适配</div>
        </div>
        <div class="career-pills">
          <span class="pill stardust-pill">✨ 星尘 <strong>${snap.stardust}</strong></span>
          <span class="pill">⚔️ 斩敌 <strong>${snap.totalKills}</strong></span>
          <span class="pill">🏆 最高 <strong>${snap.bestWave}/${WAVES.length}</strong>波</span>
          <span class="pill gold-pill">👑 通关 <strong>${snap.totalClears}</strong></span>
        </div>
      </div>

      <div class="lobby-tabs">
        <button class="lobby-tab ${lobbyTab === 'heroes' ? 'active' : ''}" type="button" data-lobby-tab="heroes">⚔️ 英雄与皮肤</button>
        <button class="lobby-tab ${lobbyTab === 'talents' ? 'active' : ''}" type="button" data-lobby-tab="talents">✨ 星魂天赋</button>
        <button class="lobby-tab ${lobbyTab === 'quests' ? 'active' : ''}" type="button" data-lobby-tab="quests">
          📜 每日悬赏${unclaimedCount > 0 ? `<span class="tab-dot">${unclaimedCount}</span>` : ''}
        </button>
      </div>

      ${bodyHtml}

      <div class="lobby-footer">
        <div class="controls-tip">桌面端：WASD 走位 + 空格/左键放技能 · 手机端：左手滑动悬浮摇杆 + 右手大招键</div>
        <div class="btn-row">${primaryCtaHtml}</div>
      </div>
    </div>
  `;

  if (lobbyTab === 'heroes') {
    bindPortraitCanvases();
  } else {
    portraitTargets = [];
  }

  // 页签切换
  overlayRoot.querySelectorAll<HTMLButtonElement>('[data-lobby-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      lobbyTab = btn.dataset.lobbyTab as LobbyTab;
      renderLobbyOverlay();
    });
  });

  // 天赋升级按钮
  overlayRoot.querySelectorAll<HTMLButtonElement>('[data-upgrade-talent]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tid = btn.dataset.upgradeTalent as TalentId;
      if (progressStore.upgradeTalent(tid)) {
        sound.play('merge');
        renderLobbyOverlay();
      }
    });
  });

  // 悬赏领奖按钮
  overlayRoot.querySelectorAll<HTMLButtonElement>('[data-claim-quest]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const qid = btn.dataset.claimQuest!;
      if (progressStore.claimDailyQuest(qid) > 0) {
        sound.play('gold');
        renderLobbyOverlay();
      }
    });
  });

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

  document.getElementById('btn-hero-trial')?.addEventListener('click', async () => {
    const ok = await adManager.showRewardedVideo('hero_trial');
    if (ok && progressStore.consumeHeroTrial()) {
      launchRunWith(inspectedHeroId, HEROES[inspectedHeroId].defaultSkinId, true);
    }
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

function renderPauseOverlay(): void {
  const dpsList = engine.getDamageBreakdown();
  const synHtml = engine
    .getSynergyStates()
    .map((s) => {
      const nextTier = s.def.tiers.find((t) => s.count < t.threshold) ?? s.def.tiers[2];
      const curTier = [...s.def.tiers].reverse().find((t) => s.count >= t.threshold);
      return `
        <div class="synergy-chip ${s.activeLevel > 0 ? 'active' : ''}" style="border-color:${s.activeLevel > 0 ? s.def.color : 'rgba(71,85,105,0.5)'}">
          <div class="synergy-chip-top" style="color:${s.activeLevel > 0 ? s.def.color : '#cbd5e1'}">
            <span>${s.def.icon} ${s.def.name}</span>
            <span>${s.count}/6</span>
          </div>
          <div class="synergy-chip-desc">${curTier ? `✓ ${curTier.summary}` : `2件: ${nextTier.summary}`}</div>
        </div>
      `;
    })
    .join('');

  const dpsRowsHtml = dpsList
    .map(
      (d) => `
      <div class="dps-row">
        <div class="dps-meta">
          <span style="color:${d.color}">${d.label}</span>
          <span>${d.damage} 伤害 (${Math.round(d.share * 100)}%)</span>
        </div>
        <div class="dps-track">
          <div class="dps-fill" style="width:${Math.max(4, Math.round(d.share * 100))}%;background:${d.color}"></div>
        </div>
      </div>
    `,
    )
    .join('');

  overlayRoot.innerHTML = `
    <div class="panel pause-panel">
      <div class="shop-header">
        <div>
          <div style="font-size:22px;font-weight:900;">⏸ 战斗暂停 · 实时战绩</div>
          <div style="font-size:12px;color:#94a3b8;">
            ${engine.getActiveHero().name}（${engine.getActiveSkin().name}） · 伤害 ×${engine.stats.damageMult.toFixed(2)} · 暴击 +${Math.round(engine.getEffectiveCritBonus() * 100)}% · 闪避 ${Math.round(engine.getEffectiveDodgeChance() * 100)}% · 最高连斩 ${engine.maxCombo}
          </div>
        </div>
      </div>

      <div class="synergy-bar">${synHtml}</div>

      <div class="dps-list">
        <div style="font-size:12px;font-weight:800;color:#7dd3fc;margin-bottom:2px;">📊 本局武器与技能伤害贡献排行</div>
        ${dpsRowsHtml}
      </div>

      <div class="btn-row">
        <button id="btn-pause-lobby" class="btn btn-ghost">🏠 放弃并返回大厅</button>
        <button id="btn-resume" class="btn btn-primary">▶ 继续突围 [Esc]</button>
      </div>
    </div>
  `;

  document.getElementById('btn-resume')?.addEventListener('click', () => {
    engine.togglePause(false);
    syncMusicMode();
    renderOverlay();
  });

  document.getElementById('btn-pause-lobby')?.addEventListener('click', () => {
    engine.paused = false;
    engine.phase = 'menu';
    lastPhase = 'menu';
    joystick.reset();
    inspectedHeroId = progressStore.getSelectedHeroId();
    inspectedSkinId = progressStore.getSelectedSkinId(inspectedHeroId);
    syncMusicMode();
    renderOverlay();
    syncHud();
  });
}

function renderOverlay(): void {
  portraitTargets = [];
  if (engine.phase === 'combat') {
    if (engine.paused) {
      overlayRoot.classList.add('active');
      renderPauseOverlay();
      return;
    }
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
    const synergyBarHtml = engine
      .getSynergyStates()
      .map((s) => {
        const curTier = [...s.def.tiers].reverse().find((t) => s.count >= t.threshold);
        const nextTier = s.def.tiers.find((t) => s.count < t.threshold);
        const hint = curTier
          ? `✓ ${curTier.summary}`
          : nextTier
            ? `${nextTier.threshold}件: ${nextTier.summary}`
            : '';
        return `
          <div class="synergy-chip ${s.activeLevel > 0 ? 'active' : ''}" style="border-color:${s.activeLevel > 0 ? s.def.color : 'rgba(71,85,105,0.55)'}">
            <div class="synergy-chip-top" style="color:${s.activeLevel > 0 ? s.def.color : '#cbd5e1'}">
              <span>${s.def.icon} ${s.def.name}</span>
              <span>${s.count}/6</span>
            </div>
            <div class="synergy-chip-desc">${hint}</div>
          </div>
        `;
      })
      .join('');

    const cardsHtml = engine.shopOffers
      .map((offer) => {
        if (offer.sold) {
          return `<div class="offer-card" style="opacity:0.35;justify-content:center;text-align:center;">已购入</div>`;
        }
        const canBuy = engine.canBuyOffer(offer);
        const lockBtn = `
          <button class="btn ${offer.locked ? 'btn-ad' : 'btn-ghost'} btn-lock" type="button" data-lock="${offer.offerId}">
            ${offer.locked ? '🔓已锁' : '🔒锁定'}
          </button>
        `;
        if (offer.kind === 'weapon') {
          const def = WEAPONS[offer.defId];
          const tier = offer.tier ?? 1;
          const tm = TIER_META[tier];
          const willMerge =
            tier < 4 && engine.weapons.some((w) => w.defId === offer.defId && w.tier === tier);
          const tagsHtml = def.tags
            .map((t) => `<span class="offer-tag" style="color:${SYNERGIES[t].color}">${SYNERGIES[t].icon}${SYNERGIES[t].name}</span>`)
            .join('');
          return `
            <div class="offer-card ${willMerge ? 'can-merge' : ''} ${offer.locked ? 'locked' : ''}">
              <div>
                <div class="offer-title" style="color:${tm.color}">${def.name} · ${tm.label}</div>
                <div class="offer-tags">${tagsHtml}</div>
                ${willMerge ? `<span class="merge-pill" style="margin-top:4px;">✨ 自动合成→${TIER_META[(tier + 1) as 2 | 3 | 4].label}</span>` : ''}
                <div class="offer-desc" style="margin-top:5px;">${def.description}</div>
              </div>
              <div class="offer-actions">
                <button class="btn btn-cyan" style="flex:1;padding:7px;font-size:12px;" data-buy="${offer.offerId}" ${canBuy ? '' : 'disabled'}>
                  🪙 ${offer.price} 买
                </button>
                ${lockBtn}
              </div>
            </div>
          `;
        }
        const item = ITEMS.find((it) => it.id === offer.defId)!;
        return `
          <div class="offer-card ${offer.locked ? 'locked' : ''}">
            <div>
              <div class="offer-title">${item.icon} ${item.name}</div>
              <div class="offer-desc" style="margin-top:6px;">${item.description}</div>
            </div>
            <div class="offer-actions">
              <button class="btn btn-cyan" style="flex:1;padding:7px;font-size:12px;" data-buy="${offer.offerId}" ${canBuy ? '' : 'disabled'}>
                🪙 ${offer.price} 买
              </button>
              ${lockBtn}
            </div>
          </div>
        `;
      })
      .join('');

    const canSell = engine.weapons.length > 1;
    const ownedWeaponsHtml = engine.weapons
      .map((w) => {
        const def = WEAPONS[w.defId];
        const tm = TIER_META[w.tier];
        const sellGold = getWeaponSellPrice(w.defId, w.tier);
        return `
          <span class="owned-weapon-chip" style="border-color:${tm.color};color:${tm.color}">
            ${def.name}(${tm.label})
            ${canSell ? `<button class="btn-sell-chip" type="button" data-sell="${w.uid}">卖+🪙${sellGold}</button>` : ''}
          </span>
        `;
      })
      .join('');

    overlayRoot.innerHTML = `
      <div class="panel shop-panel">
        <div class="shop-header">
          <div>
            <div style="font-size:19px;font-weight:900;">🏮 第 ${engine.waveIndex + 1} 波告捷 · 黑市军械库</div>
            <div style="font-size:12px;color:#94a3b8;">${engine.getActiveHero().name} · 伤害 ×${engine.stats.damageMult.toFixed(2)} · 攻速 ×${engine.stats.attackSpeedMult.toFixed(2)} · 暴击 +${Math.round(engine.getEffectiveCritBonus() * 100)}% · 闪避 ${Math.round(engine.getEffectiveDodgeChance() * 100)}% · 武器 ${engine.weapons.length}/${MAX_WEAPONS}</div>
          </div>
          <div class="pill gold-pill" style="font-size:16px;padding:6px 14px;">🪙 ${engine.gold}</div>
        </div>

        <div class="synergy-bar">${synergyBarHtml}</div>
        <div class="owned-strip">当前武器（可出售换槽）：${ownedWeaponsHtml}</div>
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

    overlayRoot.querySelectorAll<HTMLButtonElement>('[data-lock]').forEach((btn) => {
      btn.addEventListener('click', () => {
        engine.toggleLockOffer(Number(btn.dataset.lock));
        renderOverlay();
      });
    });

    overlayRoot.querySelectorAll<HTMLButtonElement>('[data-sell]').forEach((btn) => {
      btn.addEventListener('click', () => {
        engine.sellWeapon(Number(btn.dataset.sell));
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
      syncMusicMode();
      renderOverlay();
      syncHud();
    });
    return;
  }

  // victory or defeat
  const isWin = engine.phase === 'victory';
  if (!runRecorded) {
    runRecorded = true;
    lastRunUnlocks = progressStore.recordRunResult(
      engine.totalKills,
      engine.waveIndex + 1,
      isWin,
      engine.maxCombo,
    );
  }
  const snap = progressStore.getSnapshot();
  const unlockedLabels = [
    ...lastRunUnlocks.newHeroes.map((hid) => `英雄「${HEROES[hid].name}」`),
    ...lastRunUnlocks.newSkins.map((sid) => `皮肤「${SKIN_BY_ID[sid].name}」`),
  ];
  const mvp = engine.getDamageBreakdown()[0];
  const earnedDust = lastRunUnlocks.stardustEarned;

  overlayRoot.innerHTML = `
    <div class="panel menu-panel">
      <div class="title-main">${isWin ? '🎉 突破夜竹成功！' : '力竭倒下'}</div>
      <div class="subtitle-main">${engine.getActiveHero().name}（${engine.getActiveSkin().name}） · 第 ${engine.waveIndex + 1}/${WAVES.length} 波 · 斩敌 ${engine.totalKills} 只 · 最高连斩 ${engine.maxCombo}</div>
      ${
        mvp && mvp.damage > 0
          ? `<div style="font-size:12.5px;color:#cbd5e1;">🏆 本局 MVP：<strong style="color:${mvp.color}">${mvp.label}</strong>（贡献 ${mvp.damage} 伤害 · ${Math.round(mvp.share * 100)}%）</div>`
          : ''
      }
      <div class="stardust-reward-box">
        ✨ 本局获得星尘 <strong>+${doubledStardustThisRun ? earnedDust * 2 : earnedDust}</strong>（当前总星尘 ${snap.stardust}，可在大厅升级星魂天赋）
      </div>
      ${
        unlockedLabels.length > 0
          ? `<div class="unlock-banner">🎉 进度达成！免费解锁：${unlockedLabels.join('、')}</div>`
          : ''
      }
      <div class="btn-row" style="margin-top:8px;">
        ${
          !doubledStardustThisRun && earnedDust > 0
            ? `<button id="btn-double-stardust" class="btn btn-ad">▶ 看广告：双倍星尘 (+✨${earnedDust})</button>`
            : ''
        }
        ${
          !isWin && !engine.revivedThisRun
            ? `<button id="btn-revive-ad" class="btn btn-ad">▶ 看广告：星阵续命（满血复活 + 清退妖群）</button>`
            : ''
        }
        <button id="btn-back-lobby" class="btn btn-ghost">🏠 回大厅 / 点天赋</button>
        <button id="btn-restart" class="btn btn-primary">⚔️ 再来一局</button>
      </div>
    </div>
  `;

  document.getElementById('btn-double-stardust')?.addEventListener('click', async () => {
    const ok = await adManager.showRewardedVideo('double_stardust');
    if (ok && !doubledStardustThisRun) {
      doubledStardustThisRun = true;
      progressStore.grantBonusStardust(earnedDust);
      sound.play('merge');
      renderOverlay();
    }
  });

  document.getElementById('btn-revive-ad')?.addEventListener('click', async () => {
    const ok = await adManager.showRewardedVideo('revive');
    if (ok && engine.reviveWithAd()) {
      runRecorded = false;
      doubledStardustThisRun = false;
      lastPhase = engine.phase;
      syncMusicMode();
      renderOverlay();
      syncHud();
    }
  });

  document.getElementById('btn-back-lobby')?.addEventListener('click', () => {
    engine.phase = 'menu';
    lastPhase = 'menu';
    joystick.reset();
    inspectedHeroId = progressStore.getSelectedHeroId();
    inspectedSkinId = progressStore.getSelectedSkinId(inspectedHeroId);
    syncMusicMode();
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
    joystick.reset();
    syncMusicMode();
    renderOverlay();
  }

  syncHud();
  renderer.render(engine, dt);
  renderPortraits(now / 1000);
  requestAnimationFrame(loop);
}

// 初始化大厅舞台并渲染出战台
engine.setPreviewHero(inspectedHeroId, inspectedSkinId);
syncMusicMode();
renderOverlay();
requestAnimationFrame(loop);
