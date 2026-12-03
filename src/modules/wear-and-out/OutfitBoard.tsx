import { categories, type Outfit, type Category } from './wardrobe'
import s from './wear.module.css'

const boardOrder: Category[] = ['outer', 'top', 'bottom', 'shoes']

export default function OutfitBoard({ outfit }: { outfit: Outfit }) {
  const hasOutfit = boardOrder.some(slot => outfit[slot])
  if (!hasOutfit) return <div className={s.boardEmpty}>옷장에서 오늘 입어 볼 옷을 골라주세요.</div>

  return <div className={s.outfitBoard} data-outer={Boolean(outfit.outer)} aria-label="착장 사진 조합">
    {boardOrder.map(slot => {
      const item = outfit[slot]
      if (!item) return null
      return <figure key={slot} className={`${s.boardPiece} ${s[`board-${slot}`]} ${!item.photo ? s.boardMissing : ''}`}>
        {item.photo && <img src={item.boardPhoto ?? item.photo} alt={item.name} draggable={false} />}
        {!item.photo && <span>{item.name}</span>}
        <figcaption>{categories[slot].label}</figcaption>
      </figure>
    })}
  </div>
}
