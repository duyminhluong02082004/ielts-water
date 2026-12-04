import { Global, Injectable, Module } from "@nestjs/common";

/**
 * ADM-01 — "this person's sessions were just revoked" (suspension, ban). Lets
 * long-lived connections (the Arena's sockets) drop at once instead of living
 * on until they reconnect. A tiny in-process bus so the admin code does not
 * import the Arena, and the Arena does not import the admin code.
 */
@Injectable()
export class UserSessionEvents {
  private readonly listeners: ((userId: string) => void)[] = [];

  onRevoked(listener: (userId: string) => void): void {
    this.listeners.push(listener);
  }

  revoked(userId: string): void {
    for (const listener of this.listeners) {
      try {
        listener(userId);
      } catch {
        // A listener failing must not undo the suspension that triggered it.
      }
    }
  }
}

@Global()
@Module({ providers: [UserSessionEvents], exports: [UserSessionEvents] })
export class SessionEventsModule {}
