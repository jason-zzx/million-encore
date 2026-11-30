export type HpStage = 'critical' | 'warn' | 'healthy';

/**
 * Computes 3-tier HP stage:
 * - 0% ~ 20%: critical (red)
 * - 20% ~ 50%: warn (earthy yellow)
 * - > 50%: healthy (green / normal)
 */
export function getHpStage(hp: number, maxHp: number): HpStage {
  const ratio = maxHp > 0 ? Math.max(0, hp) / maxHp : 0;
  if (hp <= 0 || ratio <= 0.2) return 'critical';
  if (ratio <= 0.5) return 'warn';
  return 'healthy';
}

export function getHpBarColor(hp: number, maxHp: number): string {
  const stage = getHpStage(hp, maxHp);
  if (stage === 'critical') return '#ef4444';
  if (stage === 'warn') return '#d49b27';
  return '#3be898';
}

export function getCanvasHpTextColor(hp: number, maxHp: number, ko?: boolean): string {
  if (ko || getHpStage(hp, maxHp) === 'critical') return '#ff5c77';
  if (getHpStage(hp, maxHp) === 'warn') return '#e5a93b';
  return '#f8faff';
}

export function getHpTextClass(hp: number, maxHp: number): string {
  const stage = getHpStage(hp, maxHp);
  if (stage === 'critical') return 'hp-text-critical';
  if (stage === 'warn') return 'hp-text-warn';
  return 'hp-text-healthy';
}
