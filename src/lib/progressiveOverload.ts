export type ProgressWorkout = {
  date?: string
  created_at?: string | null
  exercises?:
    | {
        name: string
        sets?: { weight: number | null; reps: number | null }[] | null
      }[]
    | null
}

export type OverloadChartRow = {
  date: string
  overload: number
}

export type StatPeriod = 'week' | 'month' | 'allTime'

function workoutDate(workout: ProgressWorkout): Date | null {
  const raw = workout.date || workout.created_at
  if (!raw) return null
  const parsed = new Date(raw)
  return Number.isNaN(parsed.getTime()) ? null : parsed
}

export function buildFirstVolumeMap(
  workoutData: ProgressWorkout[]
): Record<string, number> {
  const firstVolumeMap: Record<string, number> = {}
  workoutData.forEach((workout) => {
    if (!workout.exercises) return
    workout.exercises.forEach((ex) => {
      if (!ex.sets) return
      const volume = ex.sets.reduce(
        (sum, set) => sum + (set.weight || 0) * (set.reps || 0),
        0
      )
      if (volume > 0 && !firstVolumeMap[ex.name]) {
        firstVolumeMap[ex.name] = volume
      }
    })
  })
  return firstVolumeMap
}

/** Per-exercise overload % vs first recorded volume, averaged for one workout. */
export function workoutAverageOverload(
  workout: ProgressWorkout,
  firstVolumeMap: Record<string, number>
): number | null {
  if (!workout.exercises || workout.exercises.length === 0) return null

  const exerciseOverloads = workout.exercises
    .map((ex) => {
      if (!ex.sets) return null
      const firstVolume = firstVolumeMap[ex.name]
      if (!firstVolume) return null
      const currentVolume = ex.sets.reduce(
        (sum, set) => sum + (set.weight || 0) * (set.reps || 0),
        0
      )
      if (currentVolume === 0) return null
      if (currentVolume === firstVolume) return 0
      return ((currentVolume - firstVolume) / firstVolume) * 100
    })
    .filter((v): v is number => v !== null)

  if (exerciseOverloads.length === 0) return null

  return parseFloat(
    (
      exerciseOverloads.reduce((a, b) => a + b, 0) / exerciseOverloads.length
    ).toFixed(1)
  )
}

export function filterWorkoutsByPeriod(
  workoutData: ProgressWorkout[],
  period: StatPeriod,
  now = new Date()
): ProgressWorkout[] {
  if (period === 'allTime') return workoutData

  const cutoff = new Date(now)
  cutoff.setDate(now.getDate() - (period === 'week' ? 7 : 30))

  return workoutData.filter((workout) => {
    const d = workoutDate(workout)
    return d !== null && d >= cutoff
  })
}

/** Series for the Progress chart (one point per workout). */
export function processOverloadData(
  workoutData: ProgressWorkout[] | undefined
): OverloadChartRow[] {
  if (!workoutData || workoutData.length < 2) return []

  const firstVolumeMap = buildFirstVolumeMap(workoutData)

  return workoutData
    .map((workout) => {
      const parsedDate = workoutDate(workout)
      if (!parsedDate) return null

      const overload = workoutAverageOverload(workout, firstVolumeMap)
      if (overload === null) return null

      return {
        date: parsedDate.toLocaleDateString('en-GB', {
          day: 'numeric',
          month: 'short',
        }),
        overload,
      }
    })
    .filter((row): row is OverloadChartRow => row !== null)
}

/**
 * Average progressive overload % for workouts in the period.
 * Baseline (first volume per exercise) uses all-time data, same as the chart.
 */
export function averageProgressiveOverload(
  workoutData: ProgressWorkout[] | undefined,
  period: StatPeriod
): number | null {
  if (!workoutData || workoutData.length < 2) return null

  const firstVolumeMap = buildFirstVolumeMap(workoutData)
  const inPeriod = filterWorkoutsByPeriod(workoutData, period)

  const values = inPeriod
    .map((w) => workoutAverageOverload(w, firstVolumeMap))
    .filter((v): v is number => v !== null)

  if (values.length === 0) return null

  return parseFloat(
    (values.reduce((a, b) => a + b, 0) / values.length).toFixed(1)
  )
}

export function periodLabel(period: StatPeriod): string {
  if (period === 'week') return 'last 7 days'
  if (period === 'month') return 'last 30 days'
  return 'all time'
}
