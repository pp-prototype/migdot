import { slotLabel, type Outfit, type Slot } from './wardrobe'
import { usePhotoSource } from './photoSource'
import s from './wear.module.css'

const boardOrder: Slot[] = ['outer', 'top', 'inner', 'bottom', 'shoes']

export default function OutfitBoard({ outfit }: { outfit: Outfit }) {
  const photo = usePhotoSource()
  const hasOutfit = boardOrder.some(slot => outfit[slot])
  if (!hasOutfit) return <div className={s.boardEmpty}>옷장에서 오늘 입어 볼 옷을 골라주세요.</div>

  return <div className={s.outfitBoard} data-outer={Boolean(outfit.outer)} data-inner={Boolean(outfit.inner)} aria-label="착장 사진 조합">
    {boardOrder.map(slot => {
      const item = outfit[slot]
      if (!item) return null
      return <figure key={slot} className={`${s.boardPiece} ${s[`board-${slot}`]} ${!item.photo ? s.boardMissing : ''}`}>
        {item.photo && photo(item.boardPhoto ?? item.photo) && <img src={photo(item.boardPhoto ?? item.photo)} alt={item.name} draggable={false} />}
        {!item.photo && <span>{item.name}</span>}
        <figcaption>{slotLabel(slot)}</figcaption>
      </figure>
    })}
  </div>
}
