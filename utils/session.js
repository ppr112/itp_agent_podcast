// In-memory session store
// For production, replace with Supabase or Redis
const sessions = new Map();

function getSession(userId) {
  if (!sessions.has(userId)) {
    sessions.set(userId, { state: 'idle' });
  }
  return sessions.get(userId);
}

function setSession(userId, data) {
  sessions.set(userId, { ...getSession(userId), ...data });
}

function clearSession(userId) {
  sessions.set(userId, { state: 'idle' });
}

module.exports = { getSession, setSession, clearSession };
