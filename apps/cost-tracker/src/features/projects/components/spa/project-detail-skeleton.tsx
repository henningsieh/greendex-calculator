import {
  ARTICLE_CLASS,
  CARD_CLASS,
} from "@/features/projects/components/spa/project-detail";

/**
 * Same box, same heights as ProjectDetail, so the record replaces it without a
 * shift. Colour and motion only; it carries no copy and no translation.
 */
export function ProjectDetailSkeleton() {
  return (
    <article
      aria-hidden="true"
      data-testid="project-detail-skeleton"
      className={ARTICLE_CLASS}
    >
      <header className="flex flex-col gap-3">
        <div className="flex items-center gap-3">
          <span className="h-8 w-56 rounded-md bg-muted motion-safe:animate-pulse" />
          <span className="h-5 w-32 rounded-full bg-muted motion-safe:animate-pulse" />
        </div>
        <span className="h-4 w-40 rounded-sm bg-muted motion-safe:animate-pulse" />
      </header>

      <div className={CARD_CLASS}>
        {["w-24", "w-20", "w-16"].map(function (labelWidth) {
          return (
            <div key={labelWidth} className="flex flex-col gap-1">
              <span
                className={`h-3 ${labelWidth} rounded-sm bg-muted motion-safe:animate-pulse`}
              />
              <span className="h-6 w-16 rounded-sm bg-muted motion-safe:animate-pulse" />
            </div>
          );
        })}
      </div>
    </article>
  );
}
