export const GAME_WIDTH = 500; // Virtual width for logic
export const GAME_SPEED = 3.0; // Fast, but manageable (was 3.5)
export const LANE_WIDTH = 450;
export const PLAYER_Y_OFFSET = 600; // Player is fixed at this Y on screen (conceptually)
export const SHOOT_RANGE = 800; // Long range to see boss early
export const SHOOT_COOLDOWN = 10; // Faster base fire rate
export const BULLET_SPEED = 22; // Very fast bullets

export const UPGRADE_COST_BASE = 100;
export const UPGRADE_COST_SCALE = 1.5;

// Cyber-Void Palette
export const COLORS = {
  PLAYER: '#06b6d4', // cyan-500
  PLAYER_DARK: '#0891b2', // cyan-600
  PLAYER_NEGATIVE: '#94a3b8', // slate-400
  
  ENEMY: '#f43f5e', // rose-500
  ENEMY_DARK: '#be123c', // rose-700
  
  GATE_GOOD_BG: 'rgba(6, 182, 212, 0.15)', // Cyan tint
  GATE_GOOD_BORDER: '#22d3ee', // Bright Cyan
  
  GATE_BAD_BG: 'rgba(244, 63, 94, 0.15)', // Red tint
  GATE_BAD_BORDER: '#fb7185', // Bright Red
  
  GATE_LOCKED_BG: '#334155', // Slate
  GATE_LOCKED_BORDER: '#94a3b8',
  
  TEXT: '#ffffff',
  BG: '#020617', // almost black blue
  TRACK: '#0f172a', // slate-900
  GRID: 'rgba(56, 189, 248, 0.15)', // Light blue grid
  
  BULLET: '#facc15', // yellow-400
  GOLD: '#fbbf24',
};

export const LEVEL_LENGTH_BASE = 4000;
export const LEVEL_LENGTH_INC = 1500;