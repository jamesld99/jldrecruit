import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";

export type DiscoveryReceipt = {
  provider: "indexnow" | "google-indexing";
  url: string;
  type: string;
  version: string;
  status: number;
  outcome: "accepted" | "ownership-pending" | "retry" | "rejected" | "ambiguous";
  nextAttemptAt?: string;
  receivedAt: string;
};

export type ProviderObligation = {
  provider: "indexnow" | "google-indexing";
  version: string;
  action: "updated" | "deleted";
};

export type VacancySnapshot = {
  slug: string;
  path: string;
  version: string;
  state: "open" | "closed";
  generation: number;
  /** A provider that was off still owes this exact event after the other provider finished. */
  owed?: ProviderObligation[];
};

export type PageSnapshot = {
  path: string;
  hash: string;
  generation?: number;
  pendingRemoval?: boolean;
};

export type DiscoveryLedger = {
  baselined: boolean;
  receipts: DiscoveryReceipt[];
  vacancies: VacancySnapshot[];
  pages: PageSnapshot[];
  /** The last URL selected for a live check, so a later run starts after it. */
  cursor?: string;
  /** The last vacancy considered by an initial submission, so a later run continues. */
  initialCursor?: string;
};

export function emptyLedger(): DiscoveryLedger {
  return { baselined: false, receipts: [], vacancies: [], pages: [] };
}

export function receiptKey(receipt: Pick<DiscoveryReceipt, "provider" | "url" | "type" | "version">) {
  return `${receipt.provider}|${receipt.url}|${receipt.type}|${receipt.version}`;
}

export function hasReceipt(
  ledger: DiscoveryLedger,
  receipt: Pick<DiscoveryReceipt, "provider" | "url" | "type" | "version">
) {
  const key = receiptKey(receipt);
  return ledger.receipts.some((item) => receiptKey(item) === key);
}

export function rememberReceipt(ledger: DiscoveryLedger, receipt: DiscoveryReceipt): DiscoveryLedger {
  const key = receiptKey(receipt);
  return { ...ledger, receipts: [...ledger.receipts.filter((item) => receiptKey(item) !== key), receipt] };
}

export function rollbackReceipts(ledger: DiscoveryLedger, version: string): DiscoveryLedger {
  const removed = ledger.receipts.filter((receipt) => receipt.version === version);
  const urls = new Set(removed.map((receipt) => receipt.url));
  return {
    ...ledger,
    receipts: ledger.receipts.filter((receipt) => receipt.version !== version),
    vacancies: ledger.vacancies.map((vacancy) => {
      if (!urls.has(`https://www.jldrecruit.co.uk${vacancy.path}`)) return vacancy;
      if (version.startsWith("closed-")) return { ...vacancy, state: "open" as const };
      if (version.startsWith("reopened-")) return { ...vacancy, state: "closed" as const };
      return { ...vacancy, version: `${vacancy.version}|rolled-back` };
    }),
  };
}

export async function readLedger(filePath: string): Promise<DiscoveryLedger> {
  try {
    const parsed = JSON.parse(await readFile(filePath, "utf8")) as Partial<DiscoveryLedger>;
    return {
      baselined: parsed.baselined === true,
      receipts: Array.isArray(parsed.receipts)
        ? parsed.receipts.map((receipt) => ({ ...receipt, outcome: receipt.outcome ?? "accepted" }))
        : [],
      vacancies: Array.isArray(parsed.vacancies)
        ? parsed.vacancies.map((vacancy) => ({
            ...vacancy,
            generation: vacancy.generation ?? 0,
            ...(Array.isArray(vacancy.owed) ? { owed: vacancy.owed } : {}),
          }))
        : [],
      pages: Array.isArray(parsed.pages) ? parsed.pages : [],
      ...(typeof parsed.cursor === "string" ? { cursor: parsed.cursor } : {}),
      ...(typeof parsed.initialCursor === "string" ? { initialCursor: parsed.initialCursor } : {}),
    };
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "ENOENT") {
      return emptyLedger();
    }
    throw error;
  }
}

export async function writeLedger(filePath: string, ledger: DiscoveryLedger) {
  await mkdir(path.dirname(filePath), { recursive: true });
  const temporary = `${filePath}.tmp`;
  await writeFile(temporary, JSON.stringify(ledger), "utf8");
  await rename(temporary, filePath);
}
