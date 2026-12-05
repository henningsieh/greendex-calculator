import { PARTICIPANT_TRANSPORT_EMISSION_PROFILES } from "@greendex/config/transport-emission-profiles";
import {
  IDENTIFIER_MAX_LENGTH,
  claimsTable,
  payoutAccountsTable,
  proofDocumentsTable,
  travelCostEntriesTable,
} from "@greendex/database/schema";
import { createSelectSchema } from "drizzle-zod";
import { getCountrySpecifications, isValidIBAN } from "ibantools";
import { z } from "zod";

import { MAX_CLAIM_REASON_LENGTH } from "@/features/claims/claim-lifecycle";
import {
  decimalUnits,
  TOTAL_ALLOCATION_PERCENTAGE_UNITS,
} from "@/features/claims/reimbursement";
import {
  OrganizationIdSchema,
  OrganizationOptionSchema,
} from "@/features/organizations/validation-schemas";
import { ProjectParticipationIdSchema } from "@/features/participations/validation-schemas";
import {
  ProjectPartnershipIdSchema,
  ProjectPartnershipSchema,
} from "@/features/partnerships/validation-schemas";

const ibanCountries = getCountrySpecifications();
const PayoutAccountSelectSchema = createSelectSchema(payoutAccountsTable);

export const PayoutAccountCreateSchema = z.object({
  accountHolder: PayoutAccountSelectSchema.shape.accountHolder
    .trim()
    .min(1, "accountHolderRequired")
    .max(200, "accountHolderTooLong"),
  iban: PayoutAccountSelectSchema.shape.iban
    .trim()
    .transform((value) => value.replace(/\s/g, "").toUpperCase())
    .refine(
      (value) =>
        ibanCountries[value.slice(0, 2)]?.IBANRegistry === true &&
        isValidIBAN(value),
      "ibanInvalid",
    ),
  bic: PayoutAccountSelectSchema.shape.bic
    .unwrap()
    .trim()
    .transform((value) => value.toUpperCase())
    .refine(
      (value) =>
        value === "" ||
        /^[A-Z]{4}[A-Z]{2}[A-Z0-9]{2}(?:[A-Z0-9]{3})?$/.test(value),
      "bicInvalid",
    ),
});

const ClaimSelectSchema = createSelectSchema(claimsTable);

export const ClaimStatusSchema = ClaimSelectSchema.shape.status;
const ClaimPartnershipIdSchema = z.object({
  partnershipId: ProjectPartnershipIdSchema,
});
export const ClaimPartnershipInputSchema = ClaimPartnershipIdSchema;
export const ClaimScopeInputSchema = ClaimPartnershipIdSchema;
export const ClaimInputSchema = ClaimPartnershipIdSchema;

// Starting a draft can only return a Claim that the Partner may edit.
export const ClaimDraftSchema = ClaimSelectSchema.pick({
  id: true,
  partnershipId: true,
}).extend({
  status: ClaimStatusSchema.extract(["in_preparation", "correction_requested"]),
});

export const TravelCostEntryIdSchema = createSelectSchema(travelCostEntriesTable)
  .shape.id.trim()
  .min(1)
  .max(IDENTIFIER_MAX_LENGTH);

export const PayoutAccountIdSchema = createSelectSchema(payoutAccountsTable)
  .shape.id.trim()
  .min(1)
  .max(IDENTIFIER_MAX_LENGTH);

export const ProofDocumentIdSchema = createSelectSchema(proofDocumentsTable)
  .shape.id.trim()
  .min(1)
  .max(IDENTIFIER_MAX_LENGTH);

export const CreatePayoutAccountInputSchema = ClaimPartnershipInputSchema.extend(
  PayoutAccountCreateSchema.shape,
).extend({
  bic: PayoutAccountCreateSchema.shape.bic
    .optional()
    .transform((value) => value || null),
});

export const SelectPayoutAccountInputSchema = ClaimPartnershipInputSchema.extend({
  payoutAccountId: PayoutAccountIdSchema,
});

export const LinkClaimDocumentInputSchema = ClaimScopeInputSchema.extend({
  entryId: TravelCostEntryIdSchema,
  proofDocumentId: ProofDocumentIdSchema,
});

export const MarkClaimPaidInputSchema = ClaimInputSchema.extend({
  amountEur: z.string().regex(/^\d+(?:\.\d{1,2})?$/, "Enter exact EUR cents."),
});

export const CorrectClaimPaymentInputSchema = ClaimInputSchema.extend({
  reason: z.string().trim().min(1).max(MAX_CLAIM_REASON_LENGTH),
});

export const ReviewClaimInputSchema = ClaimInputSchema.extend({
  reason: z.string().trim().max(MAX_CLAIM_REASON_LENGTH).optional(),
});

export const CLAIM_QUEUE_SORTS = [
  "submitted-asc",
  "submitted-desc",
  "project-asc",
  "project-desc",
  "partner-asc",
  "partner-desc",
] as const;

export const CLAIM_QUEUE_PAGE_SIZES = [25, 50, 100] as const;

export type ClaimQueueSort = (typeof CLAIM_QUEUE_SORTS)[number];
export type ClaimQueuePageSize = (typeof CLAIM_QUEUE_PAGE_SIZES)[number];

export const ClaimQueueInputSchema = z.object({
  search: z.string().trim().max(200).optional(),
  partnerOrganizationId: OrganizationIdSchema.optional(),
  sort: z.enum(CLAIM_QUEUE_SORTS).default("submitted-asc"),
  cursor: z.string().trim().max(4096).optional(),
  pageSize: z
    .union([
      z.literal(CLAIM_QUEUE_PAGE_SIZES[0]),
      z.literal(CLAIM_QUEUE_PAGE_SIZES[1]),
      z.literal(CLAIM_QUEUE_PAGE_SIZES[2]),
    ])
    .default(25),
});

export const ClaimQueueRowSchema = z.object({
  partnershipId: ProjectPartnershipSchema.shape.id,
  projectId: ProjectPartnershipSchema.shape.projectId,
  projectName: z.string(),
  organizationId: ProjectPartnershipSchema.shape.organizationId,
  organizationName: z.string(),
  status: ClaimStatusSchema,
  submittedAt: z.date(),
  reimbursementAmountEur: z.string(),
});

const ClaimQueueMetricsSchema = z.object({
  claimCount: z.number().int().nonnegative(),
  projectCount: z.number().int().nonnegative(),
  partnerOrganizationCount: z.number().int().nonnegative(),
});

export type ClaimQueueMetrics = z.infer<typeof ClaimQueueMetricsSchema>;

export const ClaimQueueOutputSchema = z.object({
  rows: z.array(ClaimQueueRowSchema),
  previousCursor: z.string().optional(),
  nextCursor: z.string().optional(),
  metrics: z.object({
    whole: ClaimQueueMetricsSchema,
    filtered: ClaimQueueMetricsSchema,
  }),
  partnerOptions: z.array(OrganizationOptionSchema),
});

const money = z
  .string({ error: "entryAmountRequired" })
  .regex(/^\d{1,12}(?:\.\d{1,2})?$/, "entryAmountRequired");
const allocationMoney = z
  .string({ error: "allocationSharesInvalid" })
  .regex(/^\d{1,12}(?:\.\d{1,2})?$/, "allocationSharesInvalid");
const percentage = z
  .string({ error: "allocationSharesInvalid" })
  .regex(/^\d{1,3}(?:\.\d{1,6})?$/, "allocationSharesInvalid");
const allocationInput = z.object({
  projectParticipantId: ProjectParticipationIdSchema,
  percentage: percentage.optional(),
  amountEur: allocationMoney.optional(),
});

export const CostSaveInputSchema = z
  .object({
    partnershipId: ProjectPartnershipIdSchema,
    entryId: TravelCostEntryIdSchema.optional(),
    transportProfile: z
      .string({ error: "transportProfileOutsideRules" })
      .min(1, "transportProfileOutsideRules"),
    amountEur: money,
    allocationMethod: z.enum(["equal", "percentage", "amount"]),
    allocations: z
      .array(allocationInput, { error: "allocationRequired" })
      .min(1, "allocationRequired"),
  })
  .superRefine((input, ctx) => {
    if (
      money.safeParse(input.amountEur).success &&
      decimalUnits(input.amountEur, 2) <= BigInt(0)
    )
      ctx.addIssue({
        code: "custom",
        path: ["amountEur"],
        message: "entryAmountRequired",
      });
    if (
      !PARTICIPANT_TRANSPORT_EMISSION_PROFILES.some(
        (profile) => profile === input.transportProfile,
      )
    )
      ctx.addIssue({
        code: "custom",
        path: ["transportProfile"],
        message: "transportProfileOutsideRules",
      });
    const seen = new Set<string>();
    let total = BigInt(0);
    input.allocations.forEach((allocation, index) => {
      if (seen.has(allocation.projectParticipantId))
        ctx.addIssue({
          code: "custom",
          path: ["allocations", index, "projectParticipantId"],
          message: "allocationSharesInvalid",
        });
      seen.add(allocation.projectParticipantId);
      const share =
        input.allocationMethod === "percentage"
          ? allocation.percentage
          : allocation.amountEur;
      if (
        input.allocationMethod === "equal"
          ? allocation.percentage !== undefined ||
            allocation.amountEur !== undefined
          : !share ||
            (input.allocationMethod === "percentage"
              ? allocation.amountEur !== undefined
              : allocation.percentage !== undefined)
      )
        ctx.addIssue({
          code: "custom",
          path: ["allocations", index],
          message: "allocationSharesInvalid",
        });
      if (
        share &&
        (input.allocationMethod === "percentage"
          ? percentage
          : allocationMoney
        ).safeParse(share).success &&
        decimalUnits(share, input.allocationMethod === "percentage" ? 6 : 2) <=
          BigInt(0)
      )
        ctx.addIssue({
          code: "custom",
          path: ["allocations", index],
          message: "allocationSharesInvalid",
        });
      if (
        share &&
        (input.allocationMethod === "percentage"
          ? percentage
          : allocationMoney
        ).safeParse(share).success
      )
        total += decimalUnits(
          share,
          input.allocationMethod === "percentage" ? 6 : 2,
        );
    });
    if (input.allocationMethod !== "equal") {
      const expected =
        input.allocationMethod === "percentage"
          ? TOTAL_ALLOCATION_PERCENTAGE_UNITS
          : money.safeParse(input.amountEur).success
            ? decimalUnits(input.amountEur, 2)
            : BigInt(0);
      if (total !== expected)
        ctx.addIssue({
          code: "custom",
          path: ["allocations"],
          message: "allocationSharesInvalid",
        });
    }
  });
