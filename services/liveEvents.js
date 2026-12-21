// Refresh hints contain no message body, account details or identifiers.
// Persistence and authorization are always checked by the JSON endpoints.
class LiveEvents {
    constructor({ maxClients = 250, perUser = 4 } = {}) {
        this.clients = new Map(); this.total = 0; this.maxClients = maxClients; this.perUser = perUser;
    }
    subscribe(userId, res) {
        const id = String(userId), peers = this.clients.get(id) || new Set();
        if (this.total >= this.maxClients || peers.size >= this.perUser) return null;
        peers.add(res); this.clients.set(id, peers); this.total++;
        return () => {
            if (!peers.delete(res)) return;
            this.total--;
            if (!peers.size) this.clients.delete(id);
        };
    }
    publish(...userIds) {
        for (const id of new Set(userIds.map(String))) {
            for (const response of this.clients.get(id) || []) {
                if (!response.destroyed && !response.writableEnded) {
                    // Slow clients are closed instead of building an unbounded write queue.
                    if (!response.write('event: refresh\ndata: {}\n\n')) response.end();
                }
            }
        }
    }
}
const live = new LiveEvents();
module.exports = { LiveEvents, live };
