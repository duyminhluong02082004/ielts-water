import { ArgumentsHost, Catch, ExceptionFilter, HttpException } from "@nestjs/common";
import { STATUS_CODES } from "node:http";
import type { Response } from "express";

/**
 * Reshapes framework-originated HTTP errors (including Nest's own
 * unmatched-route 404) into the PLAT-02 envelope:
 *   { "error": { "code": "...", "message": "...", "details": {...} } }
 * `code` defaults to one derived from the standard HTTP reason phrase
 * (Node's own STATUS_CODES table) — deterministic, and never a business
 * error code. An exception whose own response body already carries a
 * `code` (and optionally `details`) — e.g. `new BadRequestException({
 * code: "VALIDATION_FAILED", message, details: { fields: {...} } })`,
 * PLAT-02 §5's own documented example — has that code/details forwarded
 * instead. This is additive only: any exception constructed the old way
 * (a bare string, or no argument at all) has no `code` on its body, so
 * `extractCode` returns undefined and behavior is unchanged from before —
 * see http.e2e-spec.ts's existing NOT_FOUND assertion, unaffected by
 * this.
 */
@Catch(HttpException)
export class HttpExceptionFilter implements ExceptionFilter {
  catch(exception: HttpException, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    const status = exception.getStatus();
    const body = exception.getResponse();

    const message = this.extractMessage(body, exception.message);
    const code =
      this.extractCode(body) ?? this.toErrorCode(STATUS_CODES[status] ?? "Error");
    const details = this.extractDetails(body);

    response.status(status).json({
      error: {
        code,
        message,
        ...(details !== undefined ? { details } : {}),
      },
    });
  }

  private extractMessage(body: unknown, fallback: string): string {
    if (typeof body === "string") return body;

    if (body && typeof body === "object" && "message" in body) {
      const { message } = body as { message: unknown };
      if (Array.isArray(message)) return message.join(", ");
      if (typeof message === "string") return message;
    }

    return fallback;
  }

  private extractCode(body: unknown): string | undefined {
    if (body && typeof body === "object" && "code" in body) {
      const { code } = body as { code: unknown };
      if (typeof code === "string" && code.length > 0) return code;
    }

    return undefined;
  }

  private extractDetails(body: unknown): unknown {
    if (body && typeof body === "object" && "details" in body) {
      return (body as { details: unknown }).details;
    }

    return undefined;
  }

  private toErrorCode(reason: string): string {
    return reason
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "");
  }
}
