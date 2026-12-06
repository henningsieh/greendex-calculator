import type { z } from "zod";

import type { ProjectPartnershipIdSchema } from "@/features/partnerships/validation-schemas";

export type ProjectPartnershipId = z.infer<typeof ProjectPartnershipIdSchema>;
