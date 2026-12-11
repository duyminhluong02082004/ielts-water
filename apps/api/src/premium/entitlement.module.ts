import { Global, Module } from "@nestjs/common";
import { PrismaModule } from "../prisma/prisma.module";
import { EntitlementService } from "./entitlement.service";

/** PREM-01 — global so every AI feature can ask the same service for its cap. */
@Global()
@Module({ imports: [PrismaModule], providers: [EntitlementService], exports: [EntitlementService] })
export class EntitlementModule {}
