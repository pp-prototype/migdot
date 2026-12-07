import { expect, test } from '@playwright/test'
import { dayTotal, defaultKeywords, findPattern, habitWeek, isHabit, monthReport, normalizeJournal, previousMonthResult, quickPicks, recordStreak, resistedIn, spentSince, type Journal, type Resist, type Spend } from '../src/modules/meta-wallet/journal'

function spend(amount: number | null, note = '', patch: Partial<Spend> = {}): Spend {
  return { id: `${amount}-${note}`, amount, approximate: false, note, ...patch }
}
const day = (...items: Spend[]) => ({ items })

test.describe('메타 월렛 기록 변환', () => {
  test('하루 한 칸이던 옛 기록을 1건으로 읽는다', () => {
    const journal = normalizeJournal({
      '2026-12-01': { amount: 9000, approximate: true, note: '편의점' },
      '2026-12-02': { amount: null, approximate: false, note: '' },
      '2026-12-03': day(spend(4500, '커피')),
    })
    expect(journal['2026-12-01'].items).toEqual([{ id: 'legacy-2026-12-01', amount: 9000, approximate: true, note: '편의점' }])
    expect(journal['2026-12-02']).toBeUndefined()
    expect(journal['2026-12-03'].items).toHaveLength(1)
  })

  test('0원 확인과 메모만 남긴 날은 기록으로 남긴다', () => {
    const journal = normalizeJournal({
      '2026-12-01': { amount: 0, approximate: false, note: '' },
      '2026-12-02': { amount: null, approximate: false, note: '집밥' },
    })
    expect(Object.keys(journal)).toEqual(['2026-12-01', '2026-12-02'])
  })
})

test.describe('메타 월렛 습관성 판정', () => {
  test('직접 정한 표시가 키워드보다 앞선다', () => {
    expect(isHabit(spend(4500, '커피'), defaultKeywords)).toBe(true)
    expect(isHabit(spend(4500, '커피', { habit: false }), defaultKeywords)).toBe(false)
    expect(isHabit(spend(30000, '책', { habit: true }), defaultKeywords)).toBe(true)
    expect(isHabit(spend(30000, '책'), defaultKeywords)).toBe(false)
  })

  test('빈 키워드는 아무 메모와도 맞지 않는다', () => {
    expect(isHabit(spend(1000, '아무거나'), ['', ' '])).toBe(false)
  })

  test('하루 합계는 금액 있는 건만 더하고 추정 여부를 남긴다', () => {
    expect(dayTotal(day(spend(4500, '커피'), spend(8000, '편의점', { approximate: true }), spend(null, '메모')))).toEqual({ amount: 12500, approximate: true, counted: 2 })
    expect(dayTotal(day(spend(null, '메모')))).toEqual({ amount: 0, approximate: false, counted: 0 })
  })
})

test.describe('메타 월렛 월간 리포트', () => {
  const journal: Journal = {
    '2026-11-02': day(spend(9000, '편의점'), spend(12000, '점심')),
    '2026-11-05': day(spend(30000, '배달')),
    '2026-11-20': day(spend(5000, '커피')),
    '2026-12-01': day(spend(4500, '커피'), spend(20000, '장보기')),
    '2026-12-03': day(spend(null, '집에서 식사')),
    '2026-12-05': day(spend(6000, '편의점', { approximate: true })),
    '2026-12-06': day(spend(0)),
  }

  test('이번 달 1일~오늘을 지난달 같은 날짜까지와 비교한다', () => {
    const report = monthReport(journal, '2026-12-07', defaultKeywords, null)
    expect(report.month).toBe('2026-12')
    expect(report.recordDays).toBe(4)
    expect(report.daysElapsed).toBe(7)
    expect(report.daysInMonth).toBe(31)
    expect(report.spent).toEqual({ amount: 30500, approximate: true })
    expect(report.habit).toEqual({ amount: 10500, count: 2, approximate: true })
    expect(report.previous).toEqual({ through: '2026-11-07', amount: 39000, count: 2 })
    expect(report.reduction).toBeCloseTo(1 - 10500 / 39000)
    expect(report.budget).toBeNull()
  })

  test('지난달에 습관성 지출이 없으면 감소율을 내지 않는다', () => {
    const report = monthReport({ '2026-12-01': day(spend(4500, '커피')) }, '2026-12-07', defaultKeywords, null)
    expect(report.previous.amount).toBe(0)
    expect(report.reduction).toBeNull()
  })

  test('지난달이 더 짧으면 지난달 말일까지와 비교한다', () => {
    const report = monthReport({ '2027-02-28': day(spend(3000, '커피')) }, '2027-03-31', defaultKeywords, null)
    expect(report.previous).toEqual({ through: '2027-02-28', amount: 3000, count: 1 })
  })

  test('한도가 있으면 남은 한도와 초과액을 계산한다', () => {
    expect(monthReport(journal, '2026-12-07', defaultKeywords, 300000).budget).toEqual({ limit: 300000, remaining: 269500 })
    expect(monthReport(journal, '2026-12-07', defaultKeywords, 20000).budget).toEqual({ limit: 20000, remaining: -10500 })
  })

  test('지난달 한도 결과는 지난달 전체 기록으로 판정한다', () => {
    expect(previousMonthResult(journal, '2026-12-07', { '2026-11': 60000 })).toEqual({ month: '2026-11', limit: 60000, spent: 56000, approximate: false, recordDays: 3, daysInMonth: 30, within: true })
    expect(previousMonthResult(journal, '2026-12-07', { '2026-11': 50000 })?.within).toBe(false)
    expect(previousMonthResult(journal, '2026-12-07', {})).toBeNull()
  })
})

test.describe('메타 월렛 잔액 확인 뒤 지출', () => {
  const journal: Journal = {
    '2026-12-04': day(spend(9000, '편의점')),
    '2026-12-05': day(spend(4000, '아침', { at: '2026-12-05T00:30:00.000Z' }), spend(6000, '점심', { at: '2026-12-05T03:30:00.000Z' })),
    '2026-12-06': day(spend(7000, '편의점')),
  }

  test('확인 날짜 뒤의 기록과 확인 시각 뒤에 적은 같은 날 기록을 더한다', () => {
    expect(spentSince(journal, '2026-12-05', '2026-12-05T02:00:00.000Z')).toEqual({ amount: 13000, approximate: false, count: 2 })
  })

  test('확인 시각이 없으면 확인 날짜 다음 날부터 더한다', () => {
    expect(spentSince(journal, '2026-12-05')).toEqual({ amount: 7000, approximate: false, count: 1 })
  })

  test('잔액을 확인한 적이 없으면 아무것도 더하지 않는다', () => {
    expect(spentSince(journal, '')).toEqual({ amount: 0, approximate: false, count: 0 })
  })
})

test.describe('메타 월렛 이번 주 돌아보기', () => {
  const recentDays = ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07']

  test('반복된 키워드와 해당 건의 평균 금액을 찾는다', () => {
    const journal: Journal = {
      '2026-12-01': day(spend(4500, '커피'), spend(10000, '편의점')),
      '2026-12-02': day(spend(22000, '배달')),
      '2026-12-03': day(spend(5000, '편의점 간식')),
      '2026-12-05': day(spend(38000, '장보기')),
      '2026-12-06': day(spend(7000, '편의점')),
    }
    const pattern = findPattern(journal, recentDays, ['편의점', '배달'])
    expect(pattern?.topic).toBe('편의점')
    expect(pattern?.matches.map(match => match.date)).toEqual(['2026-12-01', '2026-12-03', '2026-12-06'])
    expect(pattern?.count).toBe(5)
    expect(pattern?.average).toBe(7333)
    expect(pattern?.countWithAmount).toBe(3)
  })

  test('기록한 날이 4일보다 적으면 찾지 않는다', () => {
    const journal: Journal = { '2026-12-01': day(spend(1, '커피')), '2026-12-02': day(spend(1, '커피')), '2026-12-03': day(spend(1, '커피')) }
    expect(findPattern(journal, recentDays, ['커피'])).toBeUndefined()
  })
})

test.describe('메타 월렛 빠른 기록', () => {
  test('최근 60일에 두 번 이상 쓴 메모를 많이 쓴 순서로, 가장 최근 금액과 함께 고른다', () => {
    const journal: Journal = {
      '2026-09-01': day(spend(3000, '커피'), spend(3000, '커피'), spend(3000, '커피')),
      '2026-11-20': day(spend(9000, '편의점'), spend(4000, '커피')),
      '2026-12-01': day(spend(8000, '편의점'), spend(4500, '커피')),
      '2026-12-03': day(spend(22000, '배달'), spend(7000, ' 편의점 ')),
      '2026-12-05': day(spend(30000, '책')),
    }
    expect(quickPicks(journal, '2026-12-07')).toEqual([
      { note: '편의점', amount: 7000, count: 3 },
      { note: '커피', amount: 4500, count: 2 },
    ])
  })

  test('금액 없이 쓴 메모는 금액 없는 후보가 된다', () => {
    const journal: Journal = { '2026-12-01': day(spend(null, '택시')), '2026-12-02': day(spend(null, '택시')) }
    expect(quickPicks(journal, '2026-12-07')).toEqual([{ note: '택시', amount: null, count: 2 }])
  })
})

test.describe('메타 월렛 사기 전에', () => {
  const journal: Journal = {
    '2026-11-30': day(spend(9000, '편의점')),
    '2026-12-01': day(spend(8000, '편의점 간식'), spend(4500, '커피')),
    '2026-12-05': day(spend(6000, '편의점', { approximate: true })),
    '2026-12-07': day(spend(3000, '편의점 음료', { habit: false })),
  }

  test('메모의 습관성 키워드로 최근 7일 같은 습관을 센다', () => {
    expect(habitWeek(journal, '2026-12-07', '편의점 야식', defaultKeywords)).toEqual({ label: '편의점', count: 2, amount: 14000, approximate: true })
  })

  test('키워드가 없으면 같은 메모끼리 센다', () => {
    expect(habitWeek({ '2026-12-06': day(spend(15000, '책')) }, '2026-12-07', '책', defaultKeywords)).toEqual({ label: '책', count: 1, amount: 15000, approximate: false })
  })

  test('메모가 비어 있으면 세지 않는다', () => {
    expect(habitWeek(journal, '2026-12-07', ' ', defaultKeywords)).toBeNull()
  })

  test('참은 돈을 달별로 더한다', () => {
    const resisted: Resist[] = [
      { id: 'a', date: '2026-11-30', note: '배달', amount: 20000, at: '' },
      { id: 'b', date: '2026-12-02', note: '편의점', amount: 8000, at: '' },
      { id: 'c', date: '2026-12-06', note: '커피', amount: 4500, at: '' },
    ]
    expect(resistedIn(resisted, '2026-12')).toEqual({ amount: 12500, count: 2 })
    expect(resistedIn(undefined, '2026-12')).toEqual({ amount: 0, count: 0 })
  })
})

test.describe('메타 월렛 연속 기록', () => {
  const journal: Journal = { '2026-12-04': day(spend(1)), '2026-12-05': day(spend(0)), '2026-12-06': day(spend(null, '메모')) }

  test('오늘 기록이 없으면 어제까지 이어진 날을 센다', () => {
    expect(recordStreak(journal, '2026-12-07')).toBe(3)
  })

  test('오늘 기록이 있으면 오늘부터 센다', () => {
    expect(recordStreak({ ...journal, '2026-12-07': day(spend(1)) }, '2026-12-07')).toBe(4)
  })

  test('어제와 오늘 모두 비면 0이다', () => {
    expect(recordStreak({ '2026-12-04': day(spend(1)) }, '2026-12-07')).toBe(0)
  })
})
