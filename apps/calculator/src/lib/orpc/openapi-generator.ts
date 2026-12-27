import {
  OpenAPIGenerator,
  type OpenAPIGeneratorGenerateOptions,
} from "@orpc/openapi";
import { ZodToJsonSchemaConverter } from "@orpc/zod";

import { LifecycleRestBodySchema } from "@/features/projects/validation-schemas";
import { router } from "@/lib/orpc/router";

export async function generateOpenAPISpec(
  base: OpenAPIGeneratorGenerateOptions<"3.1.1">["base"],
) {
  const converter = new ZodToJsonSchemaConverter();
  const generator = new OpenAPIGenerator({ converters: [converter] });

  const spec = await generator.generate(router, { version: "3.1.1", base });
  for (const action of ["archive", "reopen"]) {
    const operation = spec.paths?.[`/projects/{id}/${action}`]?.patch;
    if (!operation) continue;

    const [schema, optional] = converter.convert(
      LifecycleRestBodySchema,
      "input",
    );
    const existingBody =
      operation.requestBody && "content" in operation.requestBody
        ? operation.requestBody
        : undefined;
    operation.requestBody = {
      ...existingBody,
      required: !optional,
      content: {
        ...existingBody?.content,
        "application/json": {
          schema,
        },
      },
    };
  }
  return spec;
}
