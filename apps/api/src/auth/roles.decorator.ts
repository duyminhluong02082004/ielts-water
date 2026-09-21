import { SetMetadata } from "@nestjs/common";
import type { UserRole } from "../generated/prisma/enums";

/**
 * ACC-09 — marks a route as requiring one of the listed roles.
 *
 * Read by `RolesGuard`. On its own this decorator does nothing: metadata
 * without a guard is a comment that looks like a control, which is the
 * failure mode worth naming, so `RolesGuard` is registered globally rather
 * than per controller (see auth.module.ts).
 *
 *   @Roles("TEACHER", "ADMIN")
 *   @Get("readiness")
 *   readiness() { … }
 */
export const ROLES_KEY = "ieltsWaterRequiredRoles";

export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES_KEY, roles);
