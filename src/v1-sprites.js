/**
 * @module sprites
 * @description 《星刃猫侠：霓虹割草大作战》专属赛博国风精灵与场景绘制引擎。
 * 彻底替代上游原版的纯色圆圈，为英雄、11 种普通怪物、5 大 Boss、武器弹道、
 * 经验星晶与 3 张主题地图提供富有动感的定制化视觉表现。
 */

/**
 * 绘制主角「星刃猫侠」（带呼吸弹跳、左右朝向、飘动赤红围巾、霓虹护目镜与星阵护体）
 */
export function renderCatHero(ctx, player, nowMs = performance.now()) {
    const t = nowMs / 1000;
    const facing = player.facingX < 0 ? -1 : 1;
    const moving = player.isMoving ? 1 : 0;
    const bob = moving ? Math.sin(t * 14) * 2.4 : Math.sin(t * 4) * 1.1;
    const r = player.size || 16;

    const strobe = player.invincible
        ? Math.floor(nowMs / 60) % 2 === 0
            ? 0.42
            : 1
        : 1;

    ctx.save();
    ctx.globalAlpha = strobe;

    // 1. 脚下赛博星阵光环（缓慢旋转）
    ctx.save();
    ctx.translate(player.x, player.y + r * 0.65);
    ctx.scale(1, 0.45);
    ctx.rotate(t * 1.4);
    ctx.strokeStyle = 'rgba(0, 240, 255, 0.42)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.45, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 70, 120, 0.35)';
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.85, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // 2. 圣域剑气护盾（原 Garlic 光环升级为霓虹星刃剑阵）
    const garlic = player.weapons?.find((w) => w.id === 'garlic');
    if (garlic) {
        const range = garlic.getRange(player);
        ctx.save();
        ctx.translate(player.x, player.y);
        const auraGrad = ctx.createRadialGradient(0, 0, range * 0.4, 0, 0, range);
        auraGrad.addColorStop(0, 'rgba(0, 245, 212, 0.03)');
        auraGrad.addColorStop(0.85, 'rgba(0, 245, 212, 0.14)');
        auraGrad.addColorStop(1, 'rgba(0, 245, 212, 0.38)');
        ctx.fillStyle = auraGrad;
        ctx.beginPath();
        ctx.arc(0, 0, range, 0, Math.PI * 2);
        ctx.fill();

        ctx.rotate(t * 1.8);
        ctx.strokeStyle = 'rgba(0, 245, 212, 0.55)';
        ctx.lineWidth = 2;
        ctx.setLineDash([12, 8]);
        ctx.beginPath();
        ctx.arc(0, 0, range, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        // 4 个环绕星芒节点
        for (let i = 0; i < 4; i++) {
            const ang = (i * Math.PI) / 2;
            ctx.fillStyle = '#72efdd';
            ctx.beginPath();
            ctx.arc(Math.cos(ang) * range, Math.sin(ang) * range, 3.5, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.restore();
    }

    // 3. 英雄本体（随朝向翻转）
    ctx.translate(player.x, player.y + bob);
    ctx.scale(facing, 1);

    // 背后霓虹光晕
    const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, r * 2.1);
    glow.addColorStop(0, 'rgba(0, 240, 255, 0.35)');
    glow.addColorStop(0.6, 'rgba(255, 45, 117, 0.12)');
    glow.addColorStop(1, 'rgba(0, 240, 255, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, r * 2.1, 0, Math.PI * 2);
    ctx.fill();

    // 飘扬赤红赛博围巾/披风（拖尾波浪）
    const wave = Math.sin(t * (moving ? 16 : 6)) * 4;
    ctx.fillStyle = '#e11d48';
    ctx.beginPath();
    ctx.moveTo(-4, 2);
    ctx.quadraticCurveTo(-r * 1.45, -2 + wave, -r * 1.85, 6 + wave * 1.2);
    ctx.quadraticCurveTo(-r * 1.25, 12 + wave * 0.6, -2, 10);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#fda4af';
    ctx.lineWidth = 1;
    ctx.stroke();

    // 身躯战甲（深靛紫 + 金色胸徽）
    ctx.fillStyle = '#1e1b4b';
    ctx.beginPath();
    ctx.roundRect(-r * 0.62, 1, r * 1.24, r * 0.92, 6);
    ctx.fill();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // 胸口核心能量菱形
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.moveTo(0, 4);
    ctx.lineTo(4, 8);
    ctx.lineTo(0, 12);
    ctx.lineTo(-4, 8);
    ctx.closePath();
    ctx.fill();

    // 猫侠头部（与主视觉封面统一的赛博暗银黑猫）
    ctx.fillStyle = '#475569';
    ctx.beginPath();
    ctx.arc(0, -r * 0.32, r * 0.72, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // 额头青蓝赛博电路微纹
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.94);
    ctx.lineTo(0, -r * 0.62);
    ctx.stroke();

    // 双尖猫耳（外暗银灰内暗紫红）
    const drawEar = (sign) => {
        ctx.fillStyle = '#475569';
        ctx.beginPath();
        ctx.moveTo(sign * r * 0.2, -r * 0.88);
        ctx.lineTo(sign * r * 0.75, -r * 1.48);
        ctx.lineTo(sign * r * 0.78, -r * 0.6);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.fillStyle = '#be123c';
        ctx.beginPath();
        ctx.moveTo(sign * r * 0.34, -r * 0.85);
        ctx.lineTo(sign * r * 0.66, -r * 1.24);
        ctx.lineTo(sign * r * 0.66, -r * 0.7);
        ctx.closePath();
        ctx.fill();
    };
    drawEar(-1);
    drawEar(1);

    // 赛博发光青蓝护目镜（核心记忆点！）
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.roundRect(-r * 0.56, -r * 0.58, r * 1.22, r * 0.44, 4);
    ctx.fill();

    const visorGrad = ctx.createLinearGradient(-r * 0.5, 0, r * 0.6, 0);
    visorGrad.addColorStop(0, '#06b6d4');
    visorGrad.addColorStop(0.5, '#67e8f9');
    visorGrad.addColorStop(1, '#38bdf8');
    ctx.fillStyle = visorGrad;
    ctx.beginPath();
    ctx.roundRect(-r * 0.46, -r * 0.5, r * 1.04, r * 0.28, 3);
    ctx.fill();

    // 护目镜高光反光斜条
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.beginPath();
    ctx.moveTo(1, -r * 0.49);
    ctx.lineTo(5, -r * 0.49);
    ctx.lineTo(2, -r * 0.24);
    ctx.lineTo(-2, -r * 0.24);
    ctx.closePath();
    ctx.fill();

    // 围巾领结
    ctx.fillStyle = '#f43f5e';
    ctx.beginPath();
    ctx.roundRect(-r * 0.62, r * 0.08, r * 1.24, r * 0.26, 4);
    ctx.fill();

    // 侧挂星刃小光剑
    ctx.strokeStyle = '#67e8f9';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(r * 0.55, 6);
    ctx.lineTo(r * 1.25, -5);
    ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.restore();
}

/**
 * 各类赛博妖灵敌人的专属形象绘制
 */
export function renderStyledEnemy(ctx, enemy, nowMs = performance.now()) {
    const t = nowMs / 1000;
    const r = enemy.size || 14;
    const id = enemy.id || enemy.type?.id || 'bat';
    const isHit = enemy.flashTimer > 0;
    const isSlowed = enemy.slowTimer > 0;
    const baseColor = isHit ? '#ffffff' : isSlowed ? '#7dd3fc' : enemy.color;

    ctx.save();
    ctx.translate(enemy.x, enemy.y);

    // 底部柔和阴影
    ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
    ctx.beginPath();
    ctx.ellipse(0, r * 0.82, r * 0.82, r * 0.32, 0, 0, Math.PI * 2);
    ctx.fill();

    if (enemy.boss) {
        drawBossSprite(ctx, enemy, r, t, baseColor, isHit);
    } else {
        switch (id) {
            case 'bat':
                drawCyberMoth(ctx, r, t, baseColor, enemy.id);
                break;
            case 'zombie':
            case 'slime':
            case 'slimeling':
                drawGlitchSlime(ctx, r, t, baseColor, id === 'zombie');
                break;
            case 'skeleton':
                drawMechaSamurai(ctx, r, t, baseColor);
                break;
            case 'wolf':
                drawShadowWolf(ctx, r, t, baseColor, enemy.dashActive > 0);
                break;
            case 'golem':
                drawCrystalGolem(ctx, r, t, baseColor);
                break;
            case 'ghost':
                drawLanternGhost(ctx, r, t, baseColor);
                break;
            case 'mage':
                drawCyberCultist(ctx, r, t, baseColor);
                break;
            case 'bomber':
                drawPulseBomber(ctx, r, t, baseColor, enemy.fuseArmed, enemy.fuseTimer, enemy.type?.fuseTime || 1.4);
                break;
            case 'illusionist':
                drawNeonFox(ctx, r, t, baseColor, enemy.isClone);
                break;
            default:
                drawGlitchSlime(ctx, r, t, baseColor, false);
                break;
        }
    }

    // 护盾六边形力场
    if (enemy.shielded && enemy.shieldHp > 0) {
        ctx.strokeStyle = 'rgba(103, 232, 249, 0.85)';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
            const a = (i * Math.PI) / 3 + t * 0.8;
            const px = Math.cos(a) * (r + 5);
            const py = Math.sin(a) * (r + 5);
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.stroke();
    }

    // 血条（仅受伤或 Boss 显示，减少满屏杂乱感）
    const pct = Math.max(0, enemy.hp / enemy.maxHp);
    if (enemy.boss || pct < 1) {
        const w = enemy.boss ? 86 : Math.max(26, r * 1.9);
        const h = enemy.boss ? 6 : 3.5;
        const yOff = -r - (enemy.boss ? 18 : 11);
        ctx.fillStyle = 'rgba(10, 12, 22, 0.82)';
        ctx.fillRect(-w / 2 - 1, yOff - 1, w + 2, h + 2);
        ctx.fillStyle = enemy.boss
            ? '#f43f5e'
            : pct > 0.5
              ? '#34d399'
              : pct > 0.25
                ? '#fbbf24'
                : '#fb7185';
        ctx.fillRect(-w / 2, yOff, w * pct, h);
    }

    ctx.restore();
}

function drawCyberMoth(ctx, r, t, color) {
    const flap = Math.sin(t * 18) * r * 0.45;
    // 霓虹双翼
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-r * 1.55, -r * 0.65 + flap);
    ctx.lineTo(-r * 1.15, r * 0.45);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(r * 1.55, -r * 0.65 + flap);
    ctx.lineTo(r * 1.15, r * 0.45);
    ctx.closePath();
    ctx.fill();

    // 翼缘发光线条
    ctx.strokeStyle = '#f0abfc';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // 核心躯体 + 红眼
    ctx.fillStyle = '#1e1b4b';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ff2a85';
    ctx.beginPath();
    ctx.arc(-r * 0.22, -1, 2.2, 0, Math.PI * 2);
    ctx.arc(r * 0.22, -1, 2.2, 0, Math.PI * 2);
    ctx.fill();
}

function drawGlitchSlime(ctx, r, t, color, isArmored) {
    const squash = 1 + Math.sin(t * 7) * 0.08;
    ctx.scale(squash, 2 - squash);

    // Q弹果冻穹顶
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(0, 0, r, Math.PI, 0, false);
    ctx.lineTo(r, r * 0.55);
    ctx.quadraticCurveTo(0, r * 0.85, -r, r * 0.55);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.lineWidth = 1.3;
    ctx.stroke();

    // 内部晶莹高光
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.beginPath();
    ctx.ellipse(-r * 0.35, -r * 0.35, r * 0.28, r * 0.15, -0.5, 0, Math.PI * 2);
    ctx.fill();

    // 发光豆豆眼
    ctx.fillStyle = isArmored ? '#fef08a' : '#0f172a';
    ctx.beginPath();
    ctx.arc(-r * 0.32, r * 0.05, Math.max(2, r * 0.16), 0, Math.PI * 2);
    ctx.arc(r * 0.32, r * 0.05, Math.max(2, r * 0.16), 0, Math.PI * 2);
    ctx.fill();

    if (isArmored) {
        // 头顶小天线/电路触角
        ctx.strokeStyle = '#bef264';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(0, -r);
        ctx.lineTo(0, -r * 1.45);
        ctx.stroke();
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(0, -r * 1.5, 2.5, 0, Math.PI * 2);
        ctx.fill();
    }
}

function drawMechaSamurai(ctx, r, t, color) {
    const bob = Math.sin(t * 10) * 1.6;
    ctx.translate(0, bob);

    // 骷髅机兵圆首
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.88, 0, Math.PI * 2);
    ctx.fill();

    // 武士兜鍪角饰
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.arc(0, -r * 0.25, r * 0.92, Math.PI, 0);
    ctx.fill();
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-r * 0.65, -r * 0.7);
    ctx.lineTo(0, -r * 1.32);
    ctx.lineTo(r * 0.65, -r * 0.7);
    ctx.stroke();

    // 幽蓝眼眶
    ctx.fillStyle = '#06b6d4';
    ctx.fillRect(-r * 0.45, -2, r * 0.32, 3.5);
    ctx.fillRect(r * 0.13, -2, r * 0.32, 3.5);

    // 侧挂光刃
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(r * 0.85, r * 0.5);
    ctx.lineTo(r * 1.3, -r * 0.6);
    ctx.stroke();
}

function drawShadowWolf(ctx, r, t, color, dashing) {
    if (dashing) {
        ctx.fillStyle = 'rgba(244, 63, 94, 0.35)';
        ctx.beginPath();
        ctx.arc(0, 0, r * 1.45, 0, Math.PI * 2);
        ctx.fill();
    }

    // 狼首菱形轮廓
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.1);
    ctx.lineTo(r * 1.05, 0);
    ctx.lineTo(0, r * 0.95);
    ctx.lineTo(-r * 1.05, 0);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = dashing ? '#fb7185' : '#fed7aa';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // 尖狼耳
    ctx.fillStyle = '#431407';
    ctx.beginPath();
    ctx.moveTo(-r * 0.75, -r * 0.3);
    ctx.lineTo(-r * 0.9, -r * 1.35);
    ctx.lineTo(-r * 0.25, -r * 0.8);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(r * 0.75, -r * 0.3);
    ctx.lineTo(r * 0.9, -r * 1.35);
    ctx.lineTo(r * 0.25, -r * 0.8);
    ctx.closePath();
    ctx.fill();

    // 凶光双目
    ctx.fillStyle = dashing ? '#fef08a' : '#ef4444';
    ctx.beginPath();
    ctx.arc(-r * 0.34, -1, 2.5, 0, Math.PI * 2);
    ctx.arc(r * 0.34, -1, 2.5, 0, Math.PI * 2);
    ctx.fill();
}

function drawCrystalGolem(ctx, r, t, color) {
    // 八边形重甲巨傀
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4 + Math.PI / 8;
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // 旋转核心晶石
    ctx.save();
    ctx.rotate(t * 2);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(-r * 0.34, -r * 0.34, r * 0.68, r * 0.68);
    ctx.fillStyle = '#e0f2fe';
    ctx.fillRect(-r * 0.16, -r * 0.16, r * 0.32, r * 0.32);
    ctx.restore();
}

function drawLanternGhost(ctx, r, t, color) {
    const floatY = Math.sin(t * 5) * 3;
    ctx.translate(0, floatY);
    ctx.globalAlpha *= 0.88;

    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(0, -r * 0.2, r * 0.85, Math.PI, 0, false);
    ctx.lineTo(r * 0.85, r * 0.7);
    ctx.lineTo(r * 0.35, r * 0.45);
    ctx.lineTo(0, r * 0.82);
    ctx.lineTo(-r * 0.35, r * 0.45);
    ctx.lineTo(-r * 0.85, r * 0.7);
    ctx.closePath();
    ctx.fill();

    // 鬼火笑眼
    ctx.fillStyle = '#0c4a6e';
    ctx.beginPath();
    ctx.arc(-r * 0.28, -r * 0.2, 2.8, 0, Math.PI * 2);
    ctx.arc(r * 0.28, -r * 0.2, 2.8, 0, Math.PI * 2);
    ctx.fill();
}

function drawCyberCultist(ctx, r, t, color) {
    // 悬浮法阵底环
    ctx.strokeStyle = 'rgba(217, 70, 239, 0.55)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.25, t * 2, t * 2 + Math.PI * 1.4);
    ctx.stroke();

    // 尖顶兜帽法袍
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.28);
    ctx.lineTo(r * 0.95, r * 0.78);
    ctx.lineTo(-r * 0.95, r * 0.78);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#f5d0fe';
    ctx.lineWidth = 1.3;
    ctx.stroke();

    // 独眼魔晶
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.3, 0, Math.PI * 2);
    ctx.fill();
}

function drawPulseBomber(ctx, r, t, color, armed, fuseTimer, fuseTime) {
    if (armed) {
        const ratio = Math.min(1, fuseTimer / fuseTime);
        ctx.fillStyle = `rgba(239, 68, 68, ${0.14 + ratio * 0.25})`;
        ctx.beginPath();
        ctx.arc(0, 0, 120 * ratio, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(248, 113, 113, 0.85)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
    }

    const blink = armed && Math.floor(t * 14) % 2 === 0;
    ctx.fillStyle = blink ? '#ffffff' : color;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    // 4 根脉冲尖刺
    ctx.strokeStyle = '#fed7aa';
    ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2 + t * 3;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r * 0.7, Math.sin(a) * r * 0.7);
        ctx.lineTo(Math.cos(a) * r * 1.3, Math.sin(a) * r * 1.3);
        ctx.stroke();
    }

    // 警示感叹号核心
    ctx.fillStyle = '#1c1917';
    ctx.font = `bold ${Math.round(r)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('!', 0, 1);
}

function drawNeonFox(ctx, r, t, color, isClone) {
    if (isClone) ctx.globalAlpha *= 0.65;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.88, 0, Math.PI * 2);
    ctx.fill();

    // 双尖狐耳
    ctx.beginPath();
    ctx.moveTo(-r * 0.75, -r * 0.2);
    ctx.lineTo(-r * 0.95, -r * 1.3);
    ctx.lineTo(-r * 0.15, -r * 0.75);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(r * 0.75, -r * 0.2);
    ctx.lineTo(r * 0.95, -r * 1.3);
    ctx.lineTo(r * 0.15, -r * 0.75);
    ctx.closePath();
    ctx.fill();

    // 金色狐面眼纹
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-r * 0.48, -2);
    ctx.lineTo(-r * 0.12, 1);
    ctx.moveTo(r * 0.48, -2);
    ctx.lineTo(r * 0.12, 1);
    ctx.stroke();
}

function drawBossSprite(ctx, enemy, r, t, baseColor, isHit) {
    const isIce = !!enemy.type?.iceQueen;
    const accent = isIce ? '#67e8f9' : '#f43f5e';
    const subAccent = isIce ? '#e0f2fe' : '#c084fc';

    // 双层旋转魔阵
    ctx.save();
    ctx.rotate(t * 0.9);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 3;
    ctx.setLineDash([14, 10]);
    ctx.beginPath();
    ctx.arc(0, 0, r + 10, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    ctx.save();
    ctx.rotate(-t * 1.3);
    ctx.strokeStyle = subAccent;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        const px = Math.cos(a) * (r + 17);
        const py = Math.sin(a) * (r + 17);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.restore();

    // Boss 本体核心
    const grad = ctx.createRadialGradient(0, -r * 0.2, r * 0.1, 0, 0, r);
    grad.addColorStop(0, isHit ? '#ffffff' : subAccent);
    grad.addColorStop(0.5, baseColor);
    grad.addColorStop(1, '#09090b');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 3;
    ctx.stroke();

    // 霸气王冠 / 魔王双角
    ctx.fillStyle = isIce ? '#bae6fd' : '#fbbf24';
    ctx.beginPath();
    ctx.moveTo(-r * 0.62, -r * 0.72);
    ctx.lineTo(-r * 0.85, -r * 1.32);
    ctx.lineTo(-r * 0.25, -r * 0.95);
    ctx.lineTo(0, -r * 1.42);
    ctx.lineTo(r * 0.25, -r * 0.95);
    ctx.lineTo(r * 0.85, -r * 1.32);
    ctx.lineTo(r * 0.62, -r * 0.72);
    ctx.closePath();
    ctx.fill();

    // 三只发光威压魔眼
    ctx.fillStyle = isIce ? '#ffffff' : '#fde047';
    ctx.beginPath();
    ctx.ellipse(-r * 0.32, -r * 0.08, r * 0.16, r * 0.1, 0.2, 0, Math.PI * 2);
    ctx.ellipse(r * 0.32, -r * 0.08, r * 0.16, r * 0.1, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(0, -r * 0.36, r * 0.13, 0, Math.PI * 2);
    ctx.fill();
}

/**
 * 炫酷能量飞剑环绕物（替代原 OrbitShard 黄点）
 */
export function renderStarBladeOrbit(ctx, shard) {
    ctx.save();
    ctx.translate(shard.x, shard.y);
    ctx.rotate(shard.angle + Math.PI / 2);

    // 剑气外晕
    const g = ctx.createRadialGradient(0, 0, 2, 0, 0, 16);
    g.addColorStop(0, 'rgba(103, 232, 249, 0.75)');
    g.addColorStop(1, 'rgba(103, 232, 249, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, 16, 0, Math.PI * 2);
    ctx.fill();

    // 发光飞剑刃身
    ctx.fillStyle = '#e0f2fe';
    ctx.beginPath();
    ctx.moveTo(15, 0);
    ctx.lineTo(2, -5);
    ctx.lineTo(-12, 0);
    ctx.lineTo(2, 5);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#06b6d4';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.restore();
}

/**
 * 升级后的赛博弹道渲染
 */
export function renderStyledProjectile(ctx, proj, nowMs = performance.now()) {
    ctx.save();
    ctx.translate(proj.x, proj.y);
    ctx.rotate(proj.angle);

    switch (proj.id) {
        case 'knife':
        case 'retro_blaster': {
            const grad = ctx.createLinearGradient(-16, 0, 16, 0);
            grad.addColorStop(0, 'rgba(6, 182, 212, 0)');
            grad.addColorStop(0.5, '#22d3ee');
            grad.addColorStop(1, '#ffffff');
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.moveTo(16, 0);
            ctx.lineTo(-14, -4);
            ctx.lineTo(-10, 0);
            ctx.lineTo(-14, 4);
            ctx.closePath();
            ctx.fill();
            break;
        }
        case 'magic_wand': {
            const glow = ctx.createRadialGradient(0, 0, 1, 0, 0, 13);
            glow.addColorStop(0, '#ffffff');
            glow.addColorStop(0.45, '#c084fc');
            glow.addColorStop(1, 'rgba(192, 132, 252, 0)');
            ctx.fillStyle = glow;
            ctx.beginPath();
            ctx.arc(0, 0, 13, 0, Math.PI * 2);
            ctx.fill();
            break;
        }
        case 'boomerang': {
            ctx.rotate(nowMs / 55);
            ctx.strokeStyle = '#fbbf24';
            ctx.lineWidth = 3.2;
            ctx.beginPath();
            ctx.arc(0, 0, 11, 0, Math.PI * 1.45);
            ctx.stroke();
            ctx.strokeStyle = '#fef08a';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.arc(0, 0, 7, Math.PI * 0.5, Math.PI * 1.9);
            ctx.stroke();
            break;
        }
        default: {
            const g = ctx.createRadialGradient(0, 0, 1, 0, 0, 9);
            g.addColorStop(0, '#ffffff');
            g.addColorStop(0.5, '#38bdf8');
            g.addColorStop(1, 'rgba(56, 189, 248, 0)');
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(0, 0, 9, 0, Math.PI * 2);
            ctx.fill();
            break;
        }
    }

    ctx.restore();
}

/**
 * 菱形发光星晶经验宝石（替代原版普通圆点）
 */
export function renderStarCrystalOrb(ctx, orb) {
    const a = orb.life < 2 ? Math.max(0, orb.life / 2) : 1;
    const s = orb.size;
    const isHigh = orb.value >= 25;
    const coreColor = isHigh ? '#fbbf24' : '#22d3ee';
    const glowColor = isHigh ? 'rgba(251, 191, 36, 0.55)' : 'rgba(34, 211, 238, 0.55)';

    ctx.save();
    ctx.globalAlpha = a;
    ctx.translate(orb.x, orb.y);

    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, s * 2.4);
    g.addColorStop(0, glowColor);
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, s * 2.4, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = coreColor;
    ctx.beginPath();
    ctx.moveTo(0, -s * 1.35);
    ctx.lineTo(s * 0.9, 0);
    ctx.lineTo(0, s * 1.35);
    ctx.lineTo(-s * 0.9, 0);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.7);
    ctx.lineTo(s * 0.4, 0);
    ctx.lineTo(0, s * 0.7);
    ctx.lineTo(-s * 0.4, 0);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
}

/**
 * 赛博主题地图地面纹理与装饰（在世界坐标系内按视口裁剪绘制，极低开销）
 */
export function drawStageDecorGrid(ctx, stageId, camera, vw, vh, tileSize = 64) {
    const cx = camera.worldX;
    const cy = camera.worldY;
    const startX = Math.floor(cx / tileSize) * tileSize;
    const startY = Math.floor(cy / tileSize) * tileSize;

    const lineColor =
        stageId === 'crypt'
            ? 'rgba(192, 132, 252, 0.08)'
            : stageId === 'tundra'
              ? 'rgba(125, 211, 252, 0.11)'
              : 'rgba(45, 212, 191, 0.08)';
    const dotColor =
        stageId === 'crypt'
            ? 'rgba(244, 63, 94, 0.22)'
            : stageId === 'tundra'
              ? 'rgba(224, 242, 254, 0.25)'
              : 'rgba(56, 189, 248, 0.22)';

    ctx.save();
    ctx.strokeStyle = lineColor;
    ctx.lineWidth = 1;

    for (let x = startX; x <= cx + vw; x += tileSize) {
        ctx.beginPath();
        ctx.moveTo(x, cy);
        ctx.lineTo(x, cy + vh);
        ctx.stroke();
    }
    for (let y = startY; y <= cy + vh; y += tileSize) {
        ctx.beginPath();
        ctx.moveTo(cx, y);
        ctx.lineTo(cx + vw, y);
        ctx.stroke();
    }

    // 确定性装饰节点（发光电路交点 / 霓虹竹影 / 冰晶星点）
    for (let gx = startX; gx <= cx + vw; gx += tileSize) {
        for (let gy = startY; gy <= cy + vh; gy += tileSize) {
            const hash = Math.abs(((gx * 73856093) ^ (gy * 19349663)) % 97);
            if (hash < 9) {
                ctx.fillStyle = dotColor;
                ctx.beginPath();
                ctx.arc(gx, gy, 2.2, 0, Math.PI * 2);
                ctx.fill();
            } else if (hash === 42) {
                // 地砖微弱发光纹饰
                ctx.strokeStyle = dotColor;
                ctx.lineWidth = 1;
                ctx.strokeRect(gx + 14, gy + 14, tileSize - 28, tileSize - 28);
            }
        }
    }

    ctx.restore();
}
