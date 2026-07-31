const { EventEmitter } = require('events');
const { monitoring } = require('./monitoring');

// ---------------------------------------------------------------------------
// Typed event registry — single source of truth for all cross-plugin events.
// Plugins must import and use these constants instead of raw strings.
// Adding a new event here is the only change needed to make it available.
// ---------------------------------------------------------------------------
const Events = Object.freeze({
  // Profile & identity
  PROFILE_VIEWED:         'profile.viewed',
  BADGE_EARNED:           'profile.badge_earned',   // {userId, guildId, badgeId, label, icon, source}

  // Locket
  LOCKET_PHOTO_SYNCED:    'locket.photo_synced',

  // System
  PLUGIN_READY:           'system.plugin_ready',    // {pluginName}
  PLUGIN_ERROR:           'system.plugin_error',    // {pluginName, error}
});

/**
 * System-wide event bus for plugin communication
 * Extends EventEmitter with logging and monitoring
 */
class SystemEventBus extends EventEmitter {
  constructor() {
    super();
    this.eventStats = new Map();
    this.setMaxListeners(100); // Allow many listeners
  }

  /**
   * Emit an event with automatic logging.
   * Warns if the event name is not in the typed Events registry so typos are
   * caught at development time rather than silently producing no-op emits.
   */
  emit(eventName, data = {}) {
    // Warn on unknown events (dev-time guard — not a hard error)
    const knownEvents = new Set(Object.values(Events));
    if (!knownEvents.has(eventName)) {
      monitoring.warn(`[EventBus] Unknown event emitted: "${eventName}". Add it to Events in eventBus.js.`, {
        event: eventName,
      });
    }

    // Track stats
    const stats = this.eventStats.get(eventName) || { count: 0, lastEmitted: null };
    stats.count++;
    stats.lastEmitted = new Date().toISOString();
    this.eventStats.set(eventName, stats);

    // Log to monitoring (at debug level)
    monitoring.debug(`Event emitted: ${eventName}`, { 
      event: eventName,
      hasData: !!data,
      listeners: this.listenerCount(eventName)
    });

    return super.emit(eventName, data);
  }

  /**
   * Subscribe to an event with automatic error handling
   */
  on(eventName, listener) {
    const wrappedListener = async (data) => {
      try {
        await listener(data);
      } catch (err) {
        monitoring.error(`Event listener failed for ${eventName}`, {
          event: eventName,
          error: err.message
        });
      }
    };

    return super.on(eventName, wrappedListener);
  }

  /**
   * Get statistics for events
   */
  getStats(eventName = null) {
    if (eventName) {
      return this.eventStats.get(eventName);
    }
    return Object.fromEntries(this.eventStats);
  }

  /**
   * List all active event names
   */
  getEventNames() {
    return super.eventNames();
  }
}

// Singleton instance
const eventBus = new SystemEventBus();

module.exports = { eventBus, SystemEventBus, Events };