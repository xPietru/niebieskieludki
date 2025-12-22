import React, { useEffect, useRef, useState, useCallback } from 'react';
import { 
  GameState, Gate, EnemyGroup, Bullet, PlayerState, Particle, GateType, 
  SaveData
} from '../types';
import {
  GAME_SPEED, LANE_WIDTH, GAME_WIDTH, SHOOT_RANGE, 
  BULLET_SPEED, COLORS 
} from '../constants';
import { generateLevel, applyGateMath, getGateBonusMultiplier, getFireRateCooldown, getStartingUnits } from '../services/gameLogic';

interface GameCanvasProps {
  gameState: GameState;
  setGameState: (s: GameState) => void;
  saveData: SaveData;
  onCoinCollect: (amount: number) => void;
  onLevelComplete: (success: boolean) => void;
}

// Render Object Types for optimized render loop
type RenderObject = 
  | { type: 'BEAN'; z: number; x: number; y: number; color: string; darkColor: string; isEnemy: boolean; scaleMult: number; label?: string }
  | { type: 'BOSS'; z: number; x: number; y: number; hp: number; maxHp: number; radius: number }
  | { type: 'GATE'; z: number; gate: Gate }
  | { type: 'BULLET'; z: number; x: number; y: number }
  | { type: 'PARTICLE'; z: number; x: number; y: number; color: string; life: number }
  | { type: 'MONOLITH'; z: number; x: number; y: number; height: number }
  | { type: 'FINISH'; z: number; y: number }
  | { type: 'TEXT_FLOATING'; z: number; x: number; y: number; text: string; color: string };

const pseudoRandom = (seed: number) => {
    let t = seed += 0x6D2B79F5;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
}

const GameCanvas: React.FC<GameCanvasProps> = ({ 
  gameState, setGameState, saveData, onCoinCollect, onLevelComplete 
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const requestRef = useRef<number>(0);
  
  const player = useRef<PlayerState>({ x: 0, y: 0, count: 1 });
  const targetX = useRef<number>(0);
  const gates = useRef<Gate[]>([]);
  const enemies = useRef<EnemyGroup[]>([]);
  const bullets = useRef<Bullet[]>([]);
  const particles = useRef<Particle[]>([]);
  const levelLength = useRef<number>(1000);
  
  const shootTimer = useRef<number>(0);
  const coinsCollected = useRef<number>(0);
  const crowdUnits = useRef<{x: number, y: number, vx: number, vy: number, offset: number}[]>([]);
  
  const camOffsetZ = useRef<number>(600); 
  const camOffsetY = useRef<number>(1200); 

  const shake = useRef<number>(0);
  const invincibilityTimer = useRef<number>(0);
  const deathSequenceTimer = useRef<number>(0);

  const monoliths = useRef<{x: number, y: number, height: number}[]>([]);

  const frameCount = useRef<number>(0);
  const isLevelInitialized = useRef<boolean>(false);
  const isGameOverTriggered = useRef<boolean>(false);

  const renderList = useRef<RenderObject[]>([]);

  const initLevel = useCallback(() => {
    const levelData = generateLevel(saveData.level);
    gates.current = levelData.gates;
    enemies.current = levelData.enemies;
    levelLength.current = levelData.length;
    
    const startCount = getStartingUnits(saveData.upgrades.startingUnits);
    
    player.current = { x: 0, y: 0, count: startCount };
    targetX.current = 0;
    bullets.current = [];
    particles.current = [];
    coinsCollected.current = 0;
    frameCount.current = 0;
    shake.current = 0;
    invincibilityTimer.current = 0;
    deathSequenceTimer.current = 0;
    isGameOverTriggered.current = false;
    
    monoliths.current = [];
    for(let y = 0; y < levelData.length + 2000; y+= 800) {
        monoliths.current.push({ x: -LANE_WIDTH * 1.5, y: y + Math.random()*400, height: 200 + Math.random()*300 });
        monoliths.current.push({ x: LANE_WIDTH * 1.5, y: y + Math.random()*400, height: 200 + Math.random()*300 });
    }
    
    updateCrowdVisuals(startCount);
    isLevelInitialized.current = true;
    
  }, [saveData]);

  const updateCrowdVisuals = (count: number) => {
    const currentLen = crowdUnits.current.length;
    const targetLen = Math.min(Math.max(count, 0), 600); 
    
    if (currentLen < targetLen) {
      for (let i = currentLen; i < targetLen; i++) {
        const angle = Math.random() * Math.PI * 2;
        const dist = Math.random() * 20;
        crowdUnits.current.push({
          x: Math.cos(angle) * dist,
          y: Math.sin(angle) * dist,
          vx: 0,
          vy: 0,
          offset: Math.random() * Math.PI * 2 
        });
      }
    } else if (currentLen > targetLen) {
      crowdUnits.current.splice(targetLen);
    }
  };

  useEffect(() => {
    if (!isLevelInitialized.current) {
        initLevel();
    }
  }, [initLevel]);

  useEffect(() => {
    if (gameState === GameState.PLAYING && player.current.y > 100) {
        initLevel();
    }
  }, [gameState, initLevel]);

  const handleInput = useCallback((clientX: number) => {
    if (gameState !== GameState.PLAYING) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const normalizedX = (x / rect.width) * GAME_WIDTH - GAME_WIDTH / 2;
    targetX.current = Math.max(-LANE_WIDTH / 2, Math.min(LANE_WIDTH / 2, normalizedX));
  }, [gameState]);

  const handleTouchMove = (e: React.TouchEvent) => handleInput(e.touches[0].clientX);
  const handleMouseMove = (e: React.MouseEvent) => {
    if (e.buttons === 1) handleInput(e.clientX);
  };

  const update = useCallback(() => {
    frameCount.current++;

    if (shake.current > 0) shake.current *= 0.9;
    if (Math.abs(shake.current) < 0.5) shake.current = 0;

    if (invincibilityTimer.current > 0) invincibilityTimer.current--;

    const targetZ = gameState === GameState.MENU ? 800 : 450;
    const targetY = gameState === GameState.MENU ? 1200 : 400; 
    
    camOffsetZ.current += (targetZ - camOffsetZ.current) * 0.05;
    camOffsetY.current += (targetY - camOffsetY.current) * 0.05;

    if (gameState === GameState.MENU) {
        crowdUnits.current.forEach(unit => {
             const dist = Math.sqrt(unit.x*unit.x + unit.y*unit.y);
             if (dist > 0) {
                 const angle = Math.atan2(unit.y, unit.x) + 0.01;
                 unit.x = Math.cos(angle) * dist;
                 unit.y = Math.sin(angle) * dist;
             }
        });
        return; 
    }

    if (gameState !== GameState.PLAYING) return;

    if (deathSequenceTimer.current > 0) {
        deathSequenceTimer.current--;
        for (let i = particles.current.length - 1; i >= 0; i--) {
            const p = particles.current[i];
            p.x += p.vx;
            p.y += p.vy;
            p.life -= 0.02;
            if (p.life <= 0) particles.current.splice(i, 1);
        }
        
        if (deathSequenceTimer.current <= 0 && !isGameOverTriggered.current) {
            isGameOverTriggered.current = true;
            onLevelComplete(false);
        }
        return;
    }

    if (player.current.count <= 0) {
        deathSequenceTimer.current = 90;
        shake.current = 25;
        spawnParticles(player.current.x, player.current.y, COLORS.ENEMY, 60);
        spawnParticles(player.current.x, player.current.y, '#ffffff', 20);
        return;
    }

    player.current.y += GAME_SPEED;
    player.current.x += (targetX.current - player.current.x) * 0.35; 
    
    const count = player.current.count;
    const spreadRadius = Math.min(
        LANE_WIDTH/2 - 30, 
        30 + Math.sqrt(Math.abs(count)) * 6
    );

    crowdUnits.current.forEach(unit => {
      unit.vx -= unit.x * 0.02; 
      unit.vy -= unit.y * 0.02;
      unit.vx += (Math.random() - 0.5) * 2; 
      unit.vy += (Math.random() - 0.5) * 2;
      unit.vx *= 0.9;
      unit.vy *= 0.9;
      unit.x += unit.vx;
      unit.y += unit.vy;
      
      const dist = Math.sqrt(unit.x*unit.x + unit.y*unit.y);
      if (dist > spreadRadius) {
        unit.x = (unit.x / dist) * spreadRadius;
        unit.y = (unit.y / dist) * spreadRadius;
      }
    });
    updateCrowdVisuals(player.current.count);

    // --- SHOOTING ---
    shootTimer.current++;
    const cooldown = getFireRateCooldown(saveData.upgrades.fireRate);
    
    let shouldShoot = false;
    const range = SHOOT_RANGE;
    
    for (const e of enemies.current) {
        if (!e.active) continue;
        if (e.y > player.current.y && e.y < player.current.y + range) {
            shouldShoot = true; 
            break; 
        }
    }
    if (!shouldShoot) {
        for (const g of gates.current) {
            if (g.passed) continue;
            if (g.y > player.current.y && g.y < player.current.y + range) {
                if (g.type === GateType.LOCKED || g.type === GateType.SUB || g.type === GateType.DIV) {
                    shouldShoot = true;
                    break;
                }
            }
        }
    }

    if (player.current.count > 0 && shootTimer.current >= cooldown && shouldShoot) {
        const volleySize = Math.max(1, Math.min(Math.ceil(player.current.count / 8), 15));
        
        const activeUnits = crowdUnits.current;
        const sortedUnits = [...activeUnits].sort((a, b) => a.x - b.x); 
        
        for(let i=0; i<volleySize; i++) {
            const unitIndex = Math.floor((i / volleySize) * sortedUnits.length);
            const unit = sortedUnits[unitIndex] || {x: 0, y: 0};

            bullets.current.push({
                id: `b-${Date.now()}-${i}`,
                x: player.current.x + unit.x,
                y: player.current.y + unit.y + 10,
                vx: (Math.random() - 0.5) * 1.5,
                vy: BULLET_SPEED
            });
        }
        shootTimer.current = 0;
    }

    // --- BULLETS LOGIC ---
    for (let i = bullets.current.length - 1; i >= 0; i--) {
        const b = bullets.current[i];
        b.y += b.vy;
        b.x += b.vx;
        
        let hit = false;
        
        // 1. Enemies
        for (const e of enemies.current) {
            if (!e.active) continue;
            // Hitbox Logic
            const isBoss = e.id === 'boss';
            const hitRadius = isBoss ? e.radius : e.radius; // Boss has huge hitbox
            
            if (b.y > e.y - hitRadius && b.y < e.y + hitRadius) {
                if (b.x > e.x - hitRadius && b.x < e.x + hitRadius) {
                    e.count--;
                    hit = true;
                    spawnParticles(b.x, b.y, COLORS.ENEMY, 1);
                    if (e.count <= 0) {
                        e.active = false;
                        spawnParticles(e.x, e.y, COLORS.ENEMY, isBoss ? 50 : 8);
                        coinsCollected.current += isBoss ? 50 : 1;
                    }
                    break; 
                }
            }
        }

        // 2. Gates
        if (!hit) {
            for (const g of gates.current) {
                if (g.passed) continue;
                if (b.y > g.y && b.y < g.y + 40) { 
                     const gateLeft = g.x - g.width/2;
                     const gateRight = g.x + g.width/2;
                     if (b.x > gateLeft && b.x < gateRight) {
                         if (g.type === GateType.SUB) {
                             hit = true;
                             g.value--;
                             spawnParticles(b.x, g.y, COLORS.GATE_BAD_BORDER, 1);
                             if (g.value <= 0) {
                                 g.type = GateType.ADD;
                                 g.value = 1; 
                                 spawnParticles(g.x, g.y, COLORS.GATE_GOOD_BORDER, 10);
                             }
                         } else if (g.type === GateType.LOCKED && g.hp !== undefined) {
                             hit = true;
                             g.hp--;
                             spawnParticles(b.x, g.y, COLORS.GOLD, 1);
                             if (g.hp <= 0) {
                                 coinsCollected.current += g.value; 
                                 g.passed = true;
                                 spawnParticles(g.x, g.y, COLORS.GOLD, 20);
                             }
                         }
                         if (hit) break;
                     }
                }
            }
        }

        if (hit) {
            bullets.current.splice(i, 1);
        } else if (b.y > player.current.y + 3000) { 
            bullets.current.splice(i, 1);
        }
    }

    gates.current.forEach(gate => {
        if (!gate.passed && player.current.y > gate.y - 10) {
            const gateLeft = gate.x - gate.width/2;
            const gateRight = gate.x + gate.width/2;
            if (player.current.x + 20 > gateLeft && player.current.x - 20 < gateRight) {
                 gate.passed = true;
                 if (gate.type === GateType.LOCKED) {
                     const damage = gate.hp || 10;
                     player.current.count -= damage;
                     spawnParticles(player.current.x, player.current.y, COLORS.GATE_LOCKED_BORDER, 10);
                 } else {
                     const bonus = getGateBonusMultiplier(saveData.upgrades.gateBonus) - 1;
                     const prev = player.current.count;
                     player.current.count = applyGateMath(player.current.count, gate.type, gate.value, bonus * 100);
                     const diff = player.current.count - prev;
                     if (diff < 0) {
                         shake.current = 5;
                         spawnParticles(player.current.x, player.current.y + 100, COLORS.GATE_BAD_BORDER, 15);
                     } else {
                         spawnParticles(player.current.x, player.current.y + 100, COLORS.GATE_GOOD_BORDER, 15);
                     }
                 }
            } else if (player.current.y > gate.y + 50) {
                gate.passed = true;
            }
        }
    });

    enemies.current.forEach(enemy => {
        if (enemy.active) {
            if (enemy.y > player.current.y && enemy.y < player.current.y + 900) {
                const diffX = player.current.x - enemy.x;
                // Tracking speed
                const speed = 3.0; 
                
                if (Math.abs(diffX) > 10) {
                    if (diffX > 0) enemy.x += speed;
                    else enemy.x -= speed;
                }
            }

            const isBoss = enemy.id === 'boss';
            // Collision Player vs Enemy
            // Boss radius is larger, so we use that.
            const collisionRadius = isBoss ? enemy.radius * 0.8 : enemy.radius + 20;

            const dist = Math.sqrt((enemy.x - player.current.x)**2 + (enemy.y - player.current.y)**2);
            if (dist < collisionRadius) {
                if (invincibilityTimer.current <= 0) {
                    player.current.count -= enemy.count;
                    enemy.count = 0;
                    enemy.active = false;
                    spawnParticles(player.current.x, player.current.y + 50, COLORS.PLAYER_NEGATIVE, 10);
                    
                    invincibilityTimer.current = 30; 
                    shake.current = 10;
                }
            }
        }
    });

    for (let i = particles.current.length - 1; i >= 0; i--) {
        const p = particles.current[i];
        p.x += p.vx;
        p.y += p.vy;
        p.life -= 0.05;
        if (p.life <= 0) particles.current.splice(i, 1);
    }

    if (player.current.y >= levelLength.current) {
        const success = player.current.count > 0;
        if (success) {
            const unitBonus = Math.max(0, player.current.count) * getGateBonusMultiplier(saveData.upgrades.coinMultiplier);
            onCoinCollect(Math.floor(coinsCollected.current + unitBonus));
        }
        onLevelComplete(success);
    }
  }, [gameState, saveData, onCoinCollect, onLevelComplete]);

  // --- RENDER ---
  const render = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    
    if (canvas.width !== canvas.offsetWidth) {
        canvas.width = canvas.offsetWidth;
        canvas.height = canvas.offsetHeight;
    }
    const width = canvas.width;
    const height = canvas.height;

    const shakeX = (Math.random() - 0.5) * shake.current;
    const shakeY = (Math.random() - 0.5) * shake.current;

    const cameraDist = camOffsetZ.current; 
    const cameraHeight = camOffsetY.current; 
    const horizonY = height * 0.15; 
    const camY = player.current.y - 200; 
    const drawDistance = 3500;

    // Helper for projection
    const project = (wx: number, wy: number, wz: number = 0) => {
        const dy = wy - camY + cameraDist; 
        if (dy < 10) return { x: 0, y: 0, scale: 0, visible: false, depth: 0 };
        const scale = cameraDist / dy; 
        const sx = width / 2 + wx * scale + shakeX;
        const sy = horizonY + (cameraHeight - wz) * scale + shakeY;
        const depth = Math.min(1, (dy - cameraDist) / drawDistance);
        return { x: sx, y: sy, scale, visible: true, depth };
    };

    // 1. Background
    const skyGrad = ctx.createLinearGradient(0, 0, 0, height);
    skyGrad.addColorStop(0, '#000000');
    skyGrad.addColorStop(1, COLORS.BG);
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, width, height);

    // 2. Track & Grid
    const laneP1 = project(-LANE_WIDTH/2, camY); 
    const laneP2 = project(LANE_WIDTH/2, camY);
    ctx.fillStyle = COLORS.TRACK;
    ctx.beginPath();
    ctx.moveTo(laneP1.x, laneP1.y);
    ctx.lineTo(laneP2.x, laneP2.y);
    ctx.lineTo(width/2 + (LANE_WIDTH/2) * 8, horizonY); 
    ctx.lineTo(width/2 - (LANE_WIDTH/2) * 8, horizonY);
    ctx.fill();

    ctx.strokeStyle = COLORS.GRID;
    ctx.lineWidth = 2;
    // Vertical grid
    for(let i=-2; i<=2; i++) {
        const xOffset = i * (LANE_WIDTH / 4);
        const pBase = project(xOffset, camY);
        const pFar = project(xOffset, camY + drawDistance);
        ctx.beginPath();
        ctx.moveTo(pBase.x, pBase.y);
        ctx.lineTo(pFar.x, pFar.y);
        ctx.stroke();
    }
    // Horizontal grid
    const gridSize = 200;
    const offset = camY % gridSize;
    const startGridY = camY - offset;
    for (let gy = startGridY; gy < camY + drawDistance; gy += gridSize) {
        if(gy < camY) continue; 
        const p1 = project(-LANE_WIDTH * 2, gy);
        const p2 = project(LANE_WIDTH * 2, gy);
        if (!p1.visible) continue;
        ctx.globalAlpha = 1 - p1.depth;
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
        ctx.globalAlpha = 1;
    }

    // --- POPULATE RENDER LIST ---
    renderList.current = [];
    const list = renderList.current;

    // Monoliths
    monoliths.current.forEach(m => {
        if (m.y < camY - 500 || m.y > camY + drawDistance) return;
        list.push({ type: 'MONOLITH', z: m.y, x: m.x, y: m.y, height: m.height });
    });

    // Crowd
    if (player.current.count > 0) {
        crowdUnits.current.forEach(u => {
            const wy = player.current.y + u.y; 
            if (wy < camY - 100 || wy > camY + 2000) return;
            list.push({ 
                type: 'BEAN', z: wy, x: player.current.x + u.x, y: wy, 
                color: COLORS.PLAYER, darkColor: COLORS.PLAYER_DARK, isEnemy: false, scaleMult: 1 
            });
        });
        // Crowd Counter Floating Text
        list.push({
            type: 'TEXT_FLOATING', z: player.current.y, x: player.current.x, y: player.current.y - 150,
            text: `${player.current.count}`, color: '#ffffff'
        });
    } else if (deathSequenceTimer.current <= 0) {
        list.push({ 
            type: 'BEAN', z: player.current.y, x: player.current.x, y: player.current.y, 
            color: COLORS.PLAYER_NEGATIVE, darkColor: '#475569', isEnemy: false, scaleMult: 1 
        });
    }

    // Enemies
    enemies.current.forEach(e => {
        if (!e.active) return;
        if (e.y < camY - 200 || e.y > camY + 2500) return;
        
        if (e.id === 'boss') {
            // Add BOSS Render Item
            list.push({
                type: 'BOSS', z: e.y, x: e.x, y: e.y, hp: e.count, maxHp: e.maxCount, radius: e.radius
            });
            // Floating text for Boss
             list.push({
                 type: 'TEXT_FLOATING', z: e.y, x: e.x, y: e.y + 120, text: `BOSS: ${e.count}`, color: '#ff0000'
            });
        } else {
            const displayCount = Math.min(e.count, 60); 
            const seedBase = parseInt(e.id.split('-')[1] || '0');
            
            for(let i=0; i<displayCount; i++) {
                const r1 = pseudoRandom(seedBase + i * 13);
                const r2 = pseudoRandom(seedBase + i * 7 + 1);
                const angle = r1 * Math.PI * 2;
                const dist = r2 * (e.radius - 5); 
                list.push({ 
                    type: 'BEAN', z: e.y + Math.sin(angle)*dist, x: e.x + Math.cos(angle)*dist, y: e.y + Math.sin(angle)*dist,
                    color: COLORS.ENEMY, darkColor: COLORS.ENEMY_DARK, isEnemy: true, scaleMult: 1 
                });
            }
            list.push({
                 type: 'TEXT_FLOATING', z: e.y, x: e.x, y: e.y + 80, text: `${e.count}`, color: '#ffffff'
            });
        }
    });

    // Bullets
    bullets.current.forEach(b => {
        if (b.y < camY - 100 || b.y > camY + 2500) return;
        list.push({ type: 'BULLET', z: b.y, x: b.x, y: b.y });
    });

    // Gates
    gates.current.forEach(g => {
        if (g.passed) return;
        if (g.y < camY - 200 || g.y > camY + 3000) return;
        list.push({ type: 'GATE', z: g.y, gate: g });
    });

    // Particles
    particles.current.forEach(p => {
        list.push({ type: 'PARTICLE', z: p.y, x: p.x, y: p.y, color: p.color, life: p.life });
    });

    // Finish
    if (levelLength.current > camY - 500 && levelLength.current < camY + 4000) {
        list.push({ type: 'FINISH', z: levelLength.current, y: levelLength.current });
    }

    // Sort Z (Back to front)
    list.sort((a, b) => b.z - a.z);

    // --- EXECUTE RENDER ---
    const drawBean = (item: RenderObject & { type: 'BEAN' }) => {
        const bounce = Math.abs(Math.sin((frameCount.current * 0.2) + item.x)) * 5;
        const wz = item.isEnemy ? 0 : bounce; 
        const p = project(item.x, item.y, wz);
        if (!p.visible) return;
        
        const s = p.scale * item.scaleMult;
        
        // Shadow
        ctx.fillStyle = 'rgba(0,0,0,0.4)';
        ctx.beginPath();
        ctx.ellipse(p.x, p.y + (10*s), 8*s, 4*s, 0, 0, Math.PI*2);
        ctx.fill();

        // Body
        const height = 25 * s;
        const radius = 9 * s;
        const yBot = p.y;
        const yTop = p.y - height;
        
        if (!item.isEnemy && invincibilityTimer.current > 0 && Math.floor(frameCount.current / 4) % 2 === 0) {
            ctx.globalAlpha = 0.5;
        }

        const grad = ctx.createLinearGradient(p.x, yTop, p.x, yBot);
        grad.addColorStop(0, item.color);
        grad.addColorStop(1, item.darkColor);
        ctx.fillStyle = grad;
        
        ctx.beginPath();
        ctx.roundRect(p.x - radius, yTop, radius * 2, height, radius);
        ctx.fill();
        
        ctx.fillStyle = 'rgba(255,255,255,0.3)';
        ctx.beginPath();
        ctx.ellipse(p.x - 3*s, yTop + 6*s, 3*s, 2*s, Math.PI/4, 0, Math.PI*2);
        ctx.fill();

        // Face
        if (item.isEnemy) {
            ctx.fillStyle = 'black';
            ctx.beginPath();
            ctx.moveTo(p.x - 4*s, yTop + 8*s); ctx.lineTo(p.x - 1*s, yTop + 10*s); ctx.lineTo(p.x - 4*s, yTop + 12*s);
            ctx.moveTo(p.x + 4*s, yTop + 8*s); ctx.lineTo(p.x + 1*s, yTop + 10*s); ctx.lineTo(p.x + 4*s, yTop + 12*s);
            ctx.fill();
            if (Math.random() < 0.05) { 
                ctx.fillStyle = '#fef08a'; ctx.beginPath(); ctx.arc(p.x - 5*s, yTop + 10*s, 15*s, 0, Math.PI*2); ctx.fill();
            }
        } else {
            ctx.fillStyle = 'black';
            ctx.beginPath();
            ctx.arc(p.x - 3*s, yTop + 9*s, 1.5*s, 0, Math.PI*2);
            ctx.arc(p.x + 3*s, yTop + 9*s, 1.5*s, 0, Math.PI*2);
            ctx.fill();
        }
        ctx.globalAlpha = 1.0;
    };
    
    // RENDER BOSS
    const drawBoss = (item: RenderObject & { type: 'BOSS' }) => {
         const p = project(item.x, item.y, 0);
         if (!p.visible) return;
         const s = p.scale;
         const radius = item.radius * s;
         
         // Boss Base
         ctx.shadowBlur = 20; ctx.shadowColor = COLORS.ENEMY;
         ctx.fillStyle = COLORS.ENEMY_DARK;
         ctx.beginPath(); ctx.arc(p.x, p.y, radius, 0, Math.PI*2); ctx.fill();
         ctx.shadowBlur = 0;
         
         // Inner
         ctx.fillStyle = COLORS.ENEMY;
         ctx.beginPath(); ctx.arc(p.x, p.y, radius * 0.8, 0, Math.PI*2); ctx.fill();
         
         // Eyes
         ctx.fillStyle = 'black';
         ctx.beginPath();
         // Angry Eyes
         ctx.moveTo(p.x - radius*0.5, p.y - radius*0.2); 
         ctx.lineTo(p.x - radius*0.1, p.y + radius*0.1);
         ctx.lineTo(p.x - radius*0.6, p.y + radius*0.2);
         ctx.fill();
         
         ctx.beginPath();
         ctx.moveTo(p.x + radius*0.5, p.y - radius*0.2); 
         ctx.lineTo(p.x + radius*0.1, p.y + radius*0.1);
         ctx.lineTo(p.x + radius*0.6, p.y + radius*0.2);
         ctx.fill();

         // Health Bar above head
         const w = 150 * s;
         const h = 15 * s;
         const y = p.y - radius - 20*s;
         ctx.fillStyle = 'black'; ctx.fillRect(p.x - w/2, y, w, h);
         ctx.fillStyle = '#f43f5e'; ctx.fillRect(p.x - w/2, y, w * (item.hp/item.maxHp), h);
    };

    const drawGate = (g: Gate) => {
        const s = project(g.x, g.y, 0).scale;
        
        if (g.type === GateType.LOCKED) {
            const size = 80;
            const pBot = project(g.x, g.y, 0);
            const pTop = project(g.x, g.y, size);
            const w = size * s;
            const h = pBot.y - pTop.y;
            const x = pBot.x - w/2;
            const y = pTop.y;
            
            ctx.fillStyle = COLORS.GATE_LOCKED_BG;
            ctx.fillRect(x, y, w, h);
            ctx.strokeStyle = COLORS.GATE_LOCKED_BORDER;
            ctx.lineWidth = 4 * s;
            ctx.strokeRect(x, y, w, h);
            
            ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x+w, y+h); ctx.moveTo(x+w, y); ctx.lineTo(x, y+h); ctx.stroke();
            
            if (g.hp && g.maxHp) {
                const hpPct = g.hp / g.maxHp;
                ctx.fillStyle = '#000'; ctx.fillRect(x, y - 15*s, w, 8*s);
                ctx.fillStyle = COLORS.GOLD; ctx.fillRect(x, y - 15*s, w * hpPct, 8*s);
            }
            ctx.fillStyle = COLORS.GOLD; ctx.font = `bold ${24 * s}px sans-serif`; ctx.textAlign = 'center'; 
            ctx.fillText(`$${g.value}`, pBot.x, (y+h/2) + 8*s);
        } else {
            const gw = g.width * s;
            const h = 80 * s;
            const pBot = project(g.x, g.y, 0);
            const x = pBot.x - gw/2;
            const y = pBot.y - h;
            
            const isGood = (g.type === GateType.ADD || g.type === GateType.MUL);
            const colorBg = isGood ? COLORS.GATE_GOOD_BG : COLORS.GATE_BAD_BG;
            const colorBorder = isGood ? COLORS.GATE_GOOD_BORDER : COLORS.GATE_BAD_BORDER;
            
            ctx.fillStyle = colorBg; ctx.fillRect(x, y, gw, h);
            ctx.shadowBlur = 15; ctx.shadowColor = colorBorder; ctx.strokeStyle = colorBorder; ctx.lineWidth = 5 * s;
            ctx.strokeRect(x, y, gw, h); ctx.shadowBlur = 0;
            ctx.fillStyle = 'white'; ctx.fillRect(x, y, gw, 4*s);
            
            let symbol = g.type === GateType.ADD ? '+' : g.type === GateType.SUB ? '-' : g.type === GateType.MUL ? 'x' : '÷';
            ctx.fillStyle = 'white'; ctx.shadowColor = 'black'; ctx.shadowBlur = 4; ctx.font = `900 ${45 * s}px sans-serif`;
            ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            ctx.fillText(`${symbol}${g.value}`, pBot.x, y + h/2); ctx.shadowBlur = 0;
        }
    };

    // Main Draw Loop (Switch based)
    for (const item of list) {
        if (item.type === 'BEAN') {
            drawBean(item);
        } else if (item.type === 'BOSS') {
            drawBoss(item);
        } else if (item.type === 'GATE') {
            drawGate(item.gate);
        } else if (item.type === 'BULLET') {
            const p = project(item.x, item.y, 15);
            if (p.visible) {
                const s = p.scale;
                ctx.shadowBlur = 10; ctx.shadowColor = COLORS.BULLET; ctx.fillStyle = COLORS.BULLET;
                ctx.beginPath(); ctx.arc(p.x, p.y, 5*s, 0, Math.PI*2); ctx.fill(); ctx.shadowBlur = 0;
            }
        } else if (item.type === 'PARTICLE') {
             const proj = project(item.x, item.y, 10);
             if (proj.visible) {
                ctx.globalAlpha = item.life; ctx.fillStyle = item.color;
                const size = 6 * proj.scale; ctx.fillRect(proj.x - size/2, proj.y - size/2, size, size); ctx.globalAlpha = 1.0;
             }
        } else if (item.type === 'MONOLITH') {
             const pBase = project(item.x, item.y, 0);
             const pTop = project(item.x, item.y, item.height);
             if (pBase.visible) {
                const w = 100 * pBase.scale; const h = pBase.y - pTop.y;
                const alpha = 1 - pBase.depth;
                if (alpha > 0) {
                    ctx.globalAlpha = alpha; ctx.fillStyle = '#1e293b'; ctx.fillRect(pBase.x - w/2, pTop.y, w, h);
                    ctx.shadowBlur = 10; ctx.shadowColor = COLORS.PLAYER; ctx.strokeStyle = COLORS.PLAYER; ctx.lineWidth = 2;
                    ctx.strokeRect(pBase.x - w/2, pTop.y, w, h); ctx.shadowBlur = 0; ctx.globalAlpha = 1;
                }
             }
        } else if (item.type === 'TEXT_FLOATING') {
            const p = project(item.x, item.y, 50); 
            if (p.visible) {
                ctx.font = `900 ${30 * p.scale}px sans-serif`;
                ctx.textAlign = 'center';
                ctx.strokeStyle = 'black';
                ctx.lineWidth = 4;
                ctx.strokeText(item.text, p.x, p.y);
                ctx.fillStyle = item.color;
                ctx.fillText(item.text, p.x, p.y);
            }
        } else if (item.type === 'FINISH') {
             const pBot = project(0, item.y, 0);
             const pTop = project(0, item.y, 200);
             if (pBot.visible) {
                const w = LANE_WIDTH * 1.2 * pBot.scale; const h = pBot.y - pTop.y;
                ctx.fillStyle = '#0f172a'; ctx.fillRect(pBot.x - w/2, pTop.y, w, h);
                ctx.fillStyle = '#fff';
                // Simplified Checkers
                const cs = 20 * pBot.scale; 
                for(let r=0; r<h/cs; r++) for(let c=0; c<w/cs; c++) {
                    if ((Math.floor(r)+Math.floor(c))%2 === 0) ctx.fillRect((pBot.x - w/2) + c * cs, pTop.y + r * cs, cs, cs);
                }
                ctx.fillStyle = COLORS.GOLD; ctx.font = `900 ${40 * pBot.scale}px sans-serif`; ctx.textAlign = 'center';
                ctx.strokeStyle = 'black'; ctx.lineWidth = 4; ctx.strokeText("FINISH", pBot.x, pTop.y + h/2); ctx.fillText("FINISH", pBot.x, pTop.y + h/2);
             }
        }
    }

  }, []);

  const spawnParticles = (x: number, y: number, color: string, count: number) => {
      for(let i=0; i<count; i++) {
          particles.current.push({
              id: Math.random().toString(),
              x: x + (Math.random()-0.5)*20, 
              y: y + (Math.random()-0.5)*20,
              vx: (Math.random() - 0.5) * 15,
              vy: (Math.random() - 0.5) * 15,
              life: 1.0,
              color: color
          });
      }
  };

  const tick = useCallback(() => {
    update();
    render();
    requestRef.current = requestAnimationFrame(tick);
  }, [update, render]);

  useEffect(() => {
    requestRef.current = requestAnimationFrame(tick);
    return () => {
      if (requestRef.current) cancelAnimationFrame(requestRef.current);
    };
  }, [tick]);

  // Expose player count to parent for HUD
  useEffect(() => {
      const interval = setInterval(() => {
          if (gameState === GameState.PLAYING) {
            window.dispatchEvent(new CustomEvent('update-hud', { detail: { 
                count: player.current.count, 
                progress: player.current.y / levelLength.current 
            }}));
          }
      }, 100);
      return () => clearInterval(interval);
  }, [gameState]);

  return (
    <canvas 
        ref={canvasRef} 
        className="w-full h-full block touch-none cursor-crosshair bg-slate-900"
        onMouseMove={handleMouseMove}
        onTouchMove={handleTouchMove}
    />
  );
};

export default GameCanvas;