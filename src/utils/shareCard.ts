/**
 * @file src/utils/shareCard.ts
 * Offscreen HTML5 Canvas renderer generating Light/Dark 4:5 Post and 9:16 Story PNG share cards (PR, Workout, Wrapped).
 *
 * Links:
 * - Imports: src/types.ts, src/utils/calculations.ts, src/utils/trainingInsights.ts, src/utils/workoutSummary.ts
 * - Imported by: src/components/MilestonesTab.tsx, src/components/ShareCardModal.tsx
 * - Note: Feeds ShareCardModal. Vertical rhythm tuned so 4:5 Post Wrapped cards always fit the LATEST PR HIGHLIGHT strip above the footer.
 */
import type { Unit } from '../types';
import { formatCompactVolume, formatWrappedVolume } from './calculations';
import type { WorkoutSummaryData } from './workoutSummary';
import { formatWrappedPeriodSubtitle, type WrappedSummary } from './trainingInsights';
import { isFestiveWrapped } from './wrappedStory';

export type ShareCardFormat = 'post' | 'story';
export type ShareCardTheme = 'dark' | 'light';

export type ShareCardPayload =
  | {
      kind: 'workout';
      summary: WorkoutSummaryData;
      durationLabel?: string | null;
      prCount?: number;
      hideWeights?: boolean;
    }
  | {
      kind: 'pr';
      exerciseName: string;
      category: string;
      valueLabel: string;
      previousLabel: string | null;
      deltaLabel: string;
      dateLabel: string;
      hideWeights?: boolean;
    }
  | {
      kind: 'wrapped';
      wrapped: WrappedSummary;
      unit: Unit;
    };

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 2
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';

  for (const w of words) {
    const candidate = current ? `${current} ${w}` : w;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = w;
      if (lines.length >= maxLines - 1) break;
    }
  }
  if (current) lines.push(current);
  if (lines.length > maxLines) lines.length = maxLines;
  return lines;
}

// (Removed duplicate local formatTonnage — uses shared formatCompactVolume from calculations.ts.)

export function renderShareCardToCanvas(
  canvas: HTMLCanvasElement,
  payload: ShareCardPayload,
  options: {
    format: ShareCardFormat;
    theme: ShareCardTheme;
    accentHex?: string;
  }
): void {
  const isStory = options.format === 'story';
  const width = 1080;
  const height = isStory ? 1920 : 1350;
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const isDark = options.theme === 'dark';
  const accent = options.accentHex && /^#?[0-9a-f]{6}$/i.test(options.accentHex)
    ? options.accentHex.startsWith('#')
      ? options.accentHex
      : `#${options.accentHex}`
    : '#5B84B1';

  const bg = isDark ? '#0E1217' : '#F4F6F9';
  const surface = isDark ? '#161C24' : '#FFFFFF';
  const border = isDark ? 'rgba(255,255,255,0.1)' : 'rgba(15,23,42,0.1)';
  const text = isDark ? '#F3F6FA' : '#111827';
  const muted = isDark ? '#98A4B3' : '#5B6472';
  const green = '#6B7F4E';
  // Festive champagne-gold theme applies only to Year Wrapped posters during Dec/Jan season.
  const isFestive =
    payload.kind === 'wrapped' &&
    isFestiveWrapped(payload.wrapped.scope, Number(payload.wrapped.periodKey.slice(0, 4)));
  const gold = isDark ? '#E6C67A' : '#B88B36';
  const highlightAccent = isFestive ? gold : accent;

  // Background gradient
  const grad = ctx.createLinearGradient(0, 0, width, height);
  if (isDark) {
    grad.addColorStop(0, '#0C1015');
    grad.addColorStop(0.55, bg);
    grad.addColorStop(1, '#121922');
  } else {
    grad.addColorStop(0, '#FFFFFF');
    grad.addColorStop(0.5, bg);
    grad.addColorStop(1, '#E8EEF5');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Subtle top accent glow (warm champagne-gold on festive New Year Wrapped posters)
  const glow = ctx.createRadialGradient(width * 0.85, height * 0.08, 40, width * 0.85, height * 0.08, 620);
  glow.addColorStop(0, `${highlightAccent}${isDark ? '33' : '22'}`);
  glow.addColorStop(1, `${highlightAccent}00`);
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  // Subtle decorative New Year starburst dots outside the card frame on festive Year posters
  if (isFestive) {
    const sparks: Array<[number, number, number]> = [
      [110, 120, 4], [190, 92, 2.5], [960, 130, 3.5], [910, 74, 2.5],
      [120, height - 110, 3], [950, height - 120, 4], [880, height - 86, 2.5],
    ];
    for (const [sx, sy, sr] of sparks) {
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fillStyle = `${gold}${isDark ? '88' : '77'}`;
      ctx.fill();
    }
  }

  const pad = 80;
  const cardTop = isStory ? 180 : 88;
  const cardBottom = height - (isStory ? 180 : 88);
  const cardH = cardBottom - cardTop;

  // Outer card
  roundRect(ctx, pad, cardTop, width - pad * 2, cardH, 44);
  ctx.fillStyle = surface;
  ctx.fill();
  ctx.lineWidth = isFestive ? 2.5 : 2;
  ctx.strokeStyle = isFestive ? `${gold}${isDark ? '66' : '55'}` : border;
  ctx.stroke();

  const innerX = pad + 68;
  const innerW = width - (pad + 68) * 2;
  let y = cardTop + 80;

  // Brand Eyebrow
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = highlightAccent;
  ctx.font = '800 30px system-ui, -apple-system, sans-serif';
  ctx.fillText('WINTERARC', innerX, y);

  ctx.textAlign = 'right';
  ctx.fillStyle = isFestive ? gold : muted;
  ctx.font = '700 28px system-ui, -apple-system, sans-serif';
  const badgeLabel =
    payload.kind === 'workout'
      ? 'SESSION RECAP'
      : payload.kind === 'pr'
      ? 'PERSONAL RECORD'
      : isFestive
      ? 'NEW YEAR WRAPPED'
      : payload.wrapped.scope === 'year'
      ? 'YEARLY WRAPPED'
      : 'MONTHLY WRAPPED';
  ctx.fillText(badgeLabel, innerX + innerW, y);
  ctx.textAlign = 'left';

  y += 38;
  // Accent divider
  ctx.fillStyle = border;
  ctx.fillRect(innerX, y, innerW, 2);
  y += 66;

  const drawStatBox = (
    bx: number,
    by: number,
    bw: number,
    bh: number,
    label: string,
    value: string,
    valueColor = text
  ) => {
    roundRect(ctx, bx, by, bw, bh, 26);
    ctx.fillStyle = isDark ? 'rgba(255,255,255,0.04)' : '#F6F8FB';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = border;
    ctx.stroke();

    ctx.fillStyle = muted;
    ctx.font = '600 22px system-ui, -apple-system, sans-serif';
    ctx.fillText(label.toUpperCase(), bx + 28, by + 48);

    ctx.fillStyle = valueColor;
    ctx.font = '700 48px system-ui, -apple-system, sans-serif';
    ctx.fillText(value, bx + 28, by + 112);
  };

  if (payload.kind === 'workout') {
    const { summary, durationLabel, prCount = 0, hideWeights = false } = payload;

    ctx.fillStyle = text;
    ctx.font = '800 66px system-ui, -apple-system, sans-serif';
    const titleLines = wrapText(ctx, summary.title, innerW, 2);
    for (const line of titleLines) {
      ctx.fillText(line, innerX, y);
      y += 76;
    }

    ctx.fillStyle = muted;
    ctx.font = '500 30px system-ui, -apple-system, sans-serif';
    ctx.fillText(summary.formattedDate, innerX, y + 6);
    y += 72;

    const gap = 22;
    const cols = 3;
    const boxW = (innerW - gap * (cols - 1)) / cols;
    const boxH = 148;
    drawStatBox(innerX, y, boxW, boxH, 'Sets', String(summary.totalSets));
    drawStatBox(
      innerX + boxW + gap,
      y,
      boxW,
      boxH,
      hideWeights ? 'Exercises' : 'Volume',
      hideWeights ? String(summary.exerciseCount) : formatCompactVolume(summary.totalVolumeKg, summary.unit)
    );
    drawStatBox(
      innerX + (boxW + gap) * 2,
      y,
      boxW,
      boxH,
      durationLabel ? 'Duration' : 'PRs Hit',
      durationLabel || String(prCount),
      prCount > 0 && !durationLabel ? green : text
    );
    y += boxH + 54;

    if (prCount > 0 && durationLabel) {
      roundRect(ctx, innerX, y - 24, 240, 50, 25);
      ctx.fillStyle = `${green}26`;
      ctx.fill();
      ctx.fillStyle = green;
      ctx.font = '700 24px system-ui, -apple-system, sans-serif';
      ctx.fillText(`${prCount} ${prCount === 1 ? 'PR BROKEN' : 'PRS BROKEN'}`, innerX + 26, y + 9);
      y += 58;
    }

    ctx.fillStyle = muted;
    ctx.font = '600 22px system-ui, -apple-system, sans-serif';
    ctx.fillText('EXERCISES', innerX, y);
    y += 28;

    const exercises = summary.sessions.flatMap((s) => s.exercises);
    const maxItems = isStory ? 12 : 7;
    const shown = exercises.slice(0, maxItems);

    for (const ex of shown) {
      if (y > cardBottom - 160) break;
      const rightText = hideWeights
        ? `${ex.loggedSetCount} ${ex.loggedSetCount === 1 ? 'set' : 'sets'}`
        : ex.volumeKg > 0
        ? formatCompactVolume(ex.volumeKg, summary.unit)
        : `${ex.loggedSetCount} ${ex.loggedSetCount === 1 ? 'set' : 'sets'}`;

      ctx.fillStyle = text;
      ctx.font = '600 30px system-ui, -apple-system, sans-serif';
      const maxNameW = innerW - 190;
      let name = ex.name;
      while (name.length > 8 && ctx.measureText(name).width > maxNameW) {
        name = `${name.slice(0, -2)}…`;
      }
      ctx.fillText(name, innerX, y + 36);

      ctx.textAlign = 'right';
      ctx.fillStyle = muted;
      ctx.font = '600 26px system-ui, -apple-system, sans-serif';
      ctx.fillText(rightText, innerX + innerW, y + 36);
      ctx.textAlign = 'left';

      ctx.fillStyle = border;
      ctx.fillRect(innerX, y + 58, innerW, 1.5);
      y += 74;
    }

    if (exercises.length > shown.length) {
      ctx.fillStyle = muted;
      ctx.font = '500 26px system-ui, -apple-system, sans-serif';
      ctx.fillText(`+ ${exercises.length - shown.length} more exercises`, innerX, y + 30);
    }
  } else if (payload.kind === 'pr') {
    const { exerciseName, category, valueLabel, previousLabel, deltaLabel, dateLabel, hideWeights } = payload;

    y += isStory ? 180 : 60;
    ctx.fillStyle = accent;
    ctx.font = '700 28px system-ui, -apple-system, sans-serif';
    ctx.fillText(category.toUpperCase(), innerX, y);
    y += 66;

    ctx.fillStyle = text;
    ctx.font = '800 72px system-ui, -apple-system, sans-serif';
    for (const line of wrapText(ctx, exerciseName, innerW, 3)) {
      ctx.fillText(line, innerX, y);
      y += 84;
    }

    y += 42;
    roundRect(ctx, innerX, y, innerW, 250, 32);
    ctx.fillStyle = isDark ? 'rgba(255,255,255,0.04)' : '#F6F8FB';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = `${green}55`;
    ctx.stroke();

    ctx.fillStyle = green;
    ctx.font = '700 26px system-ui, -apple-system, sans-serif';
    ctx.fillText('NEW PERSONAL BEST', innerX + 42, y + 62);

    ctx.fillStyle = text;
    ctx.font = '800 78px system-ui, -apple-system, sans-serif';
    ctx.fillText(hideWeights ? 'New Milestone' : valueLabel, innerX + 42, y + 162);

    ctx.fillStyle = green;
    ctx.font = '700 32px system-ui, -apple-system, sans-serif';
    ctx.fillText(deltaLabel, innerX + 42, y + 218);

    y += 300;
    if (previousLabel && !hideWeights) {
      ctx.fillStyle = muted;
      ctx.font = '500 30px system-ui, -apple-system, sans-serif';
      ctx.fillText(`Previous best: ${previousLabel}`, innerX, y);
      y += 48;
    }
    ctx.fillStyle = muted;
    ctx.font = '500 28px system-ui, -apple-system, sans-serif';
    ctx.fillText(dateLabel, innerX, y);
  } else {
    const { wrapped, unit } = payload;
    const isYear = wrapped.scope === 'year';

    // Period title
    ctx.fillStyle = text;
    ctx.font = '800 62px system-ui, -apple-system, sans-serif';
    ctx.fillText(isYear ? wrapped.periodKey : wrapped.title, innerX, y);
    // Removed cliché tagline ("A year of showing up" / "Monthly training recap"); header already names the period.
    y += isStory ? 84 : 52;

    // Hero training days readout
    const heroNum = String(wrapped.workoutsCount);
    ctx.fillStyle = text;
    ctx.font = isStory ? '800 184px system-ui, -apple-system, sans-serif' : '800 156px system-ui, -apple-system, sans-serif';
    ctx.fillText(heroNum, innerX - 6, y + (isStory ? 128 : 108));
    const numW = ctx.measureText(heroNum).width;

    ctx.fillStyle = highlightAccent;
    ctx.font = '800 26px system-ui, -apple-system, sans-serif';
    ctx.fillText(
      wrapped.workoutsCount === 1 ? 'TRAINING DAY' : 'TRAINING DAYS',
      innerX + numW + 24,
      y + (isStory ? 82 : 64)
    );
    ctx.fillStyle = muted;
    ctx.font = '500 24px system-ui, -apple-system, sans-serif';
    // Leap-year and year-to-date aware subtitle matching WrappedModal.
    const sessionSub =
      wrapped.sessionsCount > wrapped.workoutsCount
        ? `${wrapped.sessionsCount} total sessions`
        : formatWrappedPeriodSubtitle(wrapped);
    ctx.fillText(sessionSub, innerX + numW + 24, y + (isStory ? 122 : 102));

    y += isStory ? 164 : 136;
    // Accent underline strip
    ctx.fillStyle = highlightAccent;
    ctx.fillRect(innerX, y, 108, 6);
    ctx.fillStyle = border;
    ctx.fillRect(innerX + 108, y + 2, innerW - 108, 2);
    y += isStory ? 64 : 40;

    // 12-month activity rhythm on Yearly Wrapped
    if (isYear && Array.isArray(wrapped.monthlyCounts) && wrapped.monthlyCounts.length === 12) {
      const monthLetters = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
      const maxCount = Math.max(1, ...wrapped.monthlyCounts);
      const chartH = isStory ? 176 : 100;
      const barGap = 14;
      const barW = (innerW - barGap * 11) / 12;

      ctx.fillStyle = muted;
      ctx.font = '700 20px system-ui, -apple-system, sans-serif';
      ctx.fillText('MONTHLY RHYTHM', innerX, y);
      y += 22;

      wrapped.monthlyCounts.forEach((count, i) => {
        const bx = innerX + i * (barW + barGap);
        roundRect(ctx, bx, y, barW, chartH, 9);
        ctx.fillStyle = isDark ? 'rgba(255,255,255,0.045)' : 'rgba(15,23,42,0.05)';
        ctx.fill();

        if (count > 0) {
          const fillH = Math.max(18, Math.round((count / maxCount) * chartH));
          const by = y + chartH - fillH;
          roundRect(ctx, bx, by, barW, fillH, 9);
          ctx.fillStyle = count === maxCount ? highlightAccent : `${accent}${isDark ? 'A8' : 'BB'}`;
          ctx.fill();
        }

        ctx.textAlign = 'center';
        ctx.fillStyle = count > 0 ? text : muted;
        ctx.font = '600 19px system-ui, -apple-system, sans-serif';
        ctx.fillText(monthLetters[i], bx + barW / 2, y + chartH + 26);
      });
      ctx.textAlign = 'left';
      y += chartH + (isStory ? 80 : 54);
    }

    // Crisp hairline 4-column stat strip (exact full Indian-grouped digits on Wrapped volume)
    const wrappedVolLabel = formatWrappedVolume(wrapped.totalVolumeKg, unit);
    const statItems = [
      { label: 'SESSIONS', value: String(wrapped.sessionsCount), color: text },
      { label: 'SETS', value: String(wrapped.totalSets), color: text },
      { label: 'VOLUME', value: wrappedVolLabel, color: text },
      { label: 'PRS HIT', value: String(wrapped.prsBroken), color: wrapped.prsBroken > 0 ? green : text },
    ];
    const colRatios = [0.8, 0.66, 1.9, 0.64];
    const ratioTotal = colRatios.reduce((a, b) => a + b, 0);
    ctx.fillStyle = border;
    ctx.fillRect(innerX, y, innerW, 2);
    let sx = innerX;
    statItems.forEach((item, idx) => {
      const colW = (innerW * colRatios[idx]) / ratioTotal;
      if (idx > 0) {
        ctx.fillStyle = border;
        ctx.fillRect(sx, y + 18, 1.5, 84);
      }
      const padLeft = idx === 0 ? 0 : 20;
      ctx.fillStyle = muted;
      ctx.font = '700 19px system-ui, -apple-system, sans-serif';
      ctx.fillText(item.label, sx + padLeft, y + 44);
      ctx.fillStyle = item.color;
      ctx.font =
        idx === 2 && item.value.length > 11
          ? '800 28px system-ui, -apple-system, sans-serif'
          : idx === 2 && item.value.length > 9
          ? '800 31px system-ui, -apple-system, sans-serif'
          : '800 36px system-ui, -apple-system, sans-serif';
      ctx.fillText(item.value, sx + padLeft, y + 92);
      sx += colW;
    });
    ctx.fillStyle = border;
    ctx.fillRect(innerX, y + 118, innerW, 2);
    y += isStory ? 170 : 148;

    // Streak & Top Muscles editorial duo
    const halfGap = 40;
    const halfW = (innerW - halfGap) / 2;

    // Left: Best streak
    ctx.fillStyle = muted;
    ctx.font = '700 19px system-ui, -apple-system, sans-serif';
    ctx.fillText('BEST STREAK', innerX, y);
    ctx.fillStyle = text;
    ctx.font = '800 54px system-ui, -apple-system, sans-serif';
    ctx.fillText(`${wrapped.longestStreak}d`, innerX, y + 62);
    if (wrapped.cardioMinutes > 0) {
      ctx.fillStyle = muted;
      ctx.font = '500 22px system-ui, -apple-system, sans-serif';
      ctx.fillText(`+ ${wrapped.cardioMinutes} min cardio`, innerX, y + 102);
    }

    // Right: Top muscle group with subtle proportion bars
    const rx = innerX + halfW + halfGap;
    ctx.fillStyle = muted;
    ctx.font = '700 19px system-ui, -apple-system, sans-serif';
    ctx.fillText('MOST TRAINED', rx, y);
    const muscles = wrapped.topMuscles?.length
      ? wrapped.topMuscles
      : wrapped.topMuscleGroup
      ? [{ category: wrapped.topMuscleGroup, sets: wrapped.topMuscleSets }]
      : [];

    if (muscles.length === 0) {
      ctx.fillStyle = muted;
      ctx.font = '700 40px system-ui, -apple-system, sans-serif';
      ctx.fillText('—', rx, y + 58);
    } else {
      const topSetMax = Math.max(1, muscles[0].sets);
      let my = y + 34;
      muscles.slice(0, 3).forEach((m, i) => {
        ctx.fillStyle = i === 0 ? text : muted;
        ctx.font = i === 0 ? '700 24px system-ui, -apple-system, sans-serif' : '600 21px system-ui, -apple-system, sans-serif';
        ctx.fillText(m.category, rx, my);
        ctx.textAlign = 'right';
        ctx.fillStyle = muted;
        ctx.font = '600 21px system-ui, -apple-system, sans-serif';
        ctx.fillText(`${m.sets} ${m.sets === 1 ? 'set' : 'sets'}`, rx + halfW, my);
        ctx.textAlign = 'left';

        const barY = my + 9;
        roundRect(ctx, rx, barY, halfW, 7, 4);
        ctx.fillStyle = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.08)';
        ctx.fill();
        roundRect(ctx, rx, barY, Math.max(12, (m.sets / topSetMax) * halfW), 7, 4);
        ctx.fillStyle = i === 0 ? highlightAccent : `${accent}${isDark ? '75' : '80'}`;
        ctx.fill();
        my += 40;
      });
    }

    y += isStory ? 182 : 146;

    // Strength growth (Start -> Best per muscle) on Story and Post posters whenever space permits
    const growthItems = Array.isArray(wrapped.muscleGrowth)
      ? wrapped.muscleGrowth.slice(0, isStory ? 4 : 2)
      : [];
    if (growthItems.length > 0 && y + 110 + growthItems.length * 46 < cardBottom - 180) {
      ctx.fillStyle = muted;
      ctx.font = '700 19px system-ui, -apple-system, sans-serif';
      ctx.fillText('STRENGTH GROWTH', innerX, y);
      y += 28;
      for (const g of growthItems) {
        ctx.fillStyle = highlightAccent;
        ctx.font = '700 18px system-ui, -apple-system, sans-serif';
        ctx.fillText(g.category.toUpperCase(), innerX, y + 18);

        ctx.fillStyle = text;
        ctx.font = '600 22px system-ui, -apple-system, sans-serif';
        const labelX = innerX + 132;
        let exName = g.exerciseName;
        const maxExW = innerW - 132 - 280;
        while (exName.length > 8 && ctx.measureText(exName).width > maxExW) {
          exName = `${exName.slice(0, -2)}…`;
        }
        ctx.fillText(exName, labelX, y + 18);

        ctx.textAlign = 'right';
        ctx.fillStyle = text;
        ctx.font = '600 20px system-ui, -apple-system, sans-serif';
        const startText = g.startMonthLabel ? `${g.startLabel} (${g.startMonthLabel})` : g.startLabel;
        ctx.fillText(`${startText} → ${g.bestLabel}`, innerX + innerW - 92, y + 18);
        ctx.fillStyle = green;
        ctx.font = '700 19px system-ui, -apple-system, sans-serif';
        ctx.fillText(g.deltaLabel, innerX + innerW, y + 18);
        ctx.textAlign = 'left';

        ctx.fillStyle = border;
        ctx.fillRect(innerX, y + 32, innerW, 1);
        y += 46;
      }
      y += 22;
    }

    // Refined Best PRs / PR highlight callout with left accent bar
    const prList =
      Array.isArray(wrapped.topPRs) && wrapped.topPRs.length > 0
        ? wrapped.topPRs.slice(0, isStory ? 3 : 2)
        : wrapped.biggestPR
        ? [wrapped.biggestPR]
        : [];
    const prH = prList.length > 1 ? 66 + prList.length * 40 : 108;
    if (prList.length > 0 && y + prH < cardBottom - 92) {
      roundRect(ctx, innerX, y, innerW, prH, 20);
      ctx.fillStyle = isDark ? 'rgba(255,255,255,0.035)' : '#F6F8FB';
      ctx.fill();
      roundRect(ctx, innerX, y + 18, 7, prH - 36, 4);
      ctx.fillStyle = green;
      ctx.fill();

      ctx.fillStyle = green;
      ctx.font = '700 19px system-ui, -apple-system, sans-serif';
      ctx.fillText(prList.length > 1 ? 'BEST PRS' : 'LATEST PR HIGHLIGHT', innerX + 34, y + 40);

      prList.forEach((pr, idx) => {
        const py = y + 80 + idx * 40;
        ctx.fillStyle = text;
        ctx.font = prList.length > 1 ? '700 25px system-ui, -apple-system, sans-serif' : '700 30px system-ui, -apple-system, sans-serif';
        let prName = pr.exerciseName;
        const maxPrW = innerW - 260;
        while (prName.length > 10 && ctx.measureText(prName).width > maxPrW) {
          prName = `${prName.slice(0, -2)}…`;
        }
        ctx.fillText(prName, innerX + 34, py);

        ctx.textAlign = 'right';
        ctx.fillStyle = green;
        ctx.font = '700 23px system-ui, -apple-system, sans-serif';
        ctx.fillText(pr.valueLabel, innerX + innerW - 28, py);
        ctx.textAlign = 'left';
      });
    }
  }

  // Footer
  const footerY = cardBottom - 68;
  ctx.fillStyle = muted;
  ctx.font = '600 26px system-ui, -apple-system, sans-serif';
  ctx.fillText('Logged with WinterArc', innerX, footerY);
  if (payload.kind === 'wrapped') {
    ctx.textAlign = 'right';
    ctx.fillStyle = muted;
    ctx.font = '600 24px system-ui, -apple-system, sans-serif';
    ctx.fillText(payload.wrapped.periodKey, innerX + innerW, footerY);
    ctx.textAlign = 'left';
  }
}

export async function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => {
    try {
      canvas.toBlob((blob) => resolve(blob), 'image/png');
    } catch {
      resolve(null);
    }
  });
}
