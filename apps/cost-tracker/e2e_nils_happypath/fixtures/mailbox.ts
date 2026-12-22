import { setTimeout as delay } from "node:timers/promises";

import { ImapFlow } from "imapflow";
import PostalMime from "postal-mime";

export interface NilsMailboxEnvironment {
  EMAIL_TEST_RECIPIENT: string;
  EMAIL_TEST_SENDER: string;
  IMAP_HOST: string;
  IMAP_PASSWORD: string;
  IMAP_PORT: string;
  IMAP_USERNAME: string;
}

export function readMailboxEnvironment(
  source: Record<string, string | undefined> = process.env,
): NilsMailboxEnvironment {
  const required = [
    "EMAIL_TEST_RECIPIENT",
    "EMAIL_TEST_SENDER",
    "IMAP_HOST",
    "IMAP_PASSWORD",
    "IMAP_PORT",
    "IMAP_USERNAME",
  ] as const;
  const missing = required.filter((key) => !source[key]?.trim());
  if (missing.length > 0)
    throw new Error(
      `Nils happy-path mailbox environment is missing: ${missing.join(", ")}. ` +
        "Load apps/cost-tracker/.env before running the live suite.",
    );
  const environment = Object.fromEntries(
    required.map((key) => [key, source[key]!.trim()]),
  ) as unknown as NilsMailboxEnvironment;
  if (
    environment.EMAIL_TEST_RECIPIENT.includes("+") ||
    !environment.EMAIL_TEST_RECIPIENT.includes("@")
  )
    throw new Error(
      "EMAIL_TEST_RECIPIENT must be the base dedicated test mailbox, not a plus alias.",
    );
  return environment;
}

export function testRecipient(baseRecipient: string, tag: string): string {
  const at = baseRecipient.lastIndexOf("@");
  if (at <= 0 || at === baseRecipient.length - 1)
    throw new Error("Dedicated test mailbox address is invalid.");
  return `${baseRecipient.slice(0, at)}+${tag}@${baseRecipient.slice(at + 1)}`;
}

/** Parse rendered HTML only; quoted-printable can fold a raw link. */
function selectDeliveredLink(html: string, baseUrl: string, path: string) {
  const links = new Set<string>();
  for (const match of html.matchAll(/href=["']([^"']+)["']/gi)) {
    try {
      const url = new URL(match[1]!.replaceAll("&amp;", "&"));
      if (url.origin === new URL(baseUrl).origin && url.pathname.startsWith(path))
        links.add(url.toString());
    } catch {
      /* Ignore non-HTTP template links. */
    }
  }
  if (links.size !== 1)
    throw new Error(
      "Delivered email does not contain exactly one expected application link.",
    );
  return [...links][0]!;
}

export class NilsMailbox {
  private readonly client: ImapFlow;
  private connected = false;
  private validity = "";

  constructor(private readonly environment: NilsMailboxEnvironment) {
    this.client = new ImapFlow({
      host: environment.IMAP_HOST,
      port: Number(environment.IMAP_PORT),
      secure: true,
      auth: {
        user: environment.IMAP_USERNAME,
        pass: environment.IMAP_PASSWORD,
      },
      logger: false,
      connectionTimeout: 15_000,
      greetingTimeout: 15_000,
      socketTimeout: 15_000,
    });
  }

  async connect(): Promise<void> {
    await this.client.connect();
    this.connected = true;
    const mailbox = await this.client.mailboxOpen("INBOX");
    this.validity = String(mailbox.uidValidity);
  }

  async boundary(): Promise<number> {
    const mailbox = await this.client.mailboxOpen("INBOX");
    if (String(mailbox.uidValidity) !== this.validity)
      throw new Error("Mailbox identity changed during the run.");
    return mailbox.uidNext;
  }

  async deliveredLink(args: {
    boundary: number;
    belongsToWorkflow: (link: URL, html: string) => boolean;
    baseUrl: string;
    path: string;
    recipient: string;
    subject: string;
  }): Promise<string> {
    const deadline = Date.now() + 90_000;
    while (Date.now() < deadline) {
      await this.boundary();
      const uids = await this.client.search(
        { uid: `${args.boundary}:*`, subject: args.subject },
        { uid: true },
      );
      for (const uid of uids || []) {
        // IMAP reversed ranges can include the previous last UID when no new mail exists.
        if (uid < args.boundary) continue;
        const message = await this.client.fetchOne(
          String(uid),
          { source: true },
          { uid: true },
        );
        if (!message || !message.source) continue;
        const parsed = await PostalMime.parse(message.source);
        if (
          parsed.subject !== args.subject ||
          parsed.from?.address !== this.environment.EMAIL_TEST_SENDER
        )
          continue;
        if (
          parsed.to?.length !== 1 ||
          !("address" in parsed.to[0]!) ||
          parsed.to[0]!.address !== args.recipient
        )
          continue;
        const html = parsed.html || "";
        let link: string;
        try {
          link = selectDeliveredLink(html, args.baseUrl, args.path);
        } catch {
          continue;
        }
        if (!args.belongsToWorkflow(new URL(link), html)) continue;
        return link;
      }
      await delay(2_000);
    }
    throw new Error("Verification email for the Nils happy path timed out.");
  }

  async logout(): Promise<void> {
    if (this.connected) {
      await this.client.logout();
      this.connected = false;
    }
  }
}
