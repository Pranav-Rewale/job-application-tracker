'use client'

import { useCallback, useReducer, useRef, useState } from 'react'
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  rectIntersection,
  useSensor,
  useSensors,
} from '@dnd-kit/core'
import type { DragEndEvent, DragOverEvent, DragStartEvent, UniqueIdentifier } from '@dnd-kit/core'
import { sortableKeyboardCoordinates } from '@dnd-kit/sortable'

import { STAGE_ORDER } from '@/types/domain'
import type { Job, Kit, Stage } from '@/types/domain'
import { useToast } from '@/components/ToastProvider'
import StageColumn from '@/components/StageColumn'
import JobCard from '@/components/JobCard'
import JobIntakeModal from '@/components/JobIntakeModal'
import JobDetailDrawer from '@/components/JobDetailDrawer'

// ─── State reducer ────────────────────────────────────────────────────────────

type Action =
  | { type: 'MOVE_JOB'; jobId: string; stage: Stage }
  | { type: 'REVERT_JOB'; jobId: string; previousStage: Stage }
  | { type: 'ADD_JOB'; job: Job }
  | { type: 'UPDATE_JOB'; job: Job }
  | { type: 'DELETE_JOB'; jobId: string }

function jobsReducer(state: Job[], action: Action): Job[] {
  switch (action.type) {
    case 'MOVE_JOB':
      return state.map((j) =>
        j.id === action.jobId ? { ...j, stage: action.stage } : j
      )
    case 'REVERT_JOB':
      return state.map((j) =>
        j.id === action.jobId ? { ...j, stage: action.previousStage } : j
      )
    case 'ADD_JOB':
      return [action.job, ...state]
    case 'UPDATE_JOB':
      return state.map((j) => (j.id === action.job.id ? action.job : j))
    case 'DELETE_JOB':
      return state.filter((j) => j.id !== action.jobId)
    default:
      return state
  }
}

// ─── Props ────────────────────────────────────────────────────────────────────

interface KanbanBoardProps {
  initialJobs: Job[]
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function KanbanBoard({ initialJobs }: KanbanBoardProps) {
  const [jobs, dispatch] = useReducer(jobsReducer, initialJobs)
  const [activeJob, setActiveJob] = useState<Job | null>(null)
  const [overId, setOverId] = useState<UniqueIdentifier | null>(null)
  const [showIntakeModal, setShowIntakeModal] = useState(false)
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null)
  const [selectedJobKit, setSelectedJobKit] = useState<Kit | null>(null)
  const { showError } = useToast()

  // Keep a ref to the pre-drag stage for revert on error
  const preDragStageRef = useRef<Stage | null>(null)

  // ─── Sensors ──────────────────────────────────────────────────────────────

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 8 },
    }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 150, tolerance: 5 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  )

  // ─── Drag lifecycle handlers ───────────────────────────────────────────────

  const handleDragStart = useCallback(
    (event: DragStartEvent) => {
      const job = jobs.find((j) => j.id === event.active.id)
      if (job) {
        setActiveJob(job)
        preDragStageRef.current = job.stage
      }
    },
    [jobs]
  )

  const handleDragOver = useCallback((event: DragOverEvent) => {
    setOverId(event.over?.id ?? null)
  }, [])

  const handleDragEnd = useCallback(
    async (event: DragEndEvent) => {
      const { active, over } = event

      setActiveJob(null)
      setOverId(null)

      // No target or dropped back on same column → no-op
      if (!over) return
      const targetStage = over.id as Stage
      const previousStage = preDragStageRef.current
      preDragStageRef.current = null

      if (!previousStage || targetStage === previousStage) return

      const jobId = active.id as string

      // Optimistic update
      dispatch({ type: 'MOVE_JOB', jobId, stage: targetStage })

      // Persist to API
      try {
        const res = await fetch(`/api/jobs/${jobId}/stage`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ stage: targetStage }),
        })

        if (!res.ok) {
          throw new Error(`PATCH /api/jobs/${jobId}/stage failed: ${res.status}`)
        }
      } catch {
        // Revert optimistic update and notify user
        dispatch({ type: 'REVERT_JOB', jobId, previousStage })
        showError('Stage update failed — changes reverted.')
      }
    },
    [dispatch, showError]
  )

  // ─── Helper: jobs per stage ────────────────────────────────────────────────

  const jobsForStage = useCallback(
    (stage: Stage) => jobs.filter((j) => j.stage === stage),
    [jobs]
  )

  // ─── Drawer open/close ─────────────────────────────────────────────────────

  const handleJobOpen = useCallback(
    async (jobId: string) => {
      setSelectedJobId(jobId)
      setSelectedJobKit(null)
      // Fetch kit data for the selected job
      try {
        const res = await fetch(`/api/jobs/${jobId}`)
        if (res.ok) {
          const data = await res.json()
          setSelectedJobKit(data.kit ?? null)
        }
      } catch {
        // Non-fatal — kit just stays null
      }
    },
    []
  )

  const handleDrawerClose = useCallback(() => {
    setSelectedJobId(null)
    setSelectedJobKit(null)
  }, [])

  const handleJobUpdate = useCallback((updated: Job) => {
    dispatch({ type: 'UPDATE_JOB', job: updated })
    // Update selected job's identity in case title/company changed (id stays same)
  }, [])

  const handleJobDelete = useCallback((jobId: string) => {
    dispatch({ type: 'DELETE_JOB', jobId })
    setSelectedJobId(null)
    setSelectedJobKit(null)
  }, [])

  const handleKitGenerated = useCallback((kit: Kit) => {
    setSelectedJobKit(kit)
  }, [])

  // ─── Render ───────────────────────────────────────────────────────────────

  return (
    <>
      <DndContext
        sensors={sensors}
        collisionDetection={rectIntersection}
        onDragStart={handleDragStart}
        onDragOver={handleDragOver}
        onDragEnd={handleDragEnd}
      >
        {/* Board columns */}
        <div className="flex flex-1 gap-4 overflow-x-auto px-6 py-4 min-h-0">
          {STAGE_ORDER.map((stage) => (
            <StageColumn
              key={stage}
              stage={stage}
              jobs={jobsForStage(stage)}
              isOver={overId === stage}
              activeJobId={activeJob?.id ?? null}
              onJobOpen={handleJobOpen}
            />
          ))}
        </div>

        {/* Drag ghost overlay */}
        <DragOverlay>
          {activeJob ? (
            <div
              style={{ transform: 'rotate(2deg)' }}
              className="bg-surface-3 border border-accent rounded-card"
            >
              <JobCard job={activeJob} onOpen={() => {}} isOverlay />
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>

      {/* Floating "Add Job" button */}
      <button
        type="button"
        onClick={() => setShowIntakeModal(true)}
        aria-label="Add job"
        className="fixed bottom-6 right-6 z-40 flex items-center gap-2 px-4 py-3 bg-accent hover:bg-accent-hover text-white text-sm font-semibold rounded-button transition-colors shadow-none"
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden
        >
          <line x1="12" y1="5" x2="12" y2="19" />
          <line x1="5" y1="12" x2="19" y2="12" />
        </svg>
        Add Job
      </button>

      {/* Job intake modal */}
      {showIntakeModal && (
        <JobIntakeModal
          onCreated={(job) => {
            dispatch({ type: 'ADD_JOB', job })
            setShowIntakeModal(false)
          }}
          onClose={() => setShowIntakeModal(false)}
        />
      )}

      {/* Job detail drawer */}
      {selectedJobId && (() => {
        const selectedJob = jobs.find((j) => j.id === selectedJobId)
        if (!selectedJob) return null
        return (
          <JobDetailDrawer
            job={selectedJob}
            kit={selectedJobKit}
            onClose={handleDrawerClose}
            onJobUpdate={handleJobUpdate}
            onJobDelete={handleJobDelete}
            onKitGenerated={handleKitGenerated}
          />
        )
      })()}
    </>
  )
}
