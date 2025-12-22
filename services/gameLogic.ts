import { EnemyGroup, Gate, GateType, SaveData, Upgrades, STORAGE_KEY } from '../types';
import { GAME_WIDTH, LANE_WIDTH, LEVEL_LENGTH_BASE, LEVEL_LENGTH_INC } from '../constants';

export const loadGame = (): SaveData => {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const data = JSON.parse(saved);
      if (!data.upgrades.fireRate) data.upgrades.fireRate = 1;
      return data;
    }
  } catch (e) {
    console.error("Failed to load save", e);
  }
  return {
    coins: 0,
    level: 1,
    upgrades: {
      startingUnits: 1,
      gateBonus: 1,
      coinMultiplier: 1,
      fireRate: 1,
    },
  };
};

export const saveGame = (data: SaveData) => {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
};

export const calculateUpgradeCost = (currentLevel: number) => {
  // Slightly flatter curve early on so you can buy first upgrades after 1-2 runs
  return Math.floor(80 * Math.pow(1.4, currentLevel - 1));
};

export const getStartingUnits = (level: number) => {
  // Start with more units to survive early mistakes
  return 40 + (level - 1) * 5; 
};

export const getGateBonusMultiplier = (level: number) => {
  return 1 + (level - 1) * 0.1;
};

export const getCoinMultiplier = (level: number) => {
  return 1 + (level - 1) * 0.2;
};

export const getFireRateCooldown = (level: number) => {
  // Faster firing cap
  return Math.max(4, 12 - (level - 1));
};

// Procedural Generation
export const generateLevel = (levelIndex: number) => {
  const gates: Gate[] = [];
  const enemies: EnemyGroup[] = [];
  const length = 7000 + (levelIndex - 1) * 1500; // Slightly shorter levels early on
  
  let currentY = 800; 

  while (currentY < length) {
    const segmentType = Math.random();
    
    // 40% Chance for Gates (More gates = more recovery)
    if (segmentType < 0.40) {
      const isPair = Math.random() > 0.3;
      const y = currentY;
      const height = 40;
      
      const isLocked = Math.random() < 0.15;

      if (isLocked) {
         const hp = 20 + levelIndex * 10;
         const reward = 40 + levelIndex * 15;
         gates.push({
            id: `gate-${y}-locked`,
            type: GateType.LOCKED,
            value: reward,
            hp: hp,
            maxHp: hp,
            x: 0,
            y: y,
            width: 140,
            height: 120,
            passed: false
         });
      } else if (isPair) {
        const val1 = generateGateValue(levelIndex);
        const val2 = generateGateValue(levelIndex);
        
        gates.push({
          id: `gate-${y}-1`,
          type: val1.type,
          value: val1.value,
          x: -LANE_WIDTH / 4,
          y: -y, 
          width: LANE_WIDTH / 2 - 10,
          height,
          passed: false,
        });
        gates[gates.length-1].y = y;

        gates.push({
          id: `gate-${y}-2`,
          type: val2.type,
          value: val2.value,
          x: LANE_WIDTH / 4,
          y: y,
          width: LANE_WIDTH / 2 - 10,
          height,
          passed: false,
        });
      } else {
        const val = generateGateValue(levelIndex, true); 
        gates.push({
            id: `gate-${y}-single`,
            type: val.type,
            value: val.value,
            x: 0,
            y: y,
            width: LANE_WIDTH - 20,
            height,
            passed: false,
        });
      }
      currentY += 400; 
    } 
    // 60% Chance for Enemies
    else if (segmentType < 1.0) {
      const isHorde = Math.random() > 0.5;
      // REDUCED ENEMY COUNT FOR LEVEL 1
      // Level 1: ~10 enemies. Level 10: ~60 enemies.
      const baseCount = 8 + (levelIndex * 4);
      const enemyCount = Math.floor(baseCount + Math.random() * baseCount); 
      
      if (isHorde) {
          const width = 200 + Math.random() * 100;
          enemies.push({
              id: `enemy-${currentY}`,
              count: enemyCount,
              maxCount: enemyCount,
              x: (Math.random() - 0.5) * (LANE_WIDTH - width),
              y: currentY,
              width: width,
              radius: width / 2.5,
              active: true
          });
      } else {
           const count = Math.ceil(enemyCount / 2);
           enemies.push({
            id: `enemy-${currentY}-1`,
            count: count,
            maxCount: count,
            x: -LANE_WIDTH / 3,
            y: currentY,
            width: 120,
            radius: 55,
            active: true
           });
           enemies.push({
            id: `enemy-${currentY}-2`,
            count: count,
            maxCount: count,
            x: LANE_WIDTH / 3,
            y: currentY,
            width: 120,
            radius: 55,
            active: true
           });
      }
      currentY += 450;
    } else {
        currentY += 200;
    }
  }

  // Final Boss - REBALANCED
  // Level 1: 150 + 50 = 200 HP. (Beatable with ~80 units + shooting)
  const bossHP = 150 + (levelIndex * 80);
  enemies.push({
      id: 'boss',
      count: bossHP,
      maxCount: bossHP,
      x: 0,
      y: length + 400,
      width: 400, 
      radius: 180,
      active: true
  });

  return { gates, enemies, length: length + 600 };
};

const generateGateValue = (level: number, forceGood = false): { type: GateType, value: number } => {
    const isGood = forceGood || Math.random() > 0.4; 
    
    if (isGood) {
        const isMul = Math.random() > 0.65; 
        if (isMul) {
            const maxMul = level > 5 ? 4 : 3;
            return { type: GateType.MUL, value: 2 + Math.floor(Math.random() * (maxMul - 1)) }; 
        } else {
            // Generous addition
            return { type: GateType.ADD, value: 15 + Math.floor(Math.random() * 20 * Math.sqrt(level)) }; 
        }
    } else {
        const isDiv = Math.random() > 0.75;
        if (isDiv) {
            return { type: GateType.DIV, value: 2 }; 
        } else {
            return { type: GateType.SUB, value: 10 + Math.floor(Math.random() * 10 * level) }; 
        }
    }
};

export const applyGateMath = (current: number, type: GateType, value: number, upgradeBonusPercent: number): number => {
    let result = current;
    const bonusMultiplier = 1 + (upgradeBonusPercent / 100); 

    switch (type) {
        case GateType.ADD:
            result += Math.floor(value * bonusMultiplier);
            break;
        case GateType.MUL:
            result *= value;
            break;
        case GateType.SUB:
            result -= value;
            break;
        case GateType.DIV:
            result = Math.floor(result / value);
            break;
        case GateType.LOCKED:
            break;
    }
    return Math.floor(result);
};