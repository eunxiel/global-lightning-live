import { Server as HttpServer } from 'node:http';
import { WebSocket, WebSocketServer } from 'ws';
import { BBox, WSServerMessage } from '../types/lightning.js';
import { logger } from '../utils/logger.js';
import { DataUpdateEvent, LightningDataService } from './LightningDataService.js';

interface TrackedSocket extends WebSocket {
  isAlive?: boolean;
}

export class LightningWebSocketService {
  private wss: WebSocketServer;
  private heartbeatTimer: NodeJS.Timeout;

  constructor(server: HttpServer, private readonly dataService: LightningDataService) {
    this.wss = new WebSocketServer({ server, path: '/ws' });

    this.wss.on('connection', (ws: TrackedSocket) => {
      ws.isAlive = true;
      this.dataService.setActiveClients(this.wss.clients.size);
      logger.info('WebSocket client connected', { clients: this.wss.clients.size });

      // Send immediate snapshot
      const snapshot = this.dataService.getSnapshot();
      this.send(ws, {
        type: 'snapshot',
        strikes: snapshot.strikes,
        status: snapshot.status,
        stats: snapshot.stats,
      });

      ws.on('pong', () => {
        ws.isAlive = true;
      });

      ws.on('message', (raw) => {
        try {
          const msg = JSON.parse(raw.toString()) as {
            type?: string;
            bbox?: BBox;
            lat?: number;
            lon?: number;
            radiusKm?: number;
          };
          if (msg.type === 'ping') {
            this.send(ws, { type: 'pong', serverTimeMs: Date.now() });
          } else if (msg.type === 'viewport' && msg.bbox) {
            this.dataService.setViewportBbox(msg.bbox);
          } else if (
            msg.type === 'focus_location' &&
            typeof msg.lat === 'number' &&
            typeof msg.lon === 'number'
          ) {
            this.dataService.setMonitoringFocus(msg.lat, msg.lon, msg.radiusKm);
          }
        } catch {
          // Ignore malformed client frames
        }
      });

      ws.on('close', () => {
        this.dataService.setActiveClients(this.wss.clients.size);
        logger.debug('WebSocket client disconnected', { clients: this.wss.clients.size });
      });
    });

    this.dataService.on('update', (evt: DataUpdateEvent) => {
      this.broadcast({
        type: 'strikes_batch',
        strikes: evt.inserted,
        removedCount: evt.removedCount,
        status: evt.status,
        stats: evt.stats,
      });
    });

    this.dataService.on('status', (payload: { status: ReturnType<LightningDataService['getStatus']>; stats: ReturnType<LightningDataService['getStats']> }) => {
      this.broadcast({
        type: 'status',
        status: payload.status,
        stats: payload.stats,
      });
    });

    this.dataService.on('reset', (snapshot: ReturnType<LightningDataService['getSnapshot']>) => {
      this.broadcast({
        type: 'snapshot',
        strikes: snapshot.strikes,
        status: snapshot.status,
        stats: snapshot.stats,
      });
    });

    this.heartbeatTimer = setInterval(() => {
      for (const client of this.wss.clients as Set<TrackedSocket>) {
        if (client.isAlive === false) {
          client.terminate();
          continue;
        }
        client.isAlive = false;
        client.ping();
      }
      this.dataService.setActiveClients(this.wss.clients.size);
    }, 25000);
  }

  private send(ws: WebSocket, message: WSServerMessage): void {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(message));
    }
  }

  private broadcast(message: WSServerMessage): void {
    if (this.wss.clients.size === 0) return;
    const serialized = JSON.stringify(message);
    for (const client of this.wss.clients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(serialized);
      }
    }
  }

  close(): void {
    clearInterval(this.heartbeatTimer);
    this.wss.close();
  }
}
