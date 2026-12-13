import type { Item } from './wardrobe'

const uploads = 'https://upload.wikimedia.org/wikipedia/commons/'
const files = 'https://commons.wikimedia.org/wiki/File:'

export const sampleCredits: Record<string, { author: string; page: string; license: string; licenseUrl: string }> = {
  'sample-top': {
    author: 'BD FASHION TEX', page: files + 'Mans_t-shirt_stock_original_goods.jpg',
    license: 'CC BY-SA 4.0', licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
  },
  'sample-bottom': {
    author: 'Oktaeder', page: files + 'Jeans.jpg',
    license: '퍼블릭 도메인', licenseUrl: 'https://creativecommons.org/publicdomain/mark/1.0/',
  },
  'sample-outer': {
    author: 'Jwitos', page: files + 'Jacket.jpg',
    license: 'CC BY-SA 4.0', licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
  },
  'sample-shoes': {
    author: 'Lacats98', page: files + 'ReebokPrincesswhite.jpg',
    license: '퍼블릭 도메인', licenseUrl: 'https://creativecommons.org/publicdomain/mark/1.0/',
  },
}

const defaults = { min: null, max: null, photoEdited: true }
export const sampleItems: Item[] = [
  {
    ...defaults, id: 'sample-top', category: 'top', name: '그래픽 반팔 티셔츠',
    color: '#27262a', fit: '레귤러', warmth: '시원함',
    sourceUrl: uploads + '3/31/Mans_t-shirt_stock_original_goods.jpg',
    photo: '/wear-and-out/graphic-tee.webp',
  },
  {
    ...defaults, id: 'sample-bottom', category: 'bottom', name: '블루 스트레이트 데님',
    color: '#5978a4', fit: '스트레이트', warmth: '보통',
    sourceUrl: uploads + '5/5a/Jeans.jpg', photo: '/wear-and-out/blue-jeans.webp', boardPhoto: '/wear-and-out/blue-jeans-product.webp',
  },
  {
    ...defaults, id: 'sample-outer', category: 'outer', name: '다크 블레이저',
    color: '#282932', fit: '레귤러', warmth: '따뜻함',
    sourceUrl: uploads + '1/19/Jacket.jpg', photo: '/wear-and-out/dark-blazer.webp',
  },
  {
    ...defaults, id: 'sample-shoes', category: 'shoes', name: '화이트 스니커즈',
    color: '#ddd9ce', fit: '', warmth: '보통',
    sourceUrl: uploads + 'e/ee/ReebokPrincesswhite.jpg', photo: '/wear-and-out/white-sneakers.webp',
    boardPhoto: '/wear-and-out/white-sneakers-product.webp',
  },
]
