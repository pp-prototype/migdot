import PhotoView from './PhotoView'
import { useState } from 'react'
import { AiError, askAi } from '../../shared/ai'
import { useHangjeok } from './store'
import { foodNames, slotNames, type Food, type Meal } from './training'
import s from './board.module.css'

const groups = Object.keys(foodNames) as Food[]

// Re-encode pixels only. The gateway accepts 40,000 characters including JSON.
async function mealJpeg(url: string) {
  const image = new Image()
  image.crossOrigin = 'anonymous'
  image.src = url
  await image.decode()
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('canvas')
  for (const size of [512, 384, 256, 160]) {
    const scale = Math.min(1, size / Math.max(image.naturalWidth, image.naturalHeight))
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
    const jpeg = canvas.toDataURL('image/jpeg', 0.76).split(',')[1]
    if (jpeg?.startsWith('/9j/') && jpeg.length <= 38000) return jpeg
  }
  throw new Error('image')
}

export default function MealReview({ meal }: { meal: Meal }) {
  const { photos, busy, save } = useHangjeok()
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState('')
  const [dishes, setDishes] = useState(meal.dishes ?? '')
  const [foods, setFoods] = useState<Food[]>(meal.foods ?? [])
  const url = meal.photo && photos.urls[meal.photo]
  const preview = meal.photo?.startsWith('preview/')
  async function analyze() {
    if (!url || pending || preview) return
    setPending(true)
    setMessage('')
    try {
      const answer = await askAi<{ dishes: string } & Record<Food, boolean>>('hangjeok-meal', { jpeg: await mealJpeg(url) })
      setDishes(answer.dishes)
      setFoods(groups.filter(id => answer[id]))
      setMessage('AI 추정 결과예요. 실제로 먹은 음식과 구성을 확인해 주세요.')
    } catch (error) {
      if (error instanceof AiError && error.reason === 'pending') {
        setMessage('같은 사진을 이미 분석 중이에요. 잠시 후 다시 확인하세요.')
        return
      }
      const limit = error instanceof AiError && ['daily-limit', 'monthly-limit'].includes(error.reason)
      setMessage((limit ? 'AI 사용 한도에 도달했어요.' : '사진을 분석하지 못했어요.') + ' 식사 기록은 저장돼 있어요. 직접 입력하거나 다시 시도하세요.')
    } finally { setPending(false) }
  }
  async function confirm() {
    if (await save(w => ({ ...w, training: { ...w.training!, meals: w.training!.meals.map(m =>
      m.id === meal.id ? { ...m, dishes: dishes.trim(), foods } : m) } }))) setMessage('확인한 내용을 저장했어요.')
  }
  return <details className={s.review}>
    <summary>{url && <img alt="" src={url} />}<span>{slotNames[meal.slot]} · {meal.time}<br />{meal.dishes || 'AI 식단 검토'}</span></summary>
    {url && <PhotoView src={url} alt={`${slotNames[meal.slot]} 식단 사진`} />}
    {preview ? <p>체험 모드에서는 사진을 전송하지 않아요. 직접 입력할 수 있어요.</p> : <>
      <p>분석을 누르면 이 사진의 축소본만 Anthropic에 전송해요. 얼굴이나 개인정보가 없는지 확인하세요.</p>
      <button type="button" className={s.second} disabled={!url || pending || busy} onClick={analyze}>{pending ? '분석 중…' : '사진 분석'}</button>
    </>}
    <p role="status">{message}</p>
    <label className={s.field}>음식 이름<input value={dishes} maxLength={100} disabled={pending || busy} placeholder="예: 잡곡밥, 달걀찜" onChange={e => { setDishes(e.target.value); setMessage('') }} /></label>
    <div className={s.choices}>{groups.map(id => <button key={id} type="button" disabled={busy || pending} aria-pressed={foods.includes(id)}
      onClick={() => { setFoods(foods.includes(id) ? foods.filter(f => f !== id) : [...foods, id]); setMessage('') }}>{foodNames[id]}</button>)}</div>
    {dishes && <p>{foods.length === 3 ? '세 가지 식품군이 모두 표시됐어요.' : `${groups.filter(id => !foods.includes(id)).map(id => foodNames[id]).join(' · ')}도 함께 드셨다면 추가하세요.`}</p>}
    <button className={s.main} type="button" disabled={!dishes.trim() || pending || busy} onClick={confirm}>검토 내용 저장</button>
  </details>
}
