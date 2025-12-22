import React from 'react';
import { SaveData, Upgrades } from '../types';
import { calculateUpgradeCost } from '../services/gameLogic';
import { Coins, Users, Zap, Award, Play, Crosshair } from 'lucide-react';

interface ShopProps {
  saveData: SaveData;
  onUpgrade: (type: keyof Upgrades) => void;
  onStart: () => void;
}

const Shop: React.FC<ShopProps> = ({ saveData, onUpgrade, onStart }) => {
  const renderUpgrade = (key: keyof Upgrades, label: string, icon: React.ReactNode, description: string, colorClass: string) => {
    const level = saveData.upgrades[key];
    const cost = calculateUpgradeCost(level);
    const canAfford = saveData.coins >= cost;

    return (
      <div className={`flex-shrink-0 w-40 relative overflow-hidden group p-3 rounded-2xl border border-white/20 bg-gradient-to-b ${colorClass} backdrop-blur-md shadow-lg transition-all active:scale-95`}>
        {/* Background glow effect */}
        <div className="absolute -right-4 -top-4 w-16 h-16 bg-white/10 rounded-full blur-xl group-hover:bg-white/20 transition-all" />
        
        <div className="relative z-10 flex flex-col h-full justify-between gap-2">
            <div>
                <div className="flex justify-between items-start mb-1">
                    <div className="p-1.5 bg-black/20 rounded-lg text-white">
                        {icon}
                    </div>
                    <span className="text-[10px] font-black uppercase text-white/80 bg-black/20 px-1.5 py-0.5 rounded-full">Lvl {level}</span>
                </div>
                <h3 className="text-white font-bold text-sm leading-tight">{label}</h3>
            </div>

            <button
            onClick={(e) => { e.stopPropagation(); onUpgrade(key); }}
            disabled={!canAfford}
            className={`mt-1 py-1.5 px-2 rounded-lg font-bold text-xs flex justify-between items-center transition-all ${
                canAfford 
                ? 'bg-white text-slate-900 shadow-sm hover:bg-slate-100' 
                : 'bg-black/30 text-white/40 cursor-not-allowed'
            }`}
            >
            <span className="text-[10px] uppercase tracking-wider font-extrabold">UPGRADE</span>
            <div className="flex items-center gap-0.5">
                <Coins size={10} className={canAfford ? "text-yellow-600" : "text-white/40"} />
                <span>{cost}</span>
            </div>
            </button>
        </div>
      </div>
    );
  };

  return (
    <div className="absolute inset-0 pointer-events-none flex flex-col items-center justify-between z-20 overflow-hidden">
      
      {/* Header - Transparent */}
      <div className="w-full pt-10 pb-4 flex flex-col items-center animate-in fade-in slide-in-from-top duration-700">
        <h1 className="text-5xl font-black text-transparent bg-clip-text bg-gradient-to-b from-white to-blue-200 italic tracking-tighter drop-shadow-lg filter stroke-black stroke-2">
            CROWD<br/>EVOLUTION
        </h1>
        <div className="mt-2 bg-black/50 backdrop-blur-md px-5 py-1.5 rounded-full border border-white/10 flex items-center gap-2 shadow-lg">
            <Coins className="text-yellow-400 fill-yellow-400" size={18} />
            <span className="text-xl font-bold text-white tracking-wide">{saveData.coins.toLocaleString()}</span>
        </div>
      </div>

      {/* Middle Spacer - Leaves view of game */}
      <div className="flex-1 w-full" />

      {/* Bottom Control Area */}
      <div className="w-full pb-8 pointer-events-auto bg-gradient-to-t from-black/90 via-black/50 to-transparent pt-12 animate-in slide-in-from-bottom duration-500">
        
        {/* Swipeable Upgrades */}
        <div className="mb-6 px-4">
             <div className="flex gap-3 overflow-x-auto pb-4 scrollbar-hide snap-x">
                {renderUpgrade('startingUnits', 'Army Size', <Users size={16}/>, 'Start with more units.', 'from-blue-500/80 to-blue-700/80')}
                {renderUpgrade('fireRate', 'Fire Rate', <Crosshair size={16}/>, 'Shoot projectiles faster.', 'from-red-500/80 to-red-700/80')}
                {renderUpgrade('gateBonus', 'Gate Math', <Zap size={16}/>, 'Gates give +% more units.', 'from-emerald-500/80 to-emerald-700/80')}
                {renderUpgrade('coinMultiplier', 'Gold Rush', <Award size={16}/>, 'Multiplier for all earnings.', 'from-amber-500/80 to-yellow-700/80')}
             </div>
        </div>

        {/* Play Button */}
        <div className="px-6">
            <button 
            onClick={onStart}
            className="w-full py-4 bg-gradient-to-r from-blue-500 via-blue-400 to-blue-500 bg-[length:200%_auto] animate-shimmer text-white rounded-2xl font-black text-2xl shadow-[0_0_30px_rgb(59,130,246,0.6)] active:scale-95 transition-all flex items-center justify-center gap-3 border border-white/30"
            >
            <Play fill="currentColor" size={28} />
            <span className="tracking-widest italic">START LEVEL {saveData.level}</span>
            </button>
        </div>
      </div>
      
      <style>{`
        @keyframes shimmer {
            0% { background-position: 0% 50% }
            50% { background-position: 100% 50% }
            100% { background-position: 0% 50% }
        }
        .animate-shimmer {
            animation: shimmer 3s linear infinite;
        }
        .scrollbar-hide::-webkit-scrollbar {
            display: none;
        }
        .scrollbar-hide {
            -ms-overflow-style: none;
            scrollbar-width: none;
        }
      `}</style>
    </div>
  );
};

export default Shop;