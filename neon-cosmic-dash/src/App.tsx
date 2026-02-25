/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import { initializeApp } from 'firebase/app';
import { 
  getFirestore, 
  collection, 
  addDoc, 
  query, 
  orderBy, 
  limit, 
  onSnapshot,
  serverTimestamp 
} from 'firebase/firestore';
import { getAuth, signInAnonymously } from 'firebase/auth';
import { motion, AnimatePresence } from 'motion/react';
import { Trophy, Play, RotateCcw, User, Zap } from 'lucide-react';
import { ScoreEntry, COLORS } from './types';

// Firebase Globals (Provided by environment)
declare global {
  interface Window {
    __app_id: string;
    __firebase_config: any;
    __initial_auth_token: string;
  }
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [nickname, setNickname] = useState('');
  const [gameState, setGameState] = useState<'START' | 'PLAYING' | 'GAMEOVER'>('START');
  const [score, setScore] = useState(0);
  const [leaderboard, setLeaderboard] = useState<ScoreEntry[]>([]);
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [isFirebaseEnabled, setIsFirebaseEnabled] = useState(false);

  // Game Engine Refs
  const requestRef = useRef<number>(null);
  const playerRef = useRef({ x: 0, y: 0, vx: 0, vy: 0, size: 20 });
  const keysRef = useRef<{ [key: string]: boolean }>({});
  const obstaclesRef = useRef<any[]>([]);
  const itemsRef = useRef<any[]>([]);
  const particlesRef = useRef<any[]>([]);
  const starsRef = useRef<any[]>([]);
  const difficultyRef = useRef(1);
  const frameCountRef = useRef(0);
  const scoreRef = useRef(0);

  // Firebase Setup
  useEffect(() => {
    if (window.__firebase_config) {
      setIsFirebaseEnabled(true);
      const app = initializeApp(window.__firebase_config);
      const db = getFirestore(app);
      const auth = getAuth(app);

      signInAnonymously(auth).then(() => {
        setIsAuthReady(true);
      }).catch(() => {
        // Fallback to guest mode if auth fails
        setIsAuthReady(true);
      });

      const q = query(
        collection(db, `artifacts/${window.__app_id}/public/data/leaderboard`),
        orderBy('score', 'desc'),
        limit(5)
      );

      const unsubscribe = onSnapshot(q, (snapshot) => {
        const scores: ScoreEntry[] = [];
        snapshot.forEach((doc) => {
          scores.push({ id: doc.id, ...doc.data() } as ScoreEntry);
        });
        setLeaderboard(scores);
      });

      return () => unsubscribe();
    } else {
      // No firebase config, enable game anyway
      setIsAuthReady(true);
      setIsFirebaseEnabled(false);
    }
  }, []);

  const saveScore = async (finalScore: number) => {
    if (!window.__firebase_config || !nickname) return;
    const db = getFirestore();
    try {
      await addDoc(collection(db, `artifacts/${window.__app_id}/public/data/leaderboard`), {
        nickname,
        score: finalScore,
        timestamp: Date.now(),
        createdAt: serverTimestamp()
      });
    } catch (e) {
      console.error("Error saving score:", e);
    }
  };

  // Game Logic
  const initGame = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    playerRef.current = {
      x: canvas.width / 2,
      y: canvas.height - 100,
      vx: 0,
      vy: 0,
      size: 15
    };
    obstaclesRef.current = [];
    itemsRef.current = [];
    particlesRef.current = [];
    difficultyRef.current = 1;
    frameCountRef.current = 0;
    scoreRef.current = 0;
    setScore(0);

    // Init stars
    starsRef.current = Array.from({ length: 100 }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      size: Math.random() * 2,
      speed: 0.5 + Math.random() * 2
    }));
  };

  const spawnObstacle = (canvas: HTMLCanvasElement) => {
    const size = 20 + Math.random() * 30;
    obstaclesRef.current.push({
      x: Math.random() * (canvas.width - size),
      y: -size,
      size,
      speed: (2 + Math.random() * 3) * difficultyRef.current,
      rotation: 0,
      rotationSpeed: (Math.random() - 0.5) * 0.1
    });
  };

  const spawnItem = (canvas: HTMLCanvasElement) => {
    itemsRef.current.push({
      x: Math.random() * (canvas.width - 20),
      y: -20,
      size: 10,
      speed: 2 * difficultyRef.current
    });
  };

  const createExplosion = (x: number, y: number, color: string) => {
    for (let i = 0; i < 15; i++) {
      particlesRef.current.push({
        x,
        y,
        vx: (Math.random() - 0.5) * 10,
        vy: (Math.random() - 0.5) * 10,
        life: 1.0,
        color
      });
    }
  };

  const update = (time: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    frameCountRef.current++;
    difficultyRef.current = 1 + frameCountRef.current / 3000;

    // Spawning
    if (frameCountRef.current % Math.max(10, Math.floor(60 / difficultyRef.current)) === 0) {
      spawnObstacle(canvas);
    }
    if (frameCountRef.current % 120 === 0) {
      spawnItem(canvas);
    }

    // Player Movement
    const p = playerRef.current;
    const accel = 0.8;
    const friction = 0.92;

    if (keysRef.current['w'] || keysRef.current['ArrowUp']) p.vy -= accel;
    if (keysRef.current['s'] || keysRef.current['ArrowDown']) p.vy += accel;
    if (keysRef.current['a'] || keysRef.current['ArrowLeft']) p.vx -= accel;
    if (keysRef.current['d'] || keysRef.current['ArrowRight']) p.vx += accel;

    p.vx *= friction;
    p.vy *= friction;
    p.x += p.vx;
    p.y += p.vy;

    // Bounds
    p.x = Math.max(p.size, Math.min(canvas.width - p.size, p.x));
    p.y = Math.max(p.size, Math.min(canvas.height - p.size, p.y));

    // Clear & Background
    const gradient = ctx.createRadialGradient(
      canvas.width / 2, canvas.height / 2, 0,
      canvas.width / 2, canvas.height / 2, canvas.width
    );
    gradient.addColorStop(0, COLORS.backgroundStart);
    gradient.addColorStop(1, COLORS.backgroundEnd);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Stars
    ctx.fillStyle = '#fff';
    starsRef.current.forEach(star => {
      star.y += star.speed * difficultyRef.current;
      if (star.y > canvas.height) star.y = 0;
      ctx.beginPath();
      ctx.arc(star.x, star.y, star.size, 0, Math.PI * 2);
      ctx.fill();
    });

    // Grid
    ctx.strokeStyle = COLORS.grid;
    ctx.lineWidth = 1;
    const gridSpacing = 50;
    const offset = (frameCountRef.current * 2 * difficultyRef.current) % gridSpacing;
    for (let x = 0; x <= canvas.width; x += gridSpacing) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, canvas.height);
      ctx.stroke();
    }
    for (let y = offset; y <= canvas.height; y += gridSpacing) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(canvas.width, y);
      ctx.stroke();
    }

    // Items
    itemsRef.current = itemsRef.current.filter(item => {
      item.y += item.speed;
      
      // Collision
      const dx = item.x - p.x;
      const dy = item.y - p.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < p.size + item.size) {
        scoreRef.current += 100;
        createExplosion(item.x, item.y, COLORS.item);
        return false;
      }
      
      // Draw
      ctx.save();
      ctx.shadowBlur = 15;
      ctx.shadowColor = COLORS.item;
      ctx.fillStyle = COLORS.item;
      ctx.beginPath();
      ctx.arc(item.x, item.y, item.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      return item.y < canvas.height + 50;
    });

    // Obstacles
    let collision = false;
    obstaclesRef.current = obstaclesRef.current.filter(obs => {
      obs.y += obs.speed;
      obs.rotation += obs.rotationSpeed;

      // Collision (Approximate with circle for simplicity or more precise box)
      const dx = obs.x + obs.size/2 - p.x;
      const dy = obs.y + obs.size/2 - p.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < p.size + obs.size/2) {
        collision = true;
      }

      // Draw
      ctx.save();
      ctx.translate(obs.x + obs.size/2, obs.y + obs.size/2);
      ctx.rotate(obs.rotation);
      ctx.shadowBlur = 15;
      ctx.shadowColor = COLORS.obstacle;
      ctx.strokeStyle = COLORS.obstacle;
      ctx.lineWidth = 2;
      ctx.strokeRect(-obs.size/2, -obs.size/2, obs.size, obs.size);
      ctx.restore();

      return obs.y < canvas.height + 50;
    });

    if (collision) {
      createExplosion(p.x, p.y, COLORS.player);
      setScore(scoreRef.current);
      setGameState('GAMEOVER');
      return;
    }

    // Particles
    particlesRef.current = particlesRef.current.filter(part => {
      part.x += part.vx;
      part.y += part.vy;
      part.life -= 0.02;
      ctx.globalAlpha = part.life;
      ctx.fillStyle = part.color;
      ctx.beginPath();
      ctx.arc(part.x, part.y, 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1.0;
      return part.life > 0;
    });

    // Player
    ctx.save();
    ctx.shadowBlur = 20;
    ctx.shadowColor = COLORS.player;
    ctx.fillStyle = COLORS.player;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
    
    // Inner core
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * 0.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Score UI on Canvas
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 24px Inter';
    ctx.textAlign = 'left';
    ctx.fillText(`SCORE: ${Math.floor(scoreRef.current)}`, 20, 40);
    ctx.font = '14px Inter';
    ctx.fillText(`SPEED: ${difficultyRef.current.toFixed(2)}x`, 20, 65);

    requestRef.current = requestAnimationFrame(update);
  };

  useEffect(() => {
    if (gameState === 'PLAYING') {
      initGame();
      requestRef.current = requestAnimationFrame(update);
    } else {
      if (requestRef.current) cancelAnimationFrame(requestRef.current);
    }
    return () => {
      if (requestRef.current) cancelAnimationFrame(requestRef.current);
    };
  }, [gameState]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => keysRef.current[e.key.toLowerCase()] = true;
    const handleKeyUp = (e: KeyboardEvent) => keysRef.current[e.key.toLowerCase()] = false;
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    
    const handleResize = () => {
      if (canvasRef.current) {
        canvasRef.current.width = window.innerWidth;
        canvasRef.current.height = window.innerHeight;
      }
    };
    window.addEventListener('resize', handleResize);
    handleResize();

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  useEffect(() => {
    if (gameState === 'GAMEOVER') {
      saveScore(score);
    }
  }, [gameState]);

  return (
    <div className="relative w-full h-screen overflow-hidden bg-black font-sans text-white">
      <canvas
        ref={canvasRef}
        className="block w-full h-full"
      />

      {/* UI Overlay */}
      <AnimatePresence>
        {gameState === 'START' && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 flex items-center justify-center bg-black/60 backdrop-blur-sm"
          >
            <div className="w-full max-w-md p-8 rounded-3xl bg-white/5 border border-white/10 shadow-2xl backdrop-blur-xl text-center">
              <div className="mb-6 flex justify-center">
                <div className="p-4 rounded-full bg-cyan-500/20 shadow-[0_0_30px_rgba(6,182,212,0.5)]">
                  <Zap className="w-12 h-12 text-cyan-400" />
                </div>
              </div>
              <h1 className="text-4xl font-black tracking-tighter mb-2 bg-gradient-to-r from-cyan-400 to-purple-500 bg-clip-text text-transparent">
                NEON COSMIC DASH
              </h1>
              <p className="text-white/60 mb-8 text-sm uppercase tracking-widest">Navigate the Void</p>
              
              <div className="space-y-4">
                <div className="relative">
                  <User className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-white/40" />
                  <input
                    type="text"
                    placeholder="ENTER NICKNAME"
                    value={nickname}
                    onChange={(e) => setNickname(e.target.value.toUpperCase())}
                    className="w-full bg-white/5 border border-white/10 rounded-xl py-4 pl-12 pr-4 text-center focus:outline-none focus:border-cyan-500 transition-colors tracking-widest"
                    maxLength={12}
                  />
                </div>
                <button
                  disabled={!nickname || !isAuthReady}
                  onClick={() => setGameState('PLAYING')}
                  className="w-full py-4 bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 disabled:cursor-not-allowed text-black font-bold rounded-xl transition-all transform hover:scale-[1.02] active:scale-95 flex items-center justify-center gap-2"
                >
                  <Play className="w-5 h-5 fill-current" />
                  START MISSION
                </button>
                {!isFirebaseEnabled && (
                  <p className="text-[10px] text-white/30 uppercase tracking-widest">Running in Offline Mode (No Leaderboard)</p>
                )}
              </div>

              <div className="mt-8 pt-8 border-t border-white/10">
                <p className="text-xs text-white/40 mb-4 uppercase tracking-widest">Controls: WASD or ARROWS</p>
              </div>
            </div>
          </motion.div>
        )}

        {gameState === 'GAMEOVER' && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 flex items-center justify-center bg-black/80 backdrop-blur-md"
          >
            <div className="w-full max-w-md p-8 rounded-3xl bg-white/5 border border-white/10 shadow-2xl backdrop-blur-xl text-center">
              <h2 className="text-5xl font-black text-red-500 mb-2 tracking-tighter">MISSION FAILED</h2>
              <p className="text-white/60 mb-8 uppercase tracking-widest">The void claimed your core</p>
              
              <div className="mb-8">
                <p className="text-white/40 text-xs uppercase tracking-widest mb-1">Final Score</p>
                <p className="text-6xl font-black text-white">{score}</p>
              </div>

              <button
                onClick={() => setGameState('PLAYING')}
                className="w-full py-4 bg-white text-black font-bold rounded-xl transition-all transform hover:scale-[1.02] active:scale-95 flex items-center justify-center gap-2 mb-4"
              >
                <RotateCcw className="w-5 h-5" />
                TRY AGAIN
              </button>
              
              <button
                onClick={() => setGameState('START')}
                className="w-full py-4 bg-white/5 border border-white/10 text-white font-bold rounded-xl transition-all hover:bg-white/10"
              >
                MAIN MENU
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Leaderboard Widget */}
      <div className="absolute top-6 right-6 w-64 p-4 rounded-2xl bg-black/40 border border-white/10 backdrop-blur-md">
        <div className="flex items-center gap-2 mb-4">
          <Trophy className="w-4 h-4 text-yellow-400" />
          <h3 className="text-xs font-bold uppercase tracking-widest text-white/80">Global Top 5</h3>
        </div>
        <div className="space-y-2">
          {leaderboard.length > 0 ? leaderboard.map((entry, i) => (
            <div key={entry.id} className="flex items-center justify-between text-sm">
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-mono text-white/30">{i + 1}</span>
                <span className="font-medium truncate max-w-[100px]">{entry.nickname}</span>
              </div>
              <span className="font-mono text-cyan-400">{entry.score}</span>
            </div>
          )) : (
            <p className="text-[10px] text-white/30 uppercase tracking-widest text-center py-2">Loading scores...</p>
          )}
        </div>
      </div>
    </div>
  );
}
