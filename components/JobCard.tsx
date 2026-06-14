'use client';

import { useDraggable } from '@dnd-kit/core';
import type { Job } from '@/types/domain';

export interface JobCardProps {
  job: Job;
  onOpen: (jobId: string) => void;
  isOverlay?: boolean;
}

export default function JobCard({ job, onOpen, isOverlay = false }: JobCardProps) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: job.id,
    data: { job },
  });

  // When dragging the source card (not the overlay), reduce opacity to 0.4
  const isDraggingSource = isDragging && !isOverlay;

  const handleClick = () => {
    // Only trigger open when not actively dragging
    // (the 8px PointerSensor distance threshold prevents accidental opens,
    // but isDragging gives us a secondary guard)
    if (!isDragging) {
      onOpen(job.id);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    // Allow Enter/Space to open the drawer when not dragging
    if ((e.key === 'Enter' || e.key === ' ') && !isDragging) {
      e.preventDefault();
      onOpen(job.id);
    }
  };

  return (
    <button
      ref={setNodeRef}
      type="button"
      onClick={handleClick}
      onKeyDown={handleKeyDown}
      aria-label={`${job.title} at ${job.company}`}
      // Minimum tap target height (44px) with flex centering
      className={[
        'flex w-full flex-col justify-center gap-0.5 text-left',
        // Spacing: 12px horizontal, 10px vertical (to hit 44px min with two lines of text)
        'px-3 py-2.5',
        // Minimum tap target height
        'min-h-[44px]',
        // Base card: surface-2, 1px border, 12px radius
        'bg-[var(--color-surface-2)] border border-[var(--color-border)] rounded-[var(--radius-card)]',
        // Hover: surface-3 fill
        'hover:bg-[var(--color-surface-3)]',
        // Focus ring: 2px accent-focus, offset to sit outside border
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent-focus)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--color-canvas)]',
        // Transitions
        'transition-colors duration-150',
        // Cursor: grab when not dragging, grabbing when dragging
        isDragging ? 'cursor-grabbing' : 'cursor-pointer',
        // Dragging source: opacity 0.4; overlay: no reduction
        isDraggingSource ? 'opacity-40' : 'opacity-100',
      ]
        .filter(Boolean)
        .join(' ')}
      // Spread dnd-kit attributes + listeners for keyboard/pointer DnD
      {...attributes}
      {...listeners}
    >
      {/* Job title: 14px, weight 600, -0.2px letter-spacing */}
      <span
        className="text-sm font-semibold text-[var(--color-text-primary)] leading-snug"
        style={{ letterSpacing: '-0.2px' }}
      >
        {job.title}
      </span>

      {/* Company name: 14px, weight 400 */}
      <span className="text-sm font-normal text-[var(--color-text-secondary)] leading-snug">
        {job.company}
      </span>
    </button>
  );
}
