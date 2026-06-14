'use client';

import { useDroppable } from '@dnd-kit/core';
import { Job, Stage, STAGE_LABELS } from '@/types/domain';
import JobCard from '@/components/JobCard';

export interface StageColumnProps {
  stage: Stage;
  jobs: Job[];
  isOver: boolean;
  activeJobId?: string | null; // currently dragging job id
  onJobOpen: (jobId: string) => void;
}

export default function StageColumn({
  stage,
  jobs,
  isOver,
  activeJobId,
  onJobOpen,
}: StageColumnProps) {
  const { setNodeRef } = useDroppable({ id: stage });

  // The column is the source when the dragged job lives in this stage
  const isSourceColumn =
    activeJobId != null &&
    jobs.some((j) => j.id === activeJobId);

  // Apply drag-over highlight only when this column is NOT the source
  const isDragOverTarget = isOver && !isSourceColumn;

  return (
    <div
      className={[
        // Base layout — flex column, full height, min height for touch targets
        'flex flex-col gap-2',
        // Column visuals: surface-1 background, 1px border, card (12px) radius
        'bg-[var(--color-surface-1)] border border-[var(--color-border)] rounded-[var(--radius-card)]',
        'p-3',
        // Responsive: full-width on mobile (parent controls horizontal layout)
        'min-h-[200px] w-full',
        // Drag-over state: accent border + surface-2 overlay tint (relative needed for overlay pseudo)
        'relative transition-colors duration-150',
        isDragOverTarget
          ? 'border-[var(--color-accent)]'
          : '',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {/* surface-2 tint overlay when drag target */}
      {isDragOverTarget && (
        <div
          className="pointer-events-none absolute inset-0 rounded-[var(--radius-card)] bg-[var(--color-surface-2)] opacity-40"
          aria-hidden="true"
        />
      )}

      {/* Column header */}
      <div className="flex items-center justify-between gap-2 px-1">
        <span className="text-sm font-semibold tracking-tight text-[var(--color-text-primary)]">
          {STAGE_LABELS[stage]}
        </span>

        {/* Count badge: surface-3, 1px border, button (8px) radius */}
        <span
          className="inline-flex min-w-[20px] items-center justify-center rounded-[var(--radius-button)] border border-[var(--color-border)] bg-[var(--color-surface-3)] px-1.5 py-0.5 text-xs font-medium text-[var(--color-text-secondary)]"
          aria-label={`${jobs.length} job${jobs.length !== 1 ? 's' : ''} in ${STAGE_LABELS[stage]}`}
        >
          {jobs.length}
        </span>
      </div>

      {/* Drop zone / card list */}
      <div
        ref={setNodeRef}
        className="flex flex-1 flex-col gap-2"
      >
        {jobs.length === 0 ? (
          /* Empty-state slot: transparent, 1px dashed border, card (12px) radius, ~80px min-height */
          <div
            className="flex min-h-[80px] flex-1 items-center justify-center rounded-[var(--radius-card)] border border-dashed border-[var(--color-border)] bg-transparent"
            aria-label={`No jobs in ${STAGE_LABELS[stage]}`}
          />
        ) : (
          jobs.map((job) => (
            <JobCard
              key={job.id}
              job={job}
              onOpen={onJobOpen}
            />
          ))
        )}
      </div>

      {/* aria-live region for keyboard DnD announcements */}
      <div
        aria-live="polite"
        aria-atomic="true"
        className="sr-only"
      />
    </div>
  );
}
