import {
  err,
  ok,
  type AuthError,
  type EmailMessage,
  type EmailPort,
  type Result,
} from "@vaportown/contracts";

export interface CloudflareEmailBinding {
  send(msg: unknown): Promise<void>;
}

export interface CapturedDevEmail {
  readonly messageId: string;
  readonly message: EmailMessage;
  readonly capturedAtMs: number;
}

export interface CloudflareEmailAdapter extends EmailPort {
  readonly devOutbox: readonly CapturedDevEmail[];
}

export function createCloudflareEmailAdapter(
  binding?: CloudflareEmailBinding,
  mode: "live" | "dev" = "dev",
): CloudflareEmailAdapter {
  const outbox: CapturedDevEmail[] = [];

  return {
    get devOutbox(): readonly CapturedDevEmail[] {
      return outbox;
    },

    async send(
      message: EmailMessage,
    ): Promise<Result<{ readonly messageId: string }, AuthError>> {
      const messageId = `msg_${crypto.randomUUID().replaceAll("-", "")}`;

      if (mode === "live") {
        if (!binding) {
          return err({
            code: "EMAIL_DELIVERY_FAILED",
            message:
              "Cloudflare Email Service binding is required when authMode is 'live'.",
          });
        }

        try {
          await binding.send({
            from: message.from,
            to: message.to,
            subject: message.subject,
            html: message.html,
            text: message.text,
          });
          return ok({ messageId });
        } catch (cause) {
          return err({
            code: "EMAIL_DELIVERY_FAILED",
            message:
              cause instanceof Error
                ? cause.message
                : "Cloudflare Email Service delivery failed.",
          });
        }
      }

      if (binding) {
        try {
          await binding.send({
            from: message.from,
            to: message.to,
            subject: message.subject,
            html: message.html,
            text: message.text,
          });
          return ok({ messageId });
        } catch (cause) {
          return err({
            code: "EMAIL_DELIVERY_FAILED",
            message:
              cause instanceof Error
                ? cause.message
                : "Cloudflare Email Service delivery failed.",
          });
        }
      }

      const captured: CapturedDevEmail = {
        messageId,
        message,
        capturedAtMs: Date.now(),
      };
      outbox.push(captured);

      // Safe structured dev log without emitting raw HTML or secret links.
      console.info(
        JSON.stringify({
          event: "vaportown.dev_email.captured",
          messageId,
          to: message.to,
          from: message.from,
          subject: message.subject,
        }),
      );

      return ok({ messageId });
    },
  };
}
