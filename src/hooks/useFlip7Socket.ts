import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ClientMessage,
  GameEvent,
  ReactionId,
  RoomStatePublic,
  ServerMessage,
  TargetScoreOption,
} from '../shared/types';
import { soundEngine } from '../lib/sound';

const SESSION_KEY = 'flip7_active_session_v1';
const NAME_KEY = 'flip7_player_name_v1';

interface StoredSession {
  code: string;
  playerId: string;
  sessionToken: string;
  name: string;
}

export interface LiveReaction {
  id: string;
  playerId: string;
  playerName: string;
  reactionId: ReactionId;
  createdAt: number;
}

export type ConnectionStatus = 'connecting' | 'connected' | 'reconnecting';

function loadStoredSession(): StoredSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredSession;
    if (parsed?.code && parsed?.sessionToken && parsed?.playerId) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function saveStoredSession(session: StoredSession | null): void {
  try {
    if (!session) {
      localStorage.removeItem(SESSION_KEY);
    } else {
      localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    }
  } catch {
    // ignore storage restrictions
  }
}

export function loadSavedPlayerName(): string {
  try {
    return localStorage.getItem(NAME_KEY) ?? '';
  } catch {
    return '';
  }
}

export function savePlayerName(name: string): void {
  try {
    localStorage.setItem(NAME_KEY, name);
  } catch {
    // ignore storage restrictions
  }
}

export function useFlip7Socket() {
  const [connectionStatus, setConnectionStatus] =
    useState<ConnectionStatus>('connecting');
  const [roomState, setRoomState] = useState<RoomStatePublic | null>(null);
  const [playerId, setPlayerId] = useState<string | null>(
    () => loadStoredSession()?.playerId ?? null
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [infoNotice, setInfoNotice] = useState<string | null>(null);
  const [reactions, setReactions] = useState<LiveReaction[]>([]);
  const [clockOffsetMs, setClockOffsetMs] = useState<number>(0);

  const wsRef = useRef<WebSocket | null>(null);
  const sessionRef = useRef<StoredSession | null>(loadStoredSession());
  const pendingOutboundRef = useRef<ClientMessage | null>(null);
  const reconnectAttemptRef = useRef(0);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pingIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const lastPongAtRef = useRef<number>(Date.now());
  const lastEventIdRef = useRef<string | null>(null);

  const clearError = useCallback(() => setErrorMessage(null), []);
  const clearNotice = useCallback(() => setInfoNotice(null), []);

  const triggerEventSound = useCallback((event?: GameEvent) => {
    if (!event || event.id === lastEventIdRef.current) return;
    lastEventIdRef.current = event.id;

    switch (event.type) {
      case 'draw':
      case 'deal':
      case 'flip_three_step':
        soundEngine.cardFlip();
        break;
      case 'stay':
        soundEngine.stay();
        break;
      case 'bust':
      case 'vote_skip_eliminated':
        soundEngine.bust();
        break;
      case 'freeze':
        soundEngine.freeze();
        break;
      case 'second_chance_saved':
      case 'second_chance_passed':
        soundEngine.secondChance();
        break;
      case 'flip_7':
      case 'game_over':
        soundEngine.flip7Fanfare();
        break;
      default:
        break;
    }
  }, []);

  const sendRaw = useCallback((msg: ClientMessage) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
      return true;
    }
    pendingOutboundRef.current = msg;
    return false;
  }, []);

  const connect = useCallback(() => {
    if (reconnectTimerRef.current) {
      clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }

    const existing = wsRef.current;
    if (
      existing &&
      (existing.readyState === WebSocket.OPEN ||
        existing.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws`;

    setConnectionStatus(
      reconnectAttemptRef.current > 0 ? 'reconnecting' : 'connecting'
    );

    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onopen = () => {
      reconnectAttemptRef.current = 0;
      lastPongAtRef.current = Date.now();
      setConnectionStatus('connected');
      setErrorMessage(null);

      // Flush queued create/join message or auto-reconnect active session
      if (pendingOutboundRef.current) {
        ws.send(JSON.stringify(pendingOutboundRef.current));
        pendingOutboundRef.current = null;
      } else if (sessionRef.current) {
        ws.send(
          JSON.stringify({
            type: 'room:reconnect',
            code: sessionRef.current.code,
            sessionToken: sessionRef.current.sessionToken,
          } satisfies ClientMessage)
        );
      }
    };

    ws.onmessage = (evt) => {
      lastPongAtRef.current = Date.now();
      let msg: ServerMessage;
      try {
        msg = JSON.parse(evt.data as string) as ServerMessage;
      } catch {
        return;
      }

      if (msg.type === 'pong') {
        setClockOffsetMs(msg.serverNow - Date.now());
        return;
      }

      if (msg.type === 'session:assigned') {
        const nextSession: StoredSession = {
          code: msg.code,
          playerId: msg.playerId,
          sessionToken: msg.sessionToken,
          name: msg.name,
        };
        sessionRef.current = nextSession;
        saveStoredSession(nextSession);
        savePlayerName(msg.name);
        setPlayerId(msg.playerId);
        setErrorMessage(null);
        // Update URL query cleanly without reload so sharing or refresh keeps room code
        try {
          const url = new URL(window.location.href);
          url.searchParams.set('code', msg.code);
          window.history.replaceState({}, '', url.toString());
        } catch {
          // ignore history restrictions
        }
        return;
      }

      if (msg.type === 'room:state') {
        setClockOffsetMs(msg.state.serverNow - Date.now());
        setRoomState(msg.state);
        triggerEventSound(msg.event);
        return;
      }

      if (msg.type === 'room:reaction') {
        soundEngine.reactionPop();
        const item: LiveReaction = {
          id: msg.id,
          playerId: msg.playerId,
          playerName: msg.playerName,
          reactionId: msg.reactionId,
          createdAt: Date.now(),
        };
        setReactions((prev) => [...prev.slice(-10), item]);
        setTimeout(() => {
          setReactions((prev) => prev.filter((r) => r.id !== item.id));
        }, 2500);
        return;
      }

      if (msg.type === 'room:left') {
        sessionRef.current = null;
        saveStoredSession(null);
        setRoomState(null);
        setPlayerId(null);
        if (msg.reason) {
          setInfoNotice(msg.reason);
        }
        try {
          const url = new URL(window.location.href);
          url.searchParams.delete('code');
          window.history.replaceState({}, '', url.toString());
        } catch {
          // ignore
        }
        return;
      }

      if (msg.type === 'error') {
        setErrorMessage(msg.message);
        return;
      }
    };

    ws.onclose = () => {
      if (wsRef.current === ws) {
        wsRef.current = null;
      }
      setConnectionStatus('reconnecting');
      const delay = Math.min(4000, 500 * Math.pow(1.7, reconnectAttemptRef.current));
      reconnectAttemptRef.current += 1;
      reconnectTimerRef.current = setTimeout(() => {
        connect();
      }, delay);
    };

    ws.onerror = () => {
      // onclose will trigger automatic reconnection
    };
  }, [triggerEventSound]);

  useEffect(() => {
    connect();

    // Heartbeat ping & zombie-socket detector (catches Wi-Fi <-> 4G silent drops)
    pingIntervalRef.current = setInterval(() => {
      const ws = wsRef.current;
      if (!ws || ws.readyState !== WebSocket.OPEN) return;

      if (Date.now() - lastPongAtRef.current > 24000) {
        ws.close();
        return;
      }
      ws.send(JSON.stringify({ type: 'ping', ts: Date.now() } satisfies ClientMessage));
    }, 9000);

    const handleOnline = () => {
      reconnectAttemptRef.current = 0;
      const ws = wsRef.current;
      if (!ws || ws.readyState !== WebSocket.OPEN) {
        connect();
      } else {
        // Verify socket is genuinely alive after network switch
        ws.send(JSON.stringify({ type: 'ping', ts: Date.now() } satisfies ClientMessage));
        if (sessionRef.current) {
          ws.send(
            JSON.stringify({
              type: 'room:reconnect',
              code: sessionRef.current.code,
              sessionToken: sessionRef.current.sessionToken,
            } satisfies ClientMessage)
          );
        }
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        handleOnline();
      }
    };

    window.addEventListener('online', handleOnline);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      window.removeEventListener('online', handleOnline);
      document.removeEventListener('visibilitychange', handleVisibility);
      if (pingIntervalRef.current) clearInterval(pingIntervalRef.current);
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      if (wsRef.current) {
        wsRef.current.onclose = null;
        wsRef.current.close();
      }
    };
  }, [connect]);

  const createTable = useCallback(
    (name: string, targetScore: TargetScoreOption) => {
      setErrorMessage(null);
      setInfoNotice(null);
      savePlayerName(name.trim());
      sendRaw({ type: 'room:create', name: name.trim(), targetScore });
    },
    [sendRaw]
  );

  const joinTable = useCallback(
    (code: string, name: string) => {
      setErrorMessage(null);
      setInfoNotice(null);
      const cleanCode = code.replace(/\D/g, '').slice(0, 6);
      savePlayerName(name.trim());
      const existingToken =
        sessionRef.current?.code === cleanCode
          ? sessionRef.current.sessionToken
          : undefined;
      sendRaw({
        type: 'room:join',
        code: cleanCode,
        name: name.trim(),
        sessionToken: existingToken,
      });
    },
    [sendRaw]
  );

  const leaveTable = useCallback(() => {
    setErrorMessage(null);
    sessionRef.current = null;
    saveStoredSession(null);
    sendRaw({ type: 'room:leave' });
    setRoomState(null);
    setPlayerId(null);
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('code');
      window.history.replaceState({}, '', url.toString());
    } catch {
      // ignore
    }
  }, [sendRaw]);

  const updateSettings = useCallback(
    (targetScore: TargetScoreOption) => {
      sendRaw({ type: 'room:update_settings', targetScore });
    },
    [sendRaw]
  );

  const startGame = useCallback(() => {
    sendRaw({ type: 'game:start' });
  }, [sendRaw]);

  const nextRound = useCallback(() => {
    sendRaw({ type: 'game:next_round' });
  }, [sendRaw]);

  const playAgain = useCallback(() => {
    sendRaw({ type: 'game:play_again' });
  }, [sendRaw]);

  const hit = useCallback(() => {
    sendRaw({ type: 'game:hit' });
  }, [sendRaw]);

  const stay = useCallback(() => {
    sendRaw({ type: 'game:stay' });
  }, [sendRaw]);

  const selectTarget = useCallback(
    (targetPlayerId: string) => {
      sendRaw({ type: 'game:select_target', targetPlayerId });
    },
    [sendRaw]
  );

  const toggleSkipVote = useCallback(() => {
    sendRaw({ type: 'vote:toggle_skip' });
  }, [sendRaw]);

  const sendReaction = useCallback(
    (reactionId: ReactionId) => {
      sendRaw({ type: 'room:reaction', reactionId });
    },
    [sendRaw]
  );

  return {
    connectionStatus,
    roomState,
    playerId,
    errorMessage,
    infoNotice,
    reactions,
    clockOffsetMs,
    clearError,
    clearNotice,
    createTable,
    joinTable,
    leaveTable,
    updateSettings,
    startGame,
    nextRound,
    playAgain,
    hit,
    stay,
    selectTarget,
    toggleSkipVote,
    sendReaction,
  };
}
