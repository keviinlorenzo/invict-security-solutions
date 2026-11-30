import { BonoSuggestedAction } from './bonoAiService';

export interface BonoMessage {
  id: string;
  sender: 'bono' | 'user';
  text: string;
  timestamp: string;
  modelLabel?: string;
  sourceGrounding?: string[];
  suggestedAction?: BonoSuggestedAction;
}

export interface BonoDailySession {
  id: string; // e.g. "session_2026-11-30" or "session_2026-11-30_1732968000"
  dateKey: string; // "YYYY-MM-DD"
  dateDisplay: string; // e.g. "Lunes, 30 de noviembre de 2026"
  createdAt: number;
  lastUpdatedAt: number;
  messages: BonoMessage[];
  messageCount: number;
  previewText: string;
}

const STORAGE_PREFIX_ACTIVE_DATE = 'bono_active_date_';
const STORAGE_PREFIX_CHAT = 'bono_chat_';
const STORAGE_PREFIX_HISTORY = 'bono_history_';

/**
 * Returns the current date key in local time formatted as "YYYY-MM-DD"
 */
export function getTodayDateKey(): string {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Formats a "YYYY-MM-DD" date key into human-friendly Spanish
 */
export function formatDateDisplay(dateKey: string): string {
  try {
    const [y, m, d] = dateKey.split('-').map(Number);
    if (!y || !m || !d) return dateKey;
    const date = new Date(y, m - 1, d, 12, 0, 0);

    const todayKey = getTodayDateKey();
    if (dateKey === todayKey) {
      return `Hoy · ${date.toLocaleDateString('es-AR', { day: 'numeric', month: 'long', year: 'numeric' })}`;
    }

    // Check if it's yesterday
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const yYear = yesterday.getFullYear();
    const yMonth = String(yesterday.getMonth() + 1).padStart(2, '0');
    const yDay = String(yesterday.getDate()).padStart(2, '0');
    const yesterdayKey = `${yYear}-${yMonth}-${yDay}`;

    if (dateKey === yesterdayKey) {
      return `Ayer · ${date.toLocaleDateString('es-AR', { day: 'numeric', month: 'long', year: 'numeric' })}`;
    }

    // Capitalize first letter of day name
    const formatted = date.toLocaleDateString('es-AR', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
    return formatted.charAt(0).toUpperCase() + formatted.slice(1);
  } catch {
    return dateKey;
  }
}

/**
 * Generates initial default welcome message for a fresh session
 */
export function buildBonoWelcomeMessage(userName: string): BonoMessage {
  const firstName = userName ? userName.split(' ')[0] : 'compañero';
  return {
    id: `msg-welcome-${Date.now()}`,
    sender: 'bono',
    text: `¡Hola, ${firstName}! Soy **BONO**, tu compañero de trabajo en INVICT Security Solutions.\n\nEstoy aquí para acompañarte en la jornada de hoy. Puedes consultarme:\n• Cómo registrar tareas y rendición de gastos operativos.\n• Tus recordatorios y plazos de entrega próximos a vencer.\n• Dudas sobre procesos, tareas asignadas y funciones de cada puesto.\n• Investigaciones y consultas normativas (convenio UPSRA, normativas laborales, etc.).\n\n¿En qué te puedo dar una mano hoy?`,
    timestamp: new Date().toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' }),
  };
}

/**
 * Extracts a concise preview snippet from a list of messages (prefers first user query or last exchange)
 */
export function extractSessionPreview(messages: BonoMessage[]): string {
  if (!messages || messages.length === 0) return 'Sin mensajes';

  // Find first user question
  const firstUserMsg = messages.find(m => m.sender === 'user');
  if (firstUserMsg && firstUserMsg.text.trim()) {
    const text = firstUserMsg.text.replace(/\[rol:[^\]]+\]/gi, '').trim();
    return text.length > 90 ? text.slice(0, 90) + '...' : text;
  }

  // Fallback to last non-welcome message
  const lastMsg = [...messages].reverse().find(m => !m.id.startsWith('msg-welcome'));
  if (lastMsg && lastMsg.text.trim()) {
    const text = lastMsg.text.trim();
    return text.length > 90 ? text.slice(0, 90) + '...' : text;
  }

  return 'Conversación iniciada';
}

/**
 * Loads all archived sessions for a given user from localStorage
 */
export function loadBonoHistory(userId: string): BonoDailySession[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX_HISTORY}${userId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    // Sort descending: newest sessions first
    return parsed.sort((a, b) => (b.lastUpdatedAt || b.createdAt || 0) - (a.lastUpdatedAt || a.createdAt || 0));
  } catch (e) {
    console.warn('Error loading Bono history:', e);
    return [];
  }
}

/**
 * Saves all archived sessions for a given user
 */
export function saveBonoHistory(userId: string, sessions: BonoDailySession[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(`${STORAGE_PREFIX_HISTORY}${userId}`, JSON.stringify(sessions));
  } catch (e) {
    console.warn('Error saving Bono history:', e);
  }
}

/**
 * Archives a specific session into history if it contains actual user interactions
 */
export function archiveBonoSession(
  userId: string,
  dateKey: string,
  messages: BonoMessage[],
  customId?: string
): BonoDailySession | null {
  if (!messages || messages.length === 0) return null;

  // Only archive if there is at least one message sent by the user or more than the welcome message
  const hasUserInteraction = messages.some(m => m.sender === 'user');
  if (!hasUserInteraction && messages.length <= 1) {
    return null;
  }

  const existingHistory = loadBonoHistory(userId);
  const sessionId = customId || `session_${dateKey}`;
  const now = Date.now();

  const newSession: BonoDailySession = {
    id: sessionId,
    dateKey,
    dateDisplay: formatDateDisplay(dateKey),
    createdAt: now,
    lastUpdatedAt: now,
    messages: [...messages],
    messageCount: messages.length,
    previewText: extractSessionPreview(messages),
  };

  // Replace existing session for this id if already archived, or prepend
  const filtered = existingHistory.filter(s => s.id !== sessionId);
  const updatedHistory = [newSession, ...filtered].slice(0, 100); // keep up to 100 past sessions

  saveBonoHistory(userId, updatedHistory);
  return newSession;
}

/**
 * Checks if the current day has changed. If so, automatically archives yesterday's session
 * and initializes a fresh, clean conversation for today!
 */
export function checkAndRenewDailyBonoSession(
  userId: string,
  userName: string
): {
  messages: BonoMessage[];
  activeDateKey: string;
  renewed: boolean;
} {
  const todayKey = getTodayDateKey();
  if (typeof window === 'undefined') {
    return {
      messages: [buildBonoWelcomeMessage(userName)],
      activeDateKey: todayKey,
      renewed: false,
    };
  }

  const savedActiveDate = localStorage.getItem(`${STORAGE_PREFIX_ACTIVE_DATE}${userId}`);
  const savedChatRaw = localStorage.getItem(`${STORAGE_PREFIX_CHAT}${userId}`);

  let currentMessages: BonoMessage[] = [];
  if (savedChatRaw) {
    try {
      currentMessages = JSON.parse(savedChatRaw);
    } catch {
      currentMessages = [];
    }
  }

  // Case 1: First time ever using Bono or no active date saved
  if (!savedActiveDate) {
    localStorage.setItem(`${STORAGE_PREFIX_ACTIVE_DATE}${userId}`, todayKey);

    // If there were already messages from earlier versions, check if they need archiving
    if (currentMessages.length > 0 && currentMessages.some(m => m.sender === 'user')) {
      // Archive existing previous chat under previous date
      archiveBonoSession(userId, 'anterior', currentMessages, `session_migrated_${Date.now()}`);
      // Start today clean
      const freshMessages = [buildBonoWelcomeMessage(userName)];
      localStorage.setItem(`${STORAGE_PREFIX_CHAT}${userId}`, JSON.stringify(freshMessages));
      return {
        messages: freshMessages,
        activeDateKey: todayKey,
        renewed: true,
      };
    }

    const initialMessages = currentMessages.length > 0 ? currentMessages : [buildBonoWelcomeMessage(userName)];
    localStorage.setItem(`${STORAGE_PREFIX_CHAT}${userId}`, JSON.stringify(initialMessages));
    return {
      messages: initialMessages,
      activeDateKey: todayKey,
      renewed: false,
    };
  }

  // Case 2: Date has changed! (A new day has arrived)
  if (savedActiveDate !== todayKey) {
    // 1. Archive the previous day's conversation into history
    if (currentMessages.length > 0) {
      archiveBonoSession(userId, savedActiveDate, currentMessages);
    }

    // 2. Start a fresh conversation for today
    const freshMessages = [buildBonoWelcomeMessage(userName)];
    localStorage.setItem(`${STORAGE_PREFIX_ACTIVE_DATE}${userId}`, todayKey);
    localStorage.setItem(`${STORAGE_PREFIX_CHAT}${userId}`, JSON.stringify(freshMessages));

    return {
      messages: freshMessages,
      activeDateKey: todayKey,
      renewed: true,
    };
  }

  // Case 3: Same day, continue active conversation
  if (currentMessages.length === 0) {
    currentMessages = [buildBonoWelcomeMessage(userName)];
    localStorage.setItem(`${STORAGE_PREFIX_CHAT}${userId}`, JSON.stringify(currentMessages));
  }

  return {
    messages: currentMessages,
    activeDateKey: todayKey,
    renewed: false,
  };
}

/**
 * Deletes a session from history
 */
export function deleteBonoHistorySession(userId: string, sessionId: string): BonoDailySession[] {
  const current = loadBonoHistory(userId);
  const updated = current.filter(s => s.id !== sessionId);
  saveBonoHistory(userId, updated);
  return updated;
}
