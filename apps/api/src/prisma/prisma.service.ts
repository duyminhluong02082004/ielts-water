import { Injectable, OnModuleDestroy } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";
import type { Env } from "../config/env.schema";

/**
 * Constructs the adapter and client eagerly, but never connects here.
 * `pg.Pool` (inside PrismaPg) and the generated PrismaClient both establish
 * the real TCP connection lazily, on first query — so instantiating this
 * service performs zero network I/O. Ordinary API startup and e2e tests
 * must never require a live PostgreSQL server merely because this exists.
 */
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
  constructor(configService: ConfigService<Env, true>) {
    const connectionString = configService.get("DATABASE_URL", { infer: true });

    super({ adapter: new PrismaPg({ connectionString }) });
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
