export type BotHealth = {
  status: 'ok' | 'degraded' | 'down';
  version?: string;
  uptimeSec?: number;
};

export type BotUser = {
  id: string;
  platform: 'telegram' | 'whatsapp' | 'web' | string;
  displayName?: string;
  username?: string;
  phone?: string;
  chatId?: string;
  metadata?: Record<string, unknown>;
  createdAt?: string; // ISO
};

export type BotDialog = {
  id: string;
  userId: string;
  conversationId?: string; // chatId пользователя для вебхуков
  lastMessageAt?: string; // ISO
  title?: string;
  metadata?: Record<string, unknown>;
};

export type BotMessage = {
  id: string;
  dialogId: string;
  userId: string;
  role: 'human' | 'ai' | 'system';
  content: string;
  timestamp: string; // ISO
  metadata?: Record<string, unknown>;
};

export type BotListResponse<T> = {
  items: T[];
  total: number;
};

export type BotConfig = Record<string, unknown>;

export type ApiError = {
  statusCode: number;
  message: string | string[];
  error?: string;
};

export type RestartResponse = {
  status: 'ok' | 'restarting' | 'unsupported' | 'error';
  message: string;
};

export type UsersQueryParams = {
  limit?: number;
  offset?: number;
  query?: string;
};

export type DialogsQueryParams = {
  limit?: number;
  offset?: number;
  userId?: string;
};

export type MessagesQueryParams = {
  limit?: number;
  beforeId?: string;
  afterId?: string;
};
