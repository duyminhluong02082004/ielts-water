import { ArgumentsHost, Catch, ExceptionFilter, HttpException } from "@nestjs/common";
import { STATUS_CODES } from "node:http";
import type { Response } from "express";

/**
 * Reshapes framework-originated HTTP errors (including Nest's own
 * unmatched-route 404) into the PLAT-02 envelope:
 *   { "error": { "code": "...", "message": "..." } }
 * `code` is derived from the standard HTTP reason phrase (Node's own
 * STATUS_CODES table) — deterministic, and never a business error code.
 */
@Catch(HttpException)
export class HttpExceptionFilter implements ExceptionFilter {
  catch(exception: HttpException, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    const status = exception.getStatus();
    const body = exception.getResponse();

    const message = this.extractMessage(body, exception.message);
    const code = this.toErrorCode(STATUS_CODES[status] ?? "Error");

    response.status(status).json({
      error: {
        code,
        message,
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

  private toErrorCode(reason: string): string {
    return reason
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "");
  }
}
