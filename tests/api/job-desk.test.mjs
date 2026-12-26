import assert from 'node:assert/strict'
import { describe, test } from 'node:test'

import { buildBudgetMessage, getDefaultKeptIds, removeLines, suggestCuts, totalWithTax } from '../../lib/job-desk/fit-budget.ts'
import { checkQuotedHours } from '../../lib/job-desk/hours-check.ts'
import { isFinishedJob, isOpenQuote, isWonJob } from '../../lib/job-desk/jobs.ts'
import { parseHourlyCost } from '../../lib/job-desk/preferences.ts'
import { computeJobProfit, mentionsJob } from '../../lib/job-desk/profit.ts'
import { addMonths, buildRepeatMessage, findRepeatWork } from '../../lib/job-desk/repeat-work.ts'
import { buildSupplyList, formatSupplyList, getSupplyJobs } from '../../lib/job-desk/supply-run.ts'

function line(id, overrides = {}) {
  const item = { id, itemNumber: 1, category: 'PARTS', description: id, quantity: 1, unit: 'ea', unit_price: 100, ...overrides }
  return { ...item, total: overrides.total ?? item.quantity * item.unit_price }
}

function estimate(overrides = {}) {
  return {
    id: 'est-1',
    estimateNumber: 'EST-2612-001',
    items: [],
    summary_note: '',
    clientName: 'Rivera',
    clientAddress: '',
    taxRate: 0,
    taxAmount: 0,
    totalAmount: 1000,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    status: 'paid',
    ...overrides,
  }
}

function receipt(overrides = {}) {
  return { id: 'r-1', photoUrl: '', date: '2026-12-02', createdAt: '2026-12-02T00:00:00.000Z', estimateId: 'est-1', ...overrides }
}

function timer(minutes, overrides = {}) {
  return { id: 't-1', startTime: '2026-12-02T08:00:00.000Z', endTime: '2026-12-02T10:00:00.000Z', date: '2026-12-02', duration: minutes, estimateId: 'est-1', ...overrides }
}

describe('job state', () => {
  test('approved, paid, invoiced and completed jobs are won; a superseded quote is neither won nor open', () => {
    assert.equal(isWonJob(estimate({ status: 'sent' })), false)
    assert.equal(isWonJob(estimate({ status: 'sent', customerPortalStatus: 'approved' })), true)
    assert.equal(isWonJob(estimate({ status: 'sent', type: 'invoice' })), true)
    assert.equal(isFinishedJob(estimate({ status: 'sent', customerPortalStatus: 'approved' })), false)

    const superseded = estimate({ status: 'sent', supersededByEstimateId: 'est-2' })
    assert.equal(isWonJob(superseded), false)
    assert.equal(isOpenQuote(superseded), false)
  })
})

describe('job profit', () => {
  test('subtracts attached receipts and labor from pre-tax revenue', () => {
    const profit = computeJobProfit(
      estimate({ totalAmount: 1080, taxAmount: 80 }),
      [receipt({ amount: 250.1 }), receipt({ id: 'other', amount: 999, estimateId: 'est-2' })],
      [timer(90)],
      40,
    )
    assert.equal(profit.revenue, 1000)
    assert.equal(profit.materialCost, 250.1)
    assert.equal(profit.laborCost, 60)
    assert.equal(profit.profit, 689.9)
    assert.equal(profit.marginPct, 69)
    assert.equal(profit.status, 'healthy')
    assert.deepEqual(profit.missing, [])
  })

  test('separates loss, thin and healthy at the margin threshold', () => {
    const statusFor = (amount) => computeJobProfit(estimate(), [receipt({ amount })], [], null).status
    assert.equal(statusFor(1000.01), 'loss')
    assert.equal(statusFor(801), 'thin')
    assert.equal(statusFor(800), 'healthy')
  })

  test('gives no profit when nothing is attached or hours have no cost', () => {
    assert.equal(computeJobProfit(estimate(), [], [], 40).status, 'no_costs')
    const noRate = computeJobProfit(estimate(), [receipt({ amount: 10 })], [timer(60)], null)
    assert.equal(noRate.status, 'needs_rate')
    assert.equal(noRate.profit, null)
  })

  test('names missing costs and ignores a running timer', () => {
    const profit = computeJobProfit(estimate(), [receipt()], [timer(undefined, { endTime: undefined })], 40)
    assert.deepEqual(profit.missing, ['1 receipt without an amount', 'No hours attached'])
  })

  test('matches notes to a job by customer or quote number, not by very short names', () => {
    assert.equal(mentionsJob('Parts for RIVERA sink', estimate()), true)
    assert.equal(mentionsJob('est-2612-001 valves', estimate()), true)
    assert.equal(mentionsJob('Album frames', estimate({ clientName: 'Al' })), false)
    assert.equal(mentionsJob(undefined, estimate()), false)
  })

  test('hourly cost accepts positive numbers only', () => {
    assert.equal(parseHourlyCost('42.5'), 42.5)
    for (const value of [null, '', ' ', '0', '-3', 'abc', 'Infinity']) assert.equal(parseHourlyCost(value), null)
  })
})

describe('fit budget', () => {
  test('never suggests cutting labor while the work stays, unless the quote is all labor', () => {
    const labor = line('labor', { category: 'LABOR', unit_price: 1140 })
    const lines = [line('vanity', { unit_price: 1800 }), line('tile', { unit_price: 640 }), labor]
    assert.deepEqual(suggestCuts(lines, 0, 3000, getDefaultKeptIds(lines)), ['tile'])
    assert.equal(getDefaultKeptIds([labor]).size, 0)
  })

  const lines = [line('a', { unit_price: 500 }), line('b', { unit_price: 300 }), line('c', { unit_price: 200 })]

  test('takes the smallest single line that closes the gap', () => {
    assert.deepEqual(suggestCuts(lines, 0, 800, new Set()), ['c'])
    assert.deepEqual(suggestCuts(lines, 0, 750, new Set()), ['b'])
  })

  test('counts tax, honors kept lines and reports an impossible budget', () => {
    const cuts = suggestCuts(lines, 10, 800, new Set(['a']))
    assert.deepEqual(cuts, ['b'])
    assert.equal(totalWithTax(lines.filter((item) => !cuts.includes(item.id)), 10), 770)
    assert.equal(suggestCuts(lines, 0, 400, new Set(['a'])), null)
  })

  test('cuts nothing when the quote already fits', () => {
    assert.deepEqual(suggestCuts(lines, 0, 1000, new Set()), [])
  })

  test('combines cuts and leaves no unnecessary one', () => {
    const cuts = suggestCuts(lines, 0, 200, new Set())
    assert.deepEqual([...cuts].sort(), ['a', 'b'])
  })

  test('removes cut lines from items and sections without changing the original', () => {
    const original = estimate({
      items: [line('a'), line('b')],
      sections: [{ id: 's1', name: 'One', items: [line('a')] }, { id: 's2', name: 'Two', items: [line('b')] }],
    })
    const trimmed = removeLines(original, new Set(['b']))
    assert.deepEqual(trimmed.items.map((item) => item.id), ['a'])
    assert.deepEqual(trimmed.sections.map((section) => section.id), ['s1'])
    assert.equal(original.items.length, 2)
  })

  test('message names every cut and the new total', () => {
    const message = buildBudgetMessage({ clientName: '', cutLines: [line('Tile backsplash')], newTotal: '$800.00' })
    assert.ok(message.includes('Tile backsplash') && message.includes('$800.00'))
  })
})

describe('supply run', () => {
  const approved = { status: 'sent', customerPortalStatus: 'approved' }

  test('merges the same part across jobs but keeps units apart', () => {
    const list = buildSupplyList([
      estimate({ items: [line('1', { description: 'PEX  Pipe', quantity: 10, unit: 'LF' }), line('2', { category: 'LABOR' })] }),
      estimate({ id: 'est-2', clientName: 'Chen', items: [line('3', { description: 'pex pipe (Price TBD)', quantity: 5.5, unit: 'LF' }), line('4', { description: 'PEX pipe', unit: 'ea' })] }),
    ])
    assert.equal(list.length, 2)
    const byFoot = list.find((item) => item.unit === 'LF')
    assert.equal(byFoot.quantity, 15.5)
    assert.deepEqual(byFoot.jobs, ['Rivera', 'Chen'])
  })

  test('skips unwon and completed jobs and never prints a price', () => {
    const open = estimate({ ...approved, items: [line('Valve', { unit_price: 87 })] })
    const jobs = getSupplyJobs([
      open,
      { ...open, id: 'sent', customerPortalStatus: 'viewed' },
      { ...open, id: 'done', completion: { completedAt: '2026-12-05T00:00:00.000Z', summary: '', photos: [], items: [] } },
    ])
    assert.deepEqual(jobs.map((job) => job.id), ['est-1'])
    assert.equal(formatSupplyList(buildSupplyList(jobs)), '[ ] 1 ea - Valve (Rivera)')
  })

  test('a ticked line comes back when the needed quantity changes', () => {
    const keyFor = (quantity) => buildSupplyList([estimate({ items: [line('Valve', { quantity })] })])[0].key
    assert.notEqual(keyFor(1), keyFor(2))
  })

  test('a part ticked for one job is not already ticked for a later job', () => {
    const keyFor = (id) => buildSupplyList([estimate({ id, items: [line('Valve')] })])[0].key
    assert.notEqual(keyFor('est-1'), keyFor('est-2'))
  })
})

describe('repeat work', () => {
  const now = new Date('2026-12-27T12:00:00.000Z')
  const heater = (id, paymentCompletedAt, clientName = 'Rivera') => estimate({
    id, clientName, paymentCompletedAt, items: [line('x', { description: 'Install 50 gal water heater' })],
  })

  test('lists due and soon-due work, oldest first, and skips work that is not due', () => {
    const due = findRepeatWork([
      heater('soon', '2026-01-10T00:00:00.000Z', 'Chen'),
      heater('late', '2025-11-01T00:00:00.000Z', 'Rivera'),
      heater('fresh', '2026-06-01T00:00:00.000Z', 'Patel'),
    ], new Set(), now)
    assert.deepEqual(due.map((work) => [work.estimate.id, work.overdue]), [['late', true], ['soon', false]])
  })

  test('a later job for the same customer resets the clock', () => {
    const jobs = [heater('old', '2024-01-01T00:00:00.000Z'), heater('new', '2026-08-01T00:00:00.000Z')]
    assert.deepEqual(findRepeatWork(jobs, new Set(), now), [])
  })

  test('skips dismissed work and jobs that were never finished', () => {
    const job = heater('late', '2025-11-01T00:00:00.000Z')
    assert.deepEqual(findRepeatWork([job], new Set(['late:water-heater']), now), [])
    assert.deepEqual(findRepeatWork([{ ...job, status: 'sent', paymentCompletedAt: undefined }], new Set(), now), [])
  })

  test('month math stays inside short months', () => {
    assert.equal(addMonths(new Date('2026-08-31T00:00:00.000Z'), 6).toISOString().slice(0, 10), '2027-02-28')
  })

  test('message names the customer, business and service', () => {
    const [work] = findRepeatWork([heater('late', '2025-11-15T12:00:00.000Z')], new Set(), now)
    const message = buildRepeatMessage(work, 'Kim Plumbing')
    for (const part of ['Rivera', 'Kim Plumbing', 'November 2025', 'water heater flush']) assert.ok(message.includes(part))
  })
})

describe('hours check', () => {
  const job = (id, unit = 'hr', quantity = 2) => estimate({ id, items: [line('l', { category: 'LABOR', unit, quantity })] })
  const logged = (id, minutes) => timer(minutes, { id: `t-${id}`, estimateId: id })

  test('compares total quoted and tracked time once three jobs qualify', () => {
    const jobs = [job('1'), job('2'), job('3', 'day', 1)]
    const entries = [logged('1', 150), logged('2', 180), logged('3', 570)]
    assert.equal(checkQuotedHours(jobs, entries).factor, 1.25)
    assert.equal(checkQuotedHours(jobs.slice(0, 2), entries).factor, null)
  })

  test('leaves out lump-sum labor, untracked and unfinished jobs', () => {
    const mixed = estimate({ id: '4', items: [line('l', { category: 'LABOR', unit: 'hr' }), line('m', { category: 'LABOR', unit: 'LS' })] })
    const unfinished = { ...job('5'), status: 'sent' }
    assert.deepEqual(checkQuotedHours([mixed, unfinished, job('6')], [logged('4', 60), logged('5', 60)]).jobs, [])
  })
})
