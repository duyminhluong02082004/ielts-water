import { HttpException, Logger, HttpStatus, Injectable, NotFoundException, ServiceUnavailableException } from "@nestjs/common";
import { AiService } from "../ai/ai.service";
import { AiError } from "../ai/ai.types";
import { PrismaService } from "../prisma/prisma.service";
import { answerGuardReply, detectAnswerLeak, detectCompletionKeyLeak, mergeLeaks } from "./answer-guard.rules";
import { TutorContextService } from "./tutor-context.service";
import type { TutorPageContext } from "./tutor-context.rules";
import {
  DAILY_MESSAGE_LIMIT,
  TUTOR_SYSTEM,
  TutorReplySchema,
  buildTutorPrompt,
  titleFrom,
  type TutorSkill,
} from "./tutor.rules";

export type TutorMessageResource = {
  id: string;
  role: "user" | "assistant";
  content: string;
  suggestions: string[];
  createdAt: string;
};

export type TutorConversationResource = {
  id: string;
  title: string | null;
  messages: TutorMessageResource[];
};

export type TutorStatusResource = {
  aiAvailable: boolean;
  conversation: TutorConversationResource | null;
};

const MESSAGE_SELECT = { id: true, role: true, content: true, suggestions: true, createdAt: true } as const;

/**
 * The AI Tutor chat. A reply is generated while the request waits (a chat is
 * interactive, unlike the queued explanations); the learner's message is kept
 * even if the AI fails, so nothing they typed is lost.
 */
@Injectable()
export class TutorService {
  private readonly logger = new Logger(TutorService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly ai: AiService,
    private readonly contexts: TutorContextService,
  ) {}

  /** What the tutor would see for this page — shown to the learner before they ask. Never calls the AI. */
  async previewContext(userId: string, context: TutorPageContext): Promise<{ label: string; skill: string; withAttempt: boolean } | null> {
    const resolved = await this.contexts.resolve(userId, context);
    return resolved ? { label: resolved.label, skill: resolved.skill, withAttempt: resolved.withAttempt } : null;
  }

  /** The learner's most recent conversation, if any. Never calls the AI. */
  async current(userId: string): Promise<TutorStatusResource> {
    const conversation = await this.prisma.tutorConversation.findFirst({
      where: { userId },
      orderBy: { updatedAt: "desc" },
      select: { id: true, title: true, messages: { orderBy: { createdAt: "asc" }, select: MESSAGE_SELECT } },
    });
    return { aiAvailable: this.ai.isConfigured, conversation: conversation ? toConversation(conversation) : null };
  }

  async start(userId: string): Promise<TutorConversationResource> {
    const conversation = await this.prisma.tutorConversation.create({ data: { userId }, select: { id: true, title: true } });
    return { ...conversation, messages: [] };
  }

  async send(userId: string, conversationId: string, content: string, skill: TutorSkill | null, page: TutorPageContext | null = null): Promise<TutorMessageResource> {
    if (!this.ai.isConfigured) {
      throw new ServiceUnavailableException({ code: "AI_NOT_CONFIGURED", message: "The AI tutor is not available." });
    }
    const conversation = await this.prisma.tutorConversation.findFirst({
      where: { id: conversationId, userId },
      select: { id: true, title: true, messages: { orderBy: { createdAt: "asc" }, select: { role: true, content: true } } },
    });
    if (!conversation) throw new NotFoundException({ code: "CONVERSATION_NOT_FOUND", message: "Conversation not found." });

    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const used = await this.prisma.tutorMessage.count({
      where: { role: "USER", createdAt: { gte: since }, conversation: { userId } },
    });
    if (used >= DAILY_MESSAGE_LIMIT) {
      throw new HttpException(
        { code: "AI_DAILY_LIMIT", message: `You can send ${DAILY_MESSAGE_LIMIT} messages to the tutor per day.` },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const text = content.trim();
    await this.prisma.$transaction([
      this.prisma.tutorMessage.create({ data: { conversationId, role: "USER", content: text, skillContext: skill } }),
      this.prisma.tutorConversation.update({
        where: { id: conversationId },
        data: { title: conversation.title ?? titleFrom(text), updatedAt: new Date() },
      }),
    ]);

    // AI-06: the lesson or attempt the learner has open, loaded here from the server's own data.
    const context = page ? await this.contexts.resolve(userId, page) : null;

    let generated;
    try {
      generated = await this.ai.generate({
        name: "tutor-chat",
        system: TUTOR_SYSTEM,
        prompt: buildTutorPrompt(conversation.messages, text, skill, context),
        schema: TutorReplySchema,
        temperature: 0.5,
        maxOutputTokens: 4_096,
        // A learner is waiting in the chat: answer without the thinking pass (seconds, not a minute).
        lowLatency: true,
        live: true,
      });
    } catch (error: unknown) {
      const code = error instanceof AiError ? error.code : "INTERNAL_ERROR";
      const busy = code === "RATE_LIMITED" || code === "PROVIDER_ERROR" || code === "TIMEOUT";
      // Provider details stay in the server log; the learner gets a plain reason.
      throw new HttpException(
        { code: busy ? "AI_BUSY" : "AI_FAILED", message: busy ? "The tutor is busy right now. Please try again." : "The tutor could not answer." },
        busy ? HttpStatus.SERVICE_UNAVAILABLE : HttpStatus.BAD_GATEWAY,
      );
    }

    let replyText = generated.data.reply.trim();
    let suggestions = generated.data.suggestions.map((suggestion) => suggestion.trim()).filter(Boolean);
    // AI-08: before submission the tutor must not state an answer, whatever the learner asked for.
    if (context && !context.withAttempt && (context.skill === "READING" || context.skill === "LISTENING")) {
      const learnerText = [...conversation.messages.filter((entry) => entry.role === "USER").slice(-1).map((entry) => entry.content), text].join(" | ");
      const leak = mergeLeaks(
        detectAnswerLeak({ reply: replyText, learnerText, questions: context.guard }),
        detectCompletionKeyLeak({ reply: replyText, learnerText, questions: context.guard }),
      );
      // Suggested follow-ups are phrased as questions ("Why is question 5 FALSE?"): drop any that give an answer away.
      suggestions = suggestions.filter(
        (suggestion) =>
          !detectAnswerLeak({ reply: suggestion, learnerText, questions: context.guard, includeQuestions: true }) &&
          !detectCompletionKeyLeak({ reply: suggestion, learnerText, questions: context.guard }),
      );
      if (leak) {
        // Counts only: neither the learner's text nor the model's reply is logged.
        this.logger.warn(`answer guard replaced a reply: skill=${context.skill} questions=${leak.questionNumbers.join(",")} model=${generated.model}`);
        ({ reply: replyText, suggestions } = answerGuardReply(leak.questionNumbers));
      }
    }

    const reply = await this.prisma.tutorMessage.create({
      data: {
        conversationId,
        role: "ASSISTANT",
        content: replyText,
        suggestions,
        skillContext: skill,
        provider: generated.provider,
        model: generated.model,
      },
      select: MESSAGE_SELECT,
    });
    await this.prisma.tutorConversation.update({ where: { id: conversationId }, data: { updatedAt: new Date() } });
    return toMessage(reply);
  }
}

function toMessage(row: { id: string; role: "USER" | "ASSISTANT"; content: string; suggestions: string[]; createdAt: Date }): TutorMessageResource {
  return {
    id: row.id,
    role: row.role === "USER" ? "user" : "assistant",
    content: row.content,
    suggestions: row.suggestions,
    createdAt: row.createdAt.toISOString(),
  };
}

function toConversation(row: {
  id: string;
  title: string | null;
  messages: { id: string; role: "USER" | "ASSISTANT"; content: string; suggestions: string[]; createdAt: Date }[];
}): TutorConversationResource {
  return { id: row.id, title: row.title, messages: row.messages.map(toMessage) };
}
