import React, { useState, useEffect } from 'react';
import GameCanvas from './components/GameCanvas';
import Shop from './components/Shop';
import { GameState, SaveData, Upgrades } from './types';
import { loadGame, saveGame, calculateUpgradeCost } from './services/gameLogic';
import { Coins, RotateCcw, Home, Users } from 'lucide-react';

const App: React.FC = () => {
  const [gameState, setGameState] = useState<GameState>(GameState.MENU);
  const [saveData, setSaveData] = useState<SaveData>(loadGame());
  const [sessionCoins, setSessionCoins] = useState(0);
  
  // HUD State
  const [hudCount, setHudCount] = useState(0);
  const [hudProgress, setHudProgress] = useState(0);

  // Auto-save on change
  useEffect(() => {
    saveGame(saveData);
  }, [saveData]);

  // Listen for canvas updates
  useEffect(() => {
      const handleHudUpdate = (e: any) => {
          setHudCount(Math.max(0, Math.floor(e.detail.count)));
          setHudProgress(Math.min(100, Math.max(0, e.detail.progress * 100)));
      };
      window.addEventListener('update-hud', handleHudUpdate);
      return () => window.removeEventListener('update-hud', handleHudUpdate);
  }, []);

  const handleStart = () => {
    setGameState(GameState.PLAYING);
    setHudProgress(0);
    setHudCount(saveData.upgrades.startingUnits * 5 + 20); // rough estimate init
  };

  const handleLevelComplete = (success: boolean) => {
    if (success) {
      setGameState(GameState.LEVEL_COMPLETE);
      setSaveData(prev => ({
        ...prev,
        level: prev.level + 1
      }));
    } else {
      setGameState(GameState.GAME_OVER);
    }
  };

  const handleCoinCollect = (amount: number) => {
    setSessionCoins(amount);
    setSaveData(prev => ({
      ...prev,
      coins: prev.coins + amount
    }));
  };

  const handleUpgrade = (type: keyof Upgrades) => {
    const level = saveData.upgrades[type];
    const cost = calculateUpgradeCost(level);
    
    if (saveData.coins >= cost) {
      setSaveData(prev => ({
        ...prev,
        coins: prev.coins - cost,
        upgrades: {
          ...prev.upgrades,
          [type]: prev.upgrades[type] + 1
        }
      }));
    }
  };

  const handleReturnToShop = () => {
    setGameState(GameState.MENU);
  };

  return (
    <div className="w-full h-screen bg-slate-900 overflow-hidden font-sans relative select-none text-white">
      
      {/* Background Canvas Logic */}
      <GameCanvas 
        gameState={gameState} 
        setGameState={setGameState}
        saveData={saveData}
        onCoinCollect={handleCoinCollect}
        onLevelComplete={handleLevelComplete}
      />

      {/* Main Menu / Shop */}
      {gameState === GameState.MENU && (
        <Shop 
          saveData={saveData}
          onUpgrade={handleUpgrade}
          onStart={handleStart}
        />
      )}

      {/* In-Game HUD */}
      {gameState === GameState.PLAYING && (
        <div className="absolute inset-0 pointer-events-none flex flex-col items-center">
            {/* Top Bar */}
            <div className="w-full max-w-md mt-6 px-4 flex flex-col gap-2">
                {/* Level Progress */}
                <div className="flex items-center justify-between text-xs font-bold text-cyan-200 uppercase tracking-widest mb-1">
                    <span>Level {saveData.level}</span>
                    <span>{Math.floor(hudProgress)}%</span>
                </div>
                <div className="h-2 w-full bg-slate-800/80 rounded-full overflow-hidden border border-slate-600">
                    <div 
                        className="h-full bg-gradient-to-r from-cyan-500 to-blue-500 transition-all duration-200 ease-out"
                        style={{ width: `${hudProgress}%` }}
                    />
                </div>
            </div>

            {/* Crowd Counter */}
            <div className="mt-8 flex flex-col items-center">
                <div className="relative">
                    <div className="absolute inset-0 bg-blue-500 blur-xl opacity-30 rounded-full"></div>
                    <div className="relative bg-slate-900/60 backdrop-blur-md px-8 py-2 rounded-2xl border border-cyan-500/30 flex items-center gap-3">
                        <Users className="text-cyan-400" size={28} />
                        <span className="text-4xl font-black text-white tabular-nums tracking-tight">
                            {hudCount}
                        </span>
                    </div>
                </div>
            </div>
        </div>
      )}

      {/* Game Over / Win Screens */}
      {(gameState === GameState.GAME_OVER || gameState === GameState.LEVEL_COMPLETE) && (
        <div className="absolute inset-0 z-30 bg-black/80 flex items-center justify-center p-6 backdrop-blur-sm">
          <div className="relative w-full max-w-sm">
            {/* Card Background */}
            <div className="absolute inset-0 bg-gradient-to-b from-slate-800 to-slate-900 rounded-3xl transform rotate-1 opacity-50"></div>
            <div className="relative bg-slate-900 border border-slate-700 w-full rounded-3xl p-8 flex flex-col items-center text-center shadow-2xl animate-in fade-in zoom-in duration-300">
            
            {gameState === GameState.LEVEL_COMPLETE ? (
               <>
                 <div className="mb-4 p-4 bg-green-500/10 rounded-full border border-green-500/20">
                    <Home size={40} className="text-green-400" />
                 </div>
                 <h2 className="text-5xl font-black text-transparent bg-clip-text bg-gradient-to-b from-green-300 to-green-500 mb-2 drop-shadow-sm">VICTORY</h2>
                 <p className="text-slate-400 mb-8 font-medium">Level {saveData.level - 1} Conquered</p>
                 
                 <div className="w-full bg-slate-800/50 rounded-2xl p-4 mb-8 border border-slate-700">
                    <span className="text-slate-400 text-xs uppercase tracking-widest font-bold">Earnings</span>
                    <div className="flex items-center justify-center gap-2 text-4xl font-bold text-yellow-400 mt-1">
                        <Coins size={32} fill="currentColor" />
                        <span>+{sessionCoins}</span>
                    </div>
                 </div>
               </>
            ) : (
                <>
                 <div className="mb-4 p-4 bg-red-500/10 rounded-full border border-red-500/20">
                    <RotateCcw size={40} className="text-red-400" />
                 </div>
                 <h2 className="text-5xl font-black text-transparent bg-clip-text bg-gradient-to-b from-red-400 to-red-600 mb-2 drop-shadow-sm">DEFEAT</h2>
                 <p className="text-slate-400 mb-8 font-medium">Your crowd was eliminated.</p>
                </>
            )}

            <button 
              onClick={handleReturnToShop}
              className={`w-full py-4 rounded-xl font-black text-lg shadow-lg active:scale-95 transition-all flex items-center justify-center gap-2 ${
                  gameState === GameState.LEVEL_COMPLETE 
                  ? 'bg-gradient-to-r from-green-500 to-emerald-600 text-white shadow-green-500/20' 
                  : 'bg-gradient-to-r from-blue-500 to-blue-600 text-white shadow-blue-500/20'
              }`}
            >
              {gameState === GameState.LEVEL_COMPLETE ? 'CONTINUE' : 'TRY AGAIN'}
            </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default App;