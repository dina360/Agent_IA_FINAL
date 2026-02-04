/**
 * WebSocket Manager (Socket.IO) — AGID
 * - Connexion temps réel au backend Flask-SocketIO
 * - Émet des callbacks: onConnect, onDisconnect, onUpdate
 * - Fallback: le dashboard.js fait déjà un refresh HTTP si WS down
 */

class WebSocketManager {
  constructor() {
    // ⚠️ Doit correspondre à ton serveur SocketIO:
    // socketio.run(app, host='0.0.0.0', port=5000)
    this.socketUrl = "http://localhost:5000";

    this.socket = null;
    this.isConnected = false;

    // Callbacks
    this.handlers = {
      onConnect: [],
      onDisconnect: [],
      onUpdate: [],
      onServerHello: [],
      onError: [],
    };
  }

  connect() {
    try {
      if (typeof io === "undefined") {
        console.error("❌ Socket.IO client non chargé. Vérifie le script CDN socket.io dans index.html");
        return;
      }

      // Créer la connexion
      this.socket = io(this.socketUrl, {
        transports: ["websocket", "polling"],
        reconnection: true,
        reconnectionAttempts: Infinity,
        reconnectionDelay: 1000,
        reconnectionDelayMax: 5000,
        timeout: 20000,
      });

      // Events
      this.socket.on("connect", () => {
        this.isConnected = true;
        console.log("✅ WebSocket connecté:", this.socket.id);
        this._emit("onConnect", { socketId: this.socket.id });

        // Optionnel: demander une MAJ immédiate
        this.requestUpdate();
      });

      this.socket.on("disconnect", (reason) => {
        this.isConnected = false;
        console.warn("⚠️ WebSocket déconnecté:", reason);
        this._emit("onDisconnect", { reason });
      });

      // Message serveur de bienvenue
      this.socket.on("connection_response", (payload) => {
        console.log("📩 Serveur:", payload);
        this._emit("onServerHello", payload);
      });

      // Ton event temps réel principal
      this.socket.on("dashboard_update", (data) => {
        // data = {kpis, alerts, zones, bin_stats, timestamp}
        this._emit("onUpdate", data);
      });

      this.socket.on("connect_error", (err) => {
        this.isConnected = false;
        console.error("❌ Erreur connexion WS:", err?.message || err);
        this._emit("onError", err);
      });

      this.socket.on("error", (err) => {
        console.error("❌ WS error:", err);
        this._emit("onError", err);
      });
    } catch (e) {
      console.error("❌ Impossible d'initialiser WebSocket:", e);
    }
  }

  disconnect() {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
      this.isConnected = false;
    }
  }

  requestUpdate() {
    if (!this.socket || !this.isConnected) return;
    // côté serveur: @socketio.on('request_update')
    this.socket.emit("request_update", { reason: "client_request" });
  }

  on(eventName, callback) {
    if (!this.handlers[eventName]) {
      console.warn("⚠️ Event inconnu:", eventName);
      return;
    }
    this.handlers[eventName].push(callback);
  }

  _emit(eventName, payload) {
    const list = this.handlers[eventName] || [];
    list.forEach((cb) => {
      try {
        cb(payload);
      } catch (e) {
        console.error("❌ Erreur callback", eventName, e);
      }
    });
  }

  getConnectionStatus() {
    return {
      isConnected: this.isConnected,
      socketId: this.socket?.id || null,
    };
  }
}

window.WebSocketManager = WebSocketManager;
console.log("✅ Module WebSocket chargé");
