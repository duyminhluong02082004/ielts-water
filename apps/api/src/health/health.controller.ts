import { Controller, Get } from "@nestjs/common";

/**
 * Liveness only. Must never touch PostgreSQL, Prisma, or any external
 * service — it answers "is the process up", nothing more.
 */
@Controller("health")
export class HealthController {
  @Get()
  check(): { status: "ok"; timestamp: string } {
    return {
      status: "ok",
      timestamp: new Date().toISOString(),
    };
  }
}
