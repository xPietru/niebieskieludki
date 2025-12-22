export enum GameState {
  MENU = 'MENU',
  PLAYING = 'PLAYING',
  GAME_OVER = 'GAME_OVER',
  LEVEL_COMPLETE = 'LEVEL_COMPLETE',
  SHOP = 'SHOP',
}

export enum GateType {
  ADD = 'ADD',
  SUB = 'SUB',
  MUL = 'MUL',
  DIV = 'DIV',
  LOCKED = 'LOCKED', // New type: Needs to be shot to open
}

export interface Gate {
  id: string;
  type: GateType;
  value: number; // For LOCKED, this is the reward value
  hp?: number; // For LOCKED, this is hits required
  maxHp?: number;
  x: number;
  y: number;
  width: number;
  height: number;
  passed: boolean;
}

export interface EnemyGroup {
  id: string;
  count: number;
  maxCount: number; // For health bar
  x: number;
  y: number;
  width: number;
  radius: number;
  active: boolean;
}

export interface Bullet {
  id: string;
  x: number;
  y: number;
  vx: number; // New: allow slight spread if needed, mainly 0
  vy: number; // New: speed
}

export interface Particle {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
}

export interface PlayerState {
  x: number; // Horizontal position (-1 to 1 normalized, or absolute game units)
  y: number; // Vertical progress
  count: number; // The crowd number
}

export interface Upgrades {
  startingUnits: number; // Level of upgrade
  gateBonus: number; // Level of upgrade
  coinMultiplier: number; // Level of upgrade
  fireRate: number; // Level of upgrade
}

export interface SaveData {
  coins: number;
  level: number;
  upgrades: Upgrades;
}

export const STORAGE_KEY = 'crowd_runner_save_v1';