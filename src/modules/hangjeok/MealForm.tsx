import PhotoView from './PhotoView'
import { useEffect, useRef, useState } from 'react'
import { drillTime } from './model'
import { useHangjeok } from './store'
import { amountNames, foodNames, fullnessNames, prescriptionOn, recordMeal, slotNames, type Amount, type Food, type Fullness, type Slot } from './training'
import { TodayMeals } from './TodayBoard'
import s from './board.module.css'

const amounts: Amount[] = ['small', 'normal', 'large']

/** One tap on the amount saves the meal at step 1; the photo is asked for first but never blocks the record. */
export default function MealForm({ slot, close }: { slot: Slot | 'snack'; close: () => void }) {
  const { ws, today, busy, save, report, photos } = useHangjeok()
  const t = ws.training!
  const previous = slot === 'snack' ? undefined : t.meals.find(m => m.day === today && m.slot === slot)
  const step = prescriptionOn(t, today)?.mealStep ?? 1
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState('')
  const [amount, setAmount] = useState<Amount | null>(null)
  const [fullness, setFullness] = useState<Fullness | null>(previous?.fullness ?? null)
  const [foods, setFoods] = useState<Food[]>(previous?.foods ?? [])
  const [sending, setSending] = useState(false)
  const box = useRef<HTMLFieldSetElement>(null)
  useEffect(() => { box.current?.scrollIntoView({ block: 'nearest' }) }, [])
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview) }, [preview])

  async function write(chosen: Amount) {
    if (sending) return
    setSending(true)
    const old = previous?.photo ?? null
    let path: string | null = null
    if (file && chosen !== 'none') {
      try { path = await photos.uploadMeal(file) } catch (e) { report(`${e instanceof Error ? e.message : '사진을 올리지 못했다.'} 사진을 빼고 적어도 된다.`); setSending(false); return }
    }
    const photo = path ?? (chosen === 'none' ? null : old)
    const saved = await save(w => recordMeal(w, { day: today, time: drillTime(Date.now()), slot, amount: chosen, photo,
      ...(chosen !== 'none' && fullness ? { fullness } : {}), ...(chosen !== 'none' && (step > 2 || (!file && previous?.foods)) ? { foods } : {}),
      ...(photo && photo === old && previous?.dishes ? { dishes: previous.dishes } : {}) }))
    setSending(false)
    if (!saved) { if (path) await photos.discard(path); return }
    if (old && old !== photo) await photos.discard(old)
    close()
  }
  const wait = busy || sending
  const shown = preview || (previous?.photo && photos.urls[previous.photo])
  return <fieldset ref={box} className={s.form}><legend>{slotNames[slot]} 기록</legend>
    {shown && <PhotoView src={shown} alt="고른 사진" />}
    <label className={shown ? s.file : s.photo}><span>{shown ? '다른 사진 선택' : '＋ 사진 촬영 또는 선택'}</span>
      <input type="file" accept="image/*" disabled={wait} aria-label={`${slotNames[slot]} 사진`} onChange={e => { const next = e.target.files?.[0]; if (next) { e.target.value = ''; setFile(next); setPreview(URL.createObjectURL(next)) } }} /></label>
    {file && <button type="button" className={s.quiet} disabled={wait} onClick={() => { setFile(null); setPreview('') }}>사진 선택 취소</button>}
    <p>{step === 1 ? '양을 누르면 바로 저장돼요.' : '먹은 양을 선택하세요.'} 사진은 저장 후 AI로 검토할 수 있어요.</p>
    <div className={s.big} role="group" aria-label="양">{amounts.map(id => <button key={id} type="button" disabled={wait} aria-pressed={step > 1 ? amount === id : undefined} onClick={() => (step > 1 ? setAmount(id) : void write(id))}>{amountNames[id]}</button>)}</div>
    {step > 1 && <div role="group" aria-label="배부름"><p>먹고 난 지금은?</p><div className={s.choices}>{([1, 2, 3, 4] as Fullness[]).map(id => <button key={id} type="button" aria-pressed={fullness === id} onClick={() => setFullness(id)}>{fullnessNames[id]}</button>)}</div></div>}
    {step > 2 && <div role="group" aria-label="영양"><p>함께 먹은 식품을 선택하세요.</p><div className={s.choices}>{(Object.keys(foodNames) as Food[]).map(id => <button key={id} type="button" aria-pressed={foods.includes(id)} onClick={() => setFoods(foods.includes(id) ? foods.filter(f => f !== id) : [...foods, id])}>{foodNames[id]}</button>)}</div></div>}
    {step > 1 && <button type="button" className={s.main} disabled={wait || !amount} onClick={() => amount && void write(amount)}>{amount ? '기록 저장' : '양을 선택하세요'}</button>}
    <TodayMeals t={t} slot={slot} />
    <div className={s.pair}>{slot !== 'snack' && <button type="button" className={s.quiet} disabled={wait} onClick={() => void write('none')}>안 먹었다</button>}<button type="button" className={s.quiet} onClick={close}>닫기</button></div>
    {sending && <p role="status">적는 중</p>}
  </fieldset>
}
