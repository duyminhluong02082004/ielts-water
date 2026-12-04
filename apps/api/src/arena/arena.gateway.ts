import { Inject, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import {
  ConnectedSocket,
  MessageBody,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
  type OnGatewayConnection,
  type OnGatewayDisconnect,
  type OnGatewayInit,
} from "@nestjs/websockets";
import type { Request } from "express";
import type { Server, Socket } from "socket.io";
import { UserSessionEvents } from "../common/session-events";
import { z } from "zod";
import { AUTHENTICATED_USER_PROVIDER, type AuthenticatedUser, type AuthenticatedUserProvider } from "../auth/current-user";
import { allowedWebOrigins, type Env } from "../config/env.schema";
import { ArenaError, ArenaService } from "./arena.service";

const Mode = z.enum(["VOCAB_DUEL", "GAP_FILL"]);
const QueueSchema = z.object({ mode: Mode }).strict();
const AnswerSchema = z.object({ matchId: z.uuid(), index: z.number().int().min(0).max(50), choice: z.number().int().min(0).max(10) }).strict();
const MatchSchema = z.object({ matchId: z.uuid() }).strict();

type Ack = { ok: true; [key: string]: unknown } | { ok: false; code: string; message: string };

/**
 * ARN-01 — the Arena's realtime channel, socket.io at /api/v1/arena/socket
 * (under the API prefix, so the website's same-origin proxy carries it).
 *
 * Who is connecting comes from the session cookie on the handshake, as for
 * every HTTP route; a connection from a page on another origin is refused
 * (the same rule as CsrfOriginGuard), so no other site can open a socket
 * with a learner's cookie. Every message is validated; the engine decides
 * everything else.
 */
// No trailing slash on the path: the website's proxy (Next.js) strips it before forwarding.
@WebSocketGateway({ path: "/api/v1/arena/socket", addTrailingSlash: false, cors: { origin: true, credentials: true } })
export class ArenaGateway implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer() server!: Server;
  private readonly log = new Logger("ArenaGateway");

  constructor(
    private readonly arena: ArenaService,
    private readonly config: ConfigService<Env, true>,
    @Inject(AUTHENTICATED_USER_PROVIDER) private readonly users: AuthenticatedUserProvider,
    private readonly sessionEvents: UserSessionEvents,
  ) {}

  afterInit() {
    // ADM-01: a suspended or banned person's sockets close at once.
    this.sessionEvents.onRevoked((userId) => this.server.in(`user:${userId}`).disconnectSockets(true));
    this.arena.setEmitter({
      toUser: (userId, event, payload) => this.server.to(`user:${userId}`).emit(event, payload),
      toMatch: (matchId, event, payload) => this.server.to(`match:${matchId}`).emit(event, payload),
      joinMatch: (userId, matchId) => this.server.in(`user:${userId}`).socketsJoin(`match:${matchId}`),
    });
  }

  /**
   * Authentication is asynchronous, and a client may send its first message the
   * moment it is connected: every handler awaits this, so nothing is handled as
   * anonymous while the cookie is still being checked.
   */
  handleConnection(socket: Socket) {
    socket.data.ready = this.authenticate(socket);
    return socket.data.ready;
  }

  private async authenticate(socket: Socket): Promise<AuthenticatedUser | null> {
    const origin = socket.handshake.headers.origin;
    const allowed = allowedWebOrigins({
      WEB_APP_ORIGIN: this.config.get("WEB_APP_ORIGIN", { infer: true }),
      EXTRA_WEB_ORIGINS: this.config.get("EXTRA_WEB_ORIGINS", { infer: true }) ?? [],
    });
    if (typeof origin === "string" && origin.length > 0 && !allowed.includes(origin)) {
      socket.emit("arena:error", { code: "ORIGIN_NOT_ALLOWED", message: "This page may not open the Arena." });
      socket.disconnect(true);
      return null;
    }
    const user = await this.users.resolve({ headers: socket.handshake.headers } as Request).catch(() => null);
    if (!user) {
      socket.emit("arena:error", { code: "UNAUTHENTICATED", message: "Sign in to play." });
      socket.disconnect(true);
      return null;
    }
    socket.data.user = user;
    await socket.join(`user:${user.id}`);
    socket.emit("arena:ready", { userId: user.id });
    const state = this.arena.resume(user.id);
    if (state) socket.emit("match:state", state);
    return user;
  }

  async handleDisconnect(socket: Socket) {
    const user = socket.data.user as AuthenticatedUser | undefined;
    if (!user) return;
    // Another tab may still be connected for the same learner.
    const others = await this.server.in(`user:${user.id}`).fetchSockets();
    if (others.length === 0) this.arena.disconnected(user.id);
  }

  @SubscribeMessage("queue:join")
  joinQueue(@ConnectedSocket() socket: Socket, @MessageBody() body: unknown): Promise<Ack> {
    return this.handle(socket, QueueSchema, body, async (user, input) => ({ ok: true, ...(await this.arena.joinQueue(user.id, input.mode)) }));
  }

  @SubscribeMessage("queue:leave")
  async leaveQueue(@ConnectedSocket() socket: Socket): Promise<Ack> {
    const user = (await socket.data.ready) as AuthenticatedUser | null;
    if (!user) return { ok: false, code: "UNAUTHENTICATED", message: "Sign in to play." };
    return { ok: true, left: this.arena.leaveQueue(user.id) };
  }

  @SubscribeMessage("practice:start")
  practice(@ConnectedSocket() socket: Socket, @MessageBody() body: unknown): Promise<Ack> {
    return this.handle(socket, QueueSchema, body, async (user, input) => ({ ok: true, matchId: await this.arena.practice(user.id, input.mode) }));
  }

  @SubscribeMessage("match:answer")
  answer(@ConnectedSocket() socket: Socket, @MessageBody() body: unknown): Promise<Ack> {
    return this.handle(socket, AnswerSchema, body, async (user, input) => ({ ok: true, ...(await this.arena.answer(user.id, input.matchId, input.index, input.choice)) }));
  }

  @SubscribeMessage("match:forfeit")
  forfeit(@ConnectedSocket() socket: Socket, @MessageBody() body: unknown): Promise<Ack> {
    return this.handle(socket, MatchSchema, body, async (user, input) => {
      await this.arena.forfeit(user.id, input.matchId);
      return { ok: true };
    });
  }

  private async handle<T>(socket: Socket, schema: z.ZodType<T>, body: unknown, run: (user: AuthenticatedUser, input: T) => Promise<Ack>): Promise<Ack> {
    const user = (await socket.data.ready) as AuthenticatedUser | null;
    if (!user) return { ok: false, code: "UNAUTHENTICATED", message: "Sign in to play." };
    const parsed = schema.safeParse(body);
    if (!parsed.success) return { ok: false, code: "VALIDATION_FAILED", message: "The message was not understood." };
    try {
      return await run(user, parsed.data);
    } catch (error) {
      if (error instanceof ArenaError) return { ok: false, code: error.code, message: error.message };
      this.log.error(String(error));
      return { ok: false, code: "INTERNAL", message: "Something went wrong." };
    }
  }
}
