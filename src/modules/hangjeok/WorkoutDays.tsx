import { weekdayShort } from './model'
import s from './board.module.css'

export default function WorkoutDays({ days, onChange, disabled }: {
  days: number[]; onChange: (days: number[]) => void; disabled?: boolean
}) {
  return <div role="group" aria-label="운동 요일">
    <h3>운동 요일 · {days.length ? `주 ${days.length}일` : '선택 사항'}</h3>
    <div className={s.weekPicker}>{[1, 2, 3, 4, 5, 6, 7].map(day =>
      <button type="button" key={day} disabled={disabled} aria-pressed={days.includes(day)}
        onClick={() => onChange(days.includes(day) ? days.filter(d => d !== day) : [...days, day].sort())}>
        {weekdayShort[day]}
      </button>)}</div>
  </div>
}
