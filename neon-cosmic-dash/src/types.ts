export interface ScoreEntry {
  id?: string;
  nickname: string;
  score: number;
  timestamp: number;
}

export interface GameState {
  isPlaying: boolean;
  isGameOver: boolean;
  score: number;
  nickname: string;
}

export const COLORS = {
  player: '#00f2ff',
  obstacle: '#ff0055',
  item: '#ffff00',
  backgroundStart: '#0a0a2e',
  backgroundEnd: '#1a0033',
  grid: 'rgba(0, 242, 255, 0.1)',
};
