'use client';

import React, { useState, useEffect, useRef } from 'react';
import { 
  Shield, 
  Sword, 
  Heart, 
  Settings, 
  Users, 
  Activity, 
  Award, 
  Coins, 
  BookOpen, 
  Compass, 
  Loader2 
} from 'lucide-react';

// --- SECURITY & ANTI-CHEAT ---
const SALT = "xoras-dragonking-secure-salt-2026";
const hashState = async (stateObj: any) => {
    const msgBuffer = new TextEncoder().encode(JSON.stringify(stateObj) + SALT);
    const hashBuffer = await crypto.subtle.digest('SHA-256', msgBuffer);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
};

interface GameState {
    playerName: string;
    level: number;
    hp: number;
    maxHp: number;
    xp: number;
    gold: number;
    stage: 'MENU' | 'PLAYING' | 'SETTINGS' | 'PAYWALL';
}

export default function DragonkingEngine() {
    const defaultState: GameState = {
        playerName: "Jeremy",
        level: 1,
        hp: 100,
        maxHp: 100,
        xp: 0,
        gold: 0,
        stage: 'MENU'
    };

    const [gameState, setGameState] = useState<GameState>(defaultState);
    const [isLoaded, setIsLoaded] = useState(false);
    const [newName, setNewName] = useState("");

    // Swarm Companion States
    const [swarmResponses, setSwarmResponses] = useState({
        aegis: "AEGIS-001 [Anti-Cheat]: Active. State signature matches local hash constraint.",
        apex: "APEX-001 [Balancer]: Difficulty factor grounded at standard level 1 coefficient.",
        titan: "TITAN-001 [Tactician]: Command: Move with [A]/[D] keys and execute swings with [SPACE].",
        bloom: "BLOOM-001 [Lore]: A thick damp cavern keep lies ahead. The journey of Jeremy begins."
    });
    const [isSwarming, setIsSwarming] = useState(false);
    const lastSwarmRequestRef = useRef<number>(0);

    // Game Loop Refs
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const requestRef = useRef<number>();
    
    // Physics State (Mutable for performance in requestAnimationFrame)
    const physicsRef = useRef({
        player: { x: 100, y: 350, width: 80, height: 120, speed: 5, isAttacking: false, facingRight: true },
        goblin: { x: 600, y: 350, width: 80, height: 120, hp: 50, speed: 2, isDead: false },
        keys: { w: false, a: false, s: false, d: false, space: false },
        lastTime: 0
    });

    // Asset Refs
    const assetsRef = useRef<{ bg?: HTMLImageElement, hero?: HTMLImageElement, goblin?: HTMLImageElement }>({});

    // Helper to call Swarm Reaction API
    const triggerSwarmReaction = async (event: string, updatedState?: GameState) => {
        const stateToPost = updatedState || gameState;
        setIsSwarming(true);
        try {
            const res = await fetch('/api/games/dragonking/swarm', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    playerName: stateToPost.playerName,
                    hp: stateToPost.hp,
                    level: stateToPost.level,
                    xp: stateToPost.xp,
                    gold: stateToPost.gold,
                    event
                })
            });
            if (res.ok) {
                const data = await res.json();
                if (data.success) {
                    setSwarmResponses({
                        aegis: data.aegis,
                        apex: data.apex,
                        titan: data.titan,
                        bloom: data.bloom
                    });
                }
            }
        } catch (err) {
            console.error('Failed to trigger swarm reaction:', err);
        } finally {
            setIsSwarming(false);
        }
    };

    useEffect(() => {
        setIsLoaded(true);
        // Load secured state
        const saved = localStorage.getItem('dragonking_save');
        const signature = localStorage.getItem('dragonking_sig');
        if (saved && signature) {
            const parsed = JSON.parse(saved);
            hashState(parsed).then(hash => {
                if (hash === signature) {
                    setGameState(parsed);
                    triggerSwarmReaction('SAVE_LOADED', parsed);
                } else {
                    console.error("CORRUPTED SAVE DETECTED. Anti-cheat triggered.");
                    localStorage.removeItem('dragonking_save');
                }
            });
        }

        // Preload Image Assets
        const bg = new Image(); bg.src = '/cavern.png';
        const hero = new Image(); hero.src = '/jeremy.png';
        const goblin = new Image(); goblin.src = '/goblin.png';
        assetsRef.current = { bg, hero, goblin };
    }, []);

    const saveGame = async (newState: GameState) => {
        setGameState(newState);
        const hash = await hashState(newState);
        localStorage.setItem('dragonking_save', JSON.stringify(newState));
        localStorage.setItem('dragonking_sig', hash);
    };

    const startGame = () => {
        const nextState = { ...gameState, stage: 'PLAYING' as const };
        saveGame(nextState);
        triggerSwarmReaction('GAME_STARTED', nextState);
    };

    // --- MAIN GAME LOOP ---
    const gameLoop = (time: number) => {
        const state = physicsRef.current;
        const canvas = canvasRef.current;
        const ctx = canvas?.getContext('2d');
        if (!canvas || !ctx) return;

        state.lastTime = time;

        // Player Movement
        if (state.keys.d && state.player.x < canvas.width - state.player.width) {
            state.player.x += state.player.speed;
            state.player.facingRight = true;
        }
        if (state.keys.a && state.player.x > 0) {
            state.player.x -= state.player.speed;
            state.player.facingRight = false;
        }

        // Enemy AI (Goblin hunts player)
        if (!state.goblin.isDead) {
            if (state.goblin.x > state.player.x + 50) state.goblin.x -= state.goblin.speed;
            if (state.goblin.x < state.player.x - 50) state.goblin.x += state.goblin.speed;
            
            // Collision (Enemy attacks player)
            if (Math.abs(state.goblin.x - state.player.x) < 50) {
                if (Math.random() < 0.03) {
                    setGameState(prev => {
                        const newHp = Math.max(0, prev.hp - 2);
                        const nextState = { ...prev, hp: newHp };
                        if (newHp === 0) {
                            const deadReset = { ...prev, stage: 'MENU' as const, hp: prev.maxHp };
                            triggerSwarmReaction('PLAYER_DIED', deadReset);
                            return deadReset; // Death reset
                        }

                        // Throttle API call for damage
                        if (Date.now() - lastSwarmRequestRef.current > 6000) {
                            lastSwarmRequestRef.current = Date.now();
                            triggerSwarmReaction('PLAYER_DAMAGED', nextState);
                        }
                        return nextState;
                    });
                }
            }
        }

        // Combat (Player attacks)
        if (state.keys.space && !state.player.isAttacking) {
            state.player.isAttacking = true;
            // Hitbox check
            if (!state.goblin.isDead && Math.abs(state.goblin.x - state.player.x) < 100) {
                // Determine facing direction logic
                if ((state.player.facingRight && state.goblin.x > state.player.x) || 
                    (!state.player.facingRight && state.goblin.x < state.player.x)) {
                    state.goblin.hp -= 25;
                    
                    if (state.goblin.hp <= 0) {
                        state.goblin.isDead = true;
                        setGameState(prev => {
                            const nextState = { ...prev, xp: prev.xp + 100, gold: prev.gold + 50 };
                            triggerSwarmReaction('GOBLIN_DEFEATED', nextState);
                            return nextState;
                        });
                        // Respawn Goblin
                        setTimeout(() => {
                            physicsRef.current.goblin = { x: 800, y: 350, width: 80, height: 120, hp: 50, speed: 2, isDead: false };
                        }, 3000);
                    } else {
                        // Throttle hit comments
                        if (Date.now() - lastSwarmRequestRef.current > 5000) {
                            lastSwarmRequestRef.current = Date.now();
                            triggerSwarmReaction('GOBLIN_HIT');
                        }
                    }
                }
            }
            setTimeout(() => { physicsRef.current.player.isAttacking = false; }, 300);
        }

        // --- RENDERING ---
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        
        // Draw Background
        if (assetsRef.current.bg) {
            ctx.drawImage(assetsRef.current.bg, 0, 0, canvas.width, canvas.height);
        } else {
            ctx.fillStyle = '#111';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
        }

        // Draw Player
        ctx.save();
        if (!state.player.facingRight) {
            ctx.translate(state.player.x + state.player.width, state.player.y);
            ctx.scale(-1, 1);
            if (assetsRef.current.hero) ctx.drawImage(assetsRef.current.hero, 0, 0, state.player.width, state.player.height);
        } else {
            if (assetsRef.current.hero) ctx.drawImage(assetsRef.current.hero, state.player.x, state.player.y, state.player.width, state.player.height);
        }
        ctx.restore();

        // Draw Player Attack FX
        if (state.player.isAttacking) {
            ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
            const swingX = state.player.facingRight ? state.player.x + state.player.width : state.player.x - 40;
            ctx.fillRect(swingX, state.player.y + 40, 40, 10);
        }

        // Draw Goblin
        if (!state.goblin.isDead && assetsRef.current.goblin) {
            ctx.save();
            if (state.goblin.x > state.player.x) {
                ctx.translate(state.goblin.x + state.goblin.width, state.goblin.y);
                ctx.scale(-1, 1);
                ctx.drawImage(assetsRef.current.goblin, 0, 0, state.goblin.width, state.goblin.height);
            } else {
                ctx.drawImage(assetsRef.current.goblin, state.goblin.x, state.goblin.y, state.goblin.width, state.goblin.height);
            }
            ctx.restore();
            
            // Draw Goblin HP Bar
            ctx.fillStyle = 'red';
            ctx.fillRect(state.goblin.x, state.goblin.y - 10, (state.goblin.hp / 50) * state.goblin.width, 5);
        }

        requestRef.current = requestAnimationFrame(gameLoop);
    };

    useEffect(() => {
        if (gameState.stage === 'PLAYING') {
            const handleKeyDown = (e: KeyboardEvent) => {
                if (e.key === 'd') physicsRef.current.keys.d = true;
                if (e.key === 'a') physicsRef.current.keys.a = true;
                if (e.key === ' ') physicsRef.current.keys.space = true;
            };
            const handleKeyUp = (e: KeyboardEvent) => {
                if (e.key === 'd') physicsRef.current.keys.d = false;
                if (e.key === 'a') physicsRef.current.keys.a = false;
                if (e.key === ' ') physicsRef.current.keys.space = false;
            };

            window.addEventListener('keydown', handleKeyDown);
            window.addEventListener('keyup', handleKeyUp);
            
            physicsRef.current.lastTime = performance.now();
            requestRef.current = requestAnimationFrame(gameLoop);

            return () => {
                window.removeEventListener('keydown', handleKeyDown);
                window.removeEventListener('keyup', handleKeyUp);
                if (requestRef.current) cancelAnimationFrame(requestRef.current);
            };
        }
    }, [gameState.stage]);

    if (!isLoaded) return <div className="min-h-screen bg-black flex items-center justify-center text-[#cd9d3f] font-mono">INITIALIZING SECURE ENGINE...</div>;

    return (
        <main className="min-h-screen bg-black text-white font-mono select-none overflow-hidden relative flex flex-col">
            {/* Top HUD */}
            <header className="h-16 bg-zinc-900 border-b border-zinc-700 flex items-center justify-between px-6 z-10 shrink-0">
                <div className="flex items-center gap-6">
                    <div className="text-xl font-bold tracking-widest text-[#cd9d3f]">DRAGONKING</div>
                    <div className="flex gap-4 text-xs text-gray-300">
                        <span className="flex items-center gap-1"><Heart size={14} className="text-red-500" /> {gameState.hp}/{gameState.maxHp}</span>
                        <span className="flex items-center gap-1"><Sword size={14} className="text-blue-400" /> LVL {gameState.level}</span>
                        <span className="flex items-center gap-1 text-yellow-500">XP: {gameState.xp}</span>
                        <span className="flex items-center gap-1 text-[#cd9d3f]"><Coins size={14} /> GOLD: {gameState.gold}</span>
                    </div>
                </div>
                <div className="flex items-center gap-4">
                    <span className="text-sm font-bold uppercase text-[#cd9d3f]">{gameState.playerName}</span>
                    <button onClick={() => saveGame({ ...gameState, stage: 'SETTINGS' })} className="p-2 hover:bg-zinc-800 rounded">
                        <Settings size={18} />
                    </button>
                </div>
            </header>

            {/* Split Grid Area */}
            <div className="flex-1 flex flex-col lg:flex-row min-h-0">
                
                {/* Left Side: Game Canvas & HUD (3/4 space) */}
                <div className="flex-1 relative flex flex-col items-center justify-center bg-[#0a0a0a] min-w-0 p-4">
                    {gameState.stage === 'MENU' && (
                        <div className="text-center z-10">
                            <h1 className="text-6xl font-black mb-8 text-[#cd9d3f] tracking-widest drop-shadow-[0_0_15px_rgba(205,157,63,0.5)]">DRAGONKING</h1>
                            <button onClick={startGame} className="px-8 py-4 bg-zinc-800 hover:bg-zinc-700 border border-[#cd9d3f] rounded text-xl uppercase tracking-widest transition-all">
                                Enter the Keep
                            </button>
                        </div>
                    )}

                    {gameState.stage === 'SETTINGS' && (
                        <div className="bg-zinc-900 p-8 rounded-xl border border-zinc-700 w-full max-w-md z-10">
                            <h2 className="text-2xl font-bold mb-6 text-[#cd9d3f]">PLAYER SETTINGS</h2>
                            <form onSubmit={(e) => {
                                e.preventDefault();
                                if (newName.trim()) saveGame({ ...gameState, playerName: newName.trim(), stage: 'MENU' });
                            }}>
                                <label className="block text-sm mb-2 text-gray-400">Change Hero Name</label>
                                <input 
                                    type="text" 
                                    placeholder={gameState.playerName}
                                    value={newName}
                                    onChange={e => setNewName(e.target.value)}
                                    className="w-full bg-black border border-zinc-600 p-3 rounded mb-6 text-white focus:outline-none focus:border-[#cd9d3f]"
                                    maxLength={16}
                                />
                                <div className="flex gap-4">
                                    <button type="button" onClick={() => setGameState({ ...gameState, stage: 'MENU' })} className="flex-1 px-4 py-3 bg-zinc-800 hover:bg-zinc-700 rounded transition-all">Cancel</button>
                                    <button type="submit" className="flex-1 px-4 py-3 bg-[#cd9d3f] text-black font-bold hover:bg-[#ffdfa1] rounded transition-all">Save Changes</button>
                                </div>
                            </form>
                        </div>
                    )}

                    {gameState.stage === 'PLAYING' && (
                        <div className="w-full h-full relative flex items-center justify-center">
                            <canvas 
                                ref={canvasRef}
                                width={1024}
                                height={576}
                                className="border border-zinc-800 shadow-2xl rounded-lg max-w-full max-h-full aspect-video"
                            />
                            <div className="absolute bottom-4 left-1/2 transform -translate-x-1/2 text-gray-600 text-[10px] tracking-widest uppercase">
                                [A][D] to Move | [SPACE] to Attack
                            </div>
                        </div>
                    )}
                </div>

                {/* Right Side: Swarm Companion Panel (1/4 space, max swarmed) */}
                <div className="w-full lg:w-96 bg-zinc-950 border-t lg:border-t-0 lg:border-l border-zinc-800 flex flex-col shrink-0">
                    
                    {/* Swarm Panel Title Header */}
                    <div className="h-14 bg-zinc-900/60 border-b border-zinc-800 flex items-center justify-between px-6 shrink-0">
                        <div className="flex items-center gap-2">
                            <Users size={16} className="text-[#cd9d3f] animate-pulse" />
                            <span className="text-[10px] font-bold uppercase tracking-widest text-[#cd9d3f]">Sovereign Swarm GM</span>
                        </div>
                        {isSwarming ? (
                            <Loader2 size={14} className="text-[#cd9d3f] animate-spin" />
                        ) : (
                            <div className="flex items-center gap-1.5">
                                <span className="w-1.5 h-1.5 rounded-full bg-green-500 animate-ping" />
                                <span className="text-[8px] text-green-500 font-bold uppercase tracking-widest">LIVE</span>
                            </div>
                        )}
                    </div>

                    {/* Agent Commentary Cards */}
                    <div className="flex-1 p-6 space-y-6 overflow-y-auto">
                        
                        {/* AEGIS-001 (Security) */}
                        <div className="bg-zinc-900/40 border border-zinc-800/80 p-4 rounded-xl space-y-2">
                            <div className="flex items-center gap-2 border-b border-zinc-800/60 pb-2">
                                <Shield size={12} className="text-cyan-400" />
                                <span className="text-[9px] font-black uppercase text-cyan-400 tracking-wider">AEGIS-001 // SECURE</span>
                            </div>
                            <p className="text-[10px] text-gray-400 leading-relaxed font-mono">{swarmResponses.aegis}</p>
                        </div>

                        {/* APEX-001 (Game Balancer) */}
                        <div className="bg-zinc-900/40 border border-zinc-800/80 p-4 rounded-xl space-y-2">
                            <div className="flex items-center gap-2 border-b border-zinc-800/60 pb-2">
                                <Activity size={12} className="text-amber-500" />
                                <span className="text-[9px] font-black uppercase text-amber-500 tracking-wider">APEX-001 // BALANCER</span>
                            </div>
                            <p className="text-[10px] text-gray-400 leading-relaxed font-mono">{swarmResponses.apex}</p>
                        </div>

                        {/* TITAN-001 (Combat Tactician) */}
                        <div className="bg-zinc-900/40 border border-zinc-800/80 p-4 rounded-xl space-y-2">
                            <div className="flex items-center gap-2 border-b border-zinc-800/60 pb-2">
                                <Compass size={12} className="text-blue-400" />
                                <span className="text-[9px] font-black uppercase text-blue-400 tracking-wider">TITAN-001 // TACTICIAN</span>
                            </div>
                            <p className="text-[10px] text-gray-400 leading-relaxed font-mono">{swarmResponses.titan}</p>
                        </div>

                        {/* BLOOM-001 (Atmospheric Narrator) */}
                        <div className="bg-zinc-900/40 border border-zinc-800/80 p-4 rounded-xl space-y-2">
                            <div className="flex items-center gap-2 border-b border-zinc-800/60 pb-2">
                                <BookOpen size={12} className="text-purple-400" />
                                <span className="text-[9px] font-black uppercase text-purple-400 tracking-wider">BLOOM-001 // LORE</span>
                            </div>
                            <p className="text-[10px] text-gray-400 italic leading-relaxed font-mono">"{swarmResponses.bloom}"</p>
                        </div>

                    </div>

                </div>

            </div>
        </main>
    );
}
